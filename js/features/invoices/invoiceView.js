// شاشة عرض فاتورة واحدة (الدفعات والطباعة).
import { promptDialog } from '../../ui/dialog.js';
import { el } from '../../core/dom.js';
import { formatDate, formatEGP, nowISO } from '../../core/formatters.js';
import { invoiceTotals } from '../../domain/accounting.js';
import { addSnapshot } from '../../infrastructure/repositories/invoiceRepository.js';
import { get, getByIndex, getKV } from '../../infrastructure/db/store.js';
import { reverseRecord } from '../../infrastructure/repositories/ledgerRepository.js';
import { navigate } from '../../shell/router.js';
import { toast } from '../../ui/ui.js';
import { getBackupFolder, printAs, savePdfCopy } from '../archive/archive.js';
import { openCollect } from '../quickAccess/quick.js';
import { clause } from './invoiceDefaults.js';
import { getLayout, sheet } from './sheet.js';
import { prepareInvoiceImages, shareInvoiceImages } from './whatsappShare.js';

export async function renderInvoice(v, params) {
  const id = params.get('id'), inv = await get('invoices', id); if (!inv) throw new Error('الفاتورة غير موجودة');
  const [customer, items, payments, snaps, cl, layout, autoPdf] = await Promise.all([get('customers', inv.customerId), getByIndex('invoiceItems', 'invoiceId', id), getByIndex('payments', 'invoiceId', id), getByIndex('printSnapshots', 'invoiceId', id), clause(), getLayout(), getKV('settings', 'autoPdf', true)]);
  items.sort((a, b) => a.lineNo - b.lineNo); payments.sort((a, b) => a.paidAt.localeCompare(b.paidAt) || a.createdAt.localeCompare(b.createdAt)); snaps.sort((a, b) => a.version - b.version);
  const current = { customer, invoice: inv, items, payments }, t = invoiceTotals(items, payments, inv), active = payments.filter(p => p.status === 'active');
  // تُفتح كل فاتورة في وضع «عرض الفاتورة» (الجدول فقط للطباعة على الورق الجاهز)، وزر «فاتورة كاملة» متاح عند الحاجة
  let mode = 'letterhead';
  const data = current, holder = el('div'), err = el('div', { className: 'err no-print' });
  const render = () => holder.replaceChildren(sheet(data, cl, { ...layout, mode }));
  render();
  // مفتاح صغير ملاصق للمعاينة: «عرض الفاتورة» (الجدول فقط) / «فاتورة كاملة»
  const segs = [['letterhead', 'عرض الفاتورة'], ['full', 'فاتورة كاملة']].map(([m, tx]) => { const b = el('button', { className: 'seg seg-sm' + (m === mode ? ' on' : ''), type: 'button', textContent: tx }); b.setAttribute('aria-pressed', String(m === mode)); b.onclick = () => { mode = m; segs.forEach(s => { s.classList.toggle('on', s === b); s.setAttribute('aria-pressed', String(s === b)); }); render(); }; return b; });
  const viewToggle = el('div', { className: 'view-toggle no-print', role: 'group' }, ...segs);
  viewToggle.setAttribute('aria-label', 'طريقة عرض الفاتورة');
  // الطباعة تحفظ لقطة من الفاتورة الحالية (تُستعمل في «طباعة بالقوالب») ثم تطبع ما هو معروض
  const printBtn = el('button', { className: 'btn prime', type: 'button', textContent: 'طباعة', onclick: async () => {
    err.textContent = '';
    const folder = autoPdf ? await getBackupFolder(true) : null;
    try {
      snaps.push(await addSnapshot({ invoiceId: id, printedAt: nowISO(), version: snaps.length + 1, snapshot: structuredClone(current) }));
      if (autoPdf) {
        try { const r = await savePdfCopy(current, cl, folder); toast(r.where === 'folder' ? `تم حفظ نسخة PDF: ${r.path}` : `تم تنزيل نسخة PDF: ${r.name}`); }
        catch (e) { err.textContent = 'تعذّر حفظ نسخة PDF، وستستمر الطباعة: ' + e.message; }
      }
      printAs(customer?.name || 'فاتورة');
    } catch (x) { err.textContent = 'تعذّر حفظ سجل الطباعة: ' + x.message; }
  } });
  // مشاركة ملف الفاتورة الكاملة (PDF أو صورة) على واتساب عبر نافذة المشاركة الأصلية.
  // الملف يُجهَّز في الخلفية فور فتح الفاتورة، لأن المتصفح لا يفتح نافذة المشاركة إلا داخل الضغطة نفسها.
  let waReady = null, waPreparing = true;
  const waStatus = el('div', { className: 'wa-status no-print' });
  waStatus.setAttribute('role', 'status');
  const mkWa = (label, title) => { const t = el('span', { textContent: label }); const b = el('button', { className: 'btn wa', type: 'button', title }, el('img', { src: 'assets/icons/whatsapp.svg', alt: '', width: 18, height: 18 }), t); return { b, t }; };
  const waImg = mkWa('مشاركة', 'إرسال الفاتورة الكاملة كصورة على واتساب'); waImg.b.classList.add('prime');
  const waRefresh = (busy) => {
    waImg.b.disabled = busy || waPreparing;
    waImg.t.textContent = busy ? 'جارٍ الفتح…' : waPreparing ? 'جارٍ تجهيز الصورة…' : 'مشاركة';
  };
  waRefresh(false);
  setTimeout(() => {
    prepareInvoiceImages(current, cl).then(p => { waReady = p; })
      .catch(e => { err.textContent = `تعذّر تجهيز ملف الفاتورة: ${e.message}`; })
      .finally(() => { waPreparing = false; waRefresh(false); if (!waReady) waImg.b.disabled = true; });
  }, 400);
  const onShare = async () => {
    err.textContent = ''; waStatus.replaceChildren();
    if (!waReady) return;
    waRefresh(true);
    try {
      const r = await shareInvoiceImages(waReady);
      if (r.how === 'unsupported') waStatus.append(el('b', { textContent: 'متصفحك لا يدعم المشاركة المباشرة. تم تنزيل صورة الفاتورة، أرفقها في واتساب من زر 📎.' }));
      if (r.how === 'error') err.textContent = `تعذّرت المشاركة (${r.error?.name || 'خطأ'}): ${r.error?.message || ''}`;
    } catch (e) { err.textContent = `تعذّرت المشاركة: ${e.message}`; } finally { waRefresh(false); }
  };
  waImg.b.onclick = onShare;
  const payList = el('div', {}, ...active.map(p => el('div', { className: 'row' }, el('span', { textContent: `${formatDate(p.paidAt)} — ${formatEGP(p.amountPiastres)} — ${p.method}` }),
    el('a', { className: 'btn light', href: `#/print?id=${id}&doc=receipt&pay=${p.id}`, textContent: 'إيصال' }),
    el('button', { className: 'btn danger', type: 'button', textContent: 'إلغاء بقيد عكسي', onclick: async () => { const r = await promptDialog({ title: 'إلغاء دفعة بقيد عكسي', message: 'سيُسجَّل قيد عكسي يُلغي أثر هذه الدفعة.', label: 'سبب الإلغاء', required: true, confirmText: 'إلغاء الدفعة', danger: true }); if (r === null) return; try { await reverseRecord('payment', p.id, r); navigate(); } catch (x) { err.textContent = x.message; } } }))));
  // الأزرار الثلاثة الأهم ظاهرة وكبيرة، والباقي داخل «المزيد»
  const collectBtn = el('button', { className: 'btn prime', type: 'button', textContent: 'تحصيل دفعة', onclick: () => openCollect(inv.customerId, id) });
  const menuItem = (href, text) => { const a = el('a', { className: 'menu-item', href, textContent: text }); a.setAttribute('role', 'menuitem'); return a; };
  const menu = el('div', { className: 'more-menu', hidden: true }, menuItem(`#/print?id=${id}`, 'طباعة بالقوالب'), menuItem(`#/invoice/edit?id=${id}`, 'تعديل الفاتورة'));
  menu.setAttribute('role', 'menu');
  const moreBtn = el('button', { className: 'btn light more-btn', type: 'button', textContent: 'المزيد ▾' });
  moreBtn.setAttribute('aria-haspopup', 'menu'); moreBtn.setAttribute('aria-expanded', 'false');
  const more = el('div', { className: 'more' }, moreBtn, menu);
  const setMenu = open => { menu.hidden = !open; moreBtn.setAttribute('aria-expanded', String(open)); };
  moreBtn.onclick = e => { e.stopPropagation(); setMenu(menu.hidden); };
  menu.onclick = () => setMenu(false);
  const outside = e => { if (!more.isConnected) { document.removeEventListener('click', outside); document.removeEventListener('keydown', esc); } else if (!more.contains(e.target)) setMenu(false); };
  const esc = e => { if (e.key === 'Escape') setMenu(false); };
  document.addEventListener('click', outside); document.addEventListener('keydown', esc);
  v.append(
    el('div', { className: 'card no-print inv-top' },
      el('div', { className: 'inv-line' }, el('a', { className: 'inv-cust', href: `#/customer?id=${inv.customerId}`, textContent: customer?.name || '—' }), el('span', { className: 'inv-date', textContent: formatDate(inv.invoiceDate) }),
        el('span', { className: 'chip ' + (t.remaining > 0 ? 'due' : 'ok'), textContent: t.remaining > 0 ? `المتبقي ${formatEGP(t.remaining)}` : 'مسددة بالكامل' })),
      el('div', { className: 'inv-actions' }, waImg.b, collectBtn, printBtn, more)),
    err, waStatus,
    el('details', { className: 'card no-print' }, el('summary', { textContent: `الدفعات (${active.length})` }), active.length ? payList : el('div', { className: 'empty', textContent: 'لا توجد دفعات.' })),
    viewToggle, holder);
  if (params?.get('print') === '1') { history.replaceState(null, '', `#/invoice?id=${id}`); setTimeout(() => printBtn.click(), 250); }
}
