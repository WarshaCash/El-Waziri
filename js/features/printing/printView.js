// شاشة الطباعة بالقوالب: معاينة فعلية بالمقاس الحقيقي، اختيار القالب والطابعة، نطاق صفحات، نسخ، PDF.
import { el } from '../../core/dom.js';
import { toast } from '../../ui/ui.js';
import { get, getAll, getByIndex, getKV } from '../../infrastructure/db/store.js';
import { addSnapshot } from '../../infrastructure/repositories/invoiceRepository.js';
import { getTemplates, getBg } from './templates.js';
import { makeCtx, getBiz, DEFAULT_CLAUSE_TEXT } from './fields.js';
import { renderDocument } from './renderDoc.js';
import { getProfiles, getPrintDefaults, savePrintDefaults, DOC_TYPES, docTypeName, getCalib } from '../../infrastructure/printerStore.js';
import { parseRange, clamp, round } from '../../domain/layoutOps.js';
import { printPages, exportPdf, scaledSheet, calibrationPage } from './printing.js';
import { savePdfBytes, getBackupFolder } from '../archive/archive.js';
import { safeName } from '../../infrastructure/backup.js';
import { PX_PER_MM } from './renderDoc.js';
import { nowISO, formatDate } from '../../core/formatters.js';

const opt = (v, t, sel) => el('option', { value: v, textContent: t, selected: !!sel });
const fld = (label, ...c) => el('label', { className: 'f' }, label, ...c);

export async function renderPrint(v, params) {
  const id = params.get('id'), inv = await get('invoices', id); if (!inv) throw new Error('الفاتورة غير موجودة');
  const [customer, items, payments, snaps, templates, profiles, defaults, biz, clause, allInv] = await Promise.all([get('customers', inv.customerId), getByIndex('invoiceItems', 'invoiceId', id), getByIndex('payments', 'invoiceId', id), getByIndex('printSnapshots', 'invoiceId', id), getTemplates(), getProfiles(), getPrintDefaults(), getBiz(), getKV('settings', 'priceClause', DEFAULT_CLAUSE_TEXT), getAll('invoices')]);
  items.sort((a, b) => a.lineNo - b.lineNo); payments.sort((a, b) => a.paidAt.localeCompare(b.paidAt) || a.createdAt.localeCompare(b.createdAt)); snaps.sort((a, b) => a.version - b.version);
  const current = { customer, invoice: inv, items, payments }, seq = allInv.filter(i => i.status === 'active').sort((a, b) => (a.createdAt || a.invoiceDate).localeCompare(b.createdAt || b.invoiceDate)).findIndex(i => i.id === id), docNo = seq >= 0 ? String(seq + 1).padStart(5, '0') : '';
  const active = payments.filter(p => p.status === 'active');
  const st = { doc: params.get('doc') || 'sales', tplId: params.get('tpl') || '', profId: '', ver: 'cur', pay: params.get('pay') || (active.length ? active[active.length - 1].id : ''), zoom: 0.9, one: false, pageNo: 1, showBg: false };
  const pickTpl = () => { const list = templates.filter(t => t.docType === st.doc); if (!list.some(t => t.id === st.tplId)) st.tplId = (list.find(t => t.id === defaults[st.doc]?.templateId) || list[0])?.id || ''; };
  const pickProf = () => { if (!profiles.some(p => p.id === st.profId)) st.profId = (profiles.find(p => p.id === defaults[st.doc]?.profileId) || profiles[0])?.id || ''; };
  pickTpl(); pickProf();
  let doc = null, tpl = null, bg = null; const stage = el('div', { className: 'pv-stage' }), info = el('div', { className: 'pv-hint', style: 'margin-bottom:10px' }), warn = el('div', { className: 'err' });
  const copies = el('input', { type: 'number', min: 1, max: 99, value: 1, style: 'width:80px' }), range = el('input', { placeholder: 'الكل — مثال: 1,3-4', style: 'width:150px' });
  const profile = () => profiles.find(p => p.id === st.profId);
  async function build() {
    warn.textContent = ''; tpl = templates.find(t => t.id === st.tplId); if (!tpl) { stage.replaceChildren(el('div', { className: 'empty', textContent: 'لا يوجد قالب لهذا النوع من المستندات. أنشئ واحداً من «قوالب الطباعة».' })); doc = null; return; }
    bg = tpl.bg.has ? await getBg(tpl.id) : null;
    const data = st.ver === 'cur' ? current : snaps.find(s => s.id === st.ver)?.snapshot || current, pay = st.doc === 'receipt' ? (data.payments.find(p => p.id === st.pay) || null) : null;
    const ctx = makeCtx(data, { biz, clause, payment: pay, docNo, docTitle: docTypeName(st.doc) }), pr = profile(), cal = getCalib(pr, tpl.paper.id);
    try {
      doc = renderDocument(tpl, ctx, { calib: cal, fontScale: pr?.fontScale || 100, bgData: bg, showBg: st.showBg && !!bg });
      if (st.doc === 'receipt' && !pay) warn.textContent = 'اختر الدفعة المطلوب طباعة إيصالها (لا توجد دفعات نشطة).';
      const m = pr?.margins || {}, W = doc.paper.w, H = doc.paper.h, bad = tpl.elements.filter(e => e.visible && e.type !== 'line' && e.type !== 'rect' && (e.x < (m.left || 0) || e.x + e.w > W - (m.right || 0) || e.y < (m.top || 0) || e.y + e.h > H - (m.bottom || 0))).length;
      info.textContent = `${doc.count} صفحة — الورق ${doc.paper.w} × ${round(doc.paper.h, 1)} مم — الطباعة بحجم 100% بلا تحجيم.` + (bad ? ` تنبيه: ${bad} عنصر داخل هامش الطابعة غير القابل للطباعة.` : '');
      st.pageNo = clamp(st.pageNo, 1, doc.count); const shown = st.one ? [doc.pages[st.pageNo - 1]] : doc.pages;
      stage.replaceChildren(...shown.map(p => scaledSheet(p, st.zoom, doc.paper)));
    } catch (e) { doc = null; stage.replaceChildren(el('div', { className: 'err', textContent: e.message })); }
  }
  const sel = (options, val, on) => { const s = el('select', {}, ...options.map(([a, b]) => opt(a, b, a === val))); s.onchange = () => on(s.value); return s; };
  const rebuild = () => { draw(); build(); };
  const tools = el('div', { className: 'pv-tools' });
  function draw() {
    const tpls = templates.filter(t => t.docType === st.doc);
    tools.replaceChildren(fld('نوع المستند', sel(DOC_TYPES, st.doc, x => { st.doc = x; st.tplId = ''; pickTpl(); const d = defaults[x]; if (d?.profileId && profiles.some(p => p.id === d.profileId)) st.profId = d.profileId; rebuild(); })),
      fld('القالب', sel(tpls.length ? tpls.map(t => [t.id, t.name]) : [['', '— لا قوالب —']], st.tplId, x => { st.tplId = x; build(); })), fld('الطابعة', sel(profiles.map(p => [p.id, p.name]), st.profId, x => { st.profId = x; copies.value = profile()?.copies || 1; build(); })),
      ...(st.doc === 'receipt' ? [fld('الدفعة', sel(active.length ? active.map(p => [p.id, `${formatDate(p.paidAt)} — ${p.amountPiastres / 100}`]) : [['', '—']], st.pay, x => { st.pay = x; build(); }))] : []),
      fld('نسخة البيانات', sel([['cur', 'الحالية'], ...snaps.map(s => [s.id, `نسخة ${s.version} — ${s.printedAt.slice(0, 10)}`])], st.ver, x => { st.ver = x; build(); })),
      fld('عدد النسخ', copies), fld('الصفحات', range));
  }
  const modeBar = el('div', { className: 'pv-tools' },
    el('button', { className: 'btn light', type: 'button', textContent: '−', onclick: () => { st.zoom = clamp(round(st.zoom - .1, 2), .3, 3); build(); } }), el('button', { className: 'btn light', type: 'button', textContent: '+', onclick: () => { st.zoom = clamp(round(st.zoom + .1, 2), .3, 3); build(); } }),
    el('button', { className: 'btn light', type: 'button', textContent: 'ملاءمة العرض', onclick: () => { if (doc) { st.zoom = clamp(round((stage.clientWidth - 60) / (doc.paper.w * PX_PER_MM), 2), .3, 3); build(); } } }),
    el('button', { className: 'btn light', type: 'button', textContent: 'صفحة واحدة / الكل', onclick: () => { st.one = !st.one; build(); } }),
    el('button', { className: 'btn light', type: 'button', textContent: '◀', onclick: () => { if (doc) { st.one = true; st.pageNo = st.pageNo <= 1 ? doc.count : st.pageNo - 1; build(); } } }), el('button', { className: 'btn light', type: 'button', textContent: '▶', onclick: () => { if (doc) { st.one = true; st.pageNo = st.pageNo >= doc.count ? 1 : st.pageNo + 1; build(); } } }),
    el('label', { className: 'dz-cols' }, el('label', {}, el('input', { type: 'checkbox', onchange: ev => { st.showBg = ev.target.checked; build(); } }), ' عرض الخلفية الإرشادية (لا تُطبع)')));
  const pages = () => { const n = doc.count; try { return parseRange(range.value, n); } catch (e) { throw e; } };
  const act = el('div', { className: 'actions' },
    el('button', { className: 'btn', type: 'button', textContent: '🖨 طباعة', onclick: async () => {
      warn.textContent = ''; try { if (!doc) throw new Error('لا يوجد مستند للطباعة'); const pr = pages(); printPages(doc.pages, doc.paper, { copies: Number(copies.value) || 1, range: pr, title: `${safeName(customer?.name || 'عميل')} - ${docTypeName(st.doc)}` });
        if (st.ver === 'cur' && st.doc !== 'receipt') { snaps.push(await addSnapshot({ invoiceId: id, printedAt: nowISO(), version: snaps.length + 1, snapshot: structuredClone(current) })); draw(); } } catch (e) { warn.textContent = e.message; } } }),
    el('button', { className: 'btn light', type: 'button', textContent: 'تصدير PDF', onclick: async () => { warn.textContent = ''; try { if (!doc) throw new Error('لا يوجد مستند'); const bytes = await exportPdf(doc.pages, doc.paper, { range: pages() }), name = `${safeName(customer?.name || 'عميل')} - ${docTypeName(st.doc)} - ${inv.invoiceDate}.pdf`, r = await savePdfBytes(bytes, name, customer, await getBackupFolder(true)); toast(r.where === 'folder' ? 'حُفظت النسخة في مجلد العميل' : 'تم تنزيل ملف PDF'); } catch (e) { warn.textContent = e.message; } } }),
    el('button', { className: 'btn light', type: 'button', textContent: 'حفظ القالب والطابعة كافتراضي لهذا المستند', onclick: async () => { defaults[st.doc] = { templateId: st.tplId, profileId: st.profId }; await savePrintDefaults(defaults); toast('تم حفظ الإعداد الافتراضي'); } }),
    el('button', { className: 'btn light', type: 'button', textContent: 'طباعة صفحة معايرة', onclick: () => { try { const w = doc?.paper.w || 210, h = doc?.paper.h || 297; printPages([calibrationPage({ w, h })], { w, h }, { title: 'صفحة معايرة' }); } catch (e) { warn.textContent = e.message; } } }),
    el('a', { className: 'btn light', href: `#/invoice?id=${id}`, textContent: 'رجوع للفاتورة' }), tpl || st.tplId ? el('a', { className: 'btn light', href: '#/print/templates', textContent: 'إدارة القوالب' }) : '');
  v.replaceChildren(el('div', { className: 'card no-print' }, el('h3', { textContent: `طباعة — ${customer?.name || ''}` }), tools, act, warn, el('div', { className: 'pv-hint', textContent: 'في نافذة الطباعة: اختر الورقة الصحيحة، واجعل المقياس Scale = 100% (Default)، وأوقف Fit to page وأي رؤوس/تذييلات. المتصفح هو من يختار الطابعة؛ تعريفات الطابعات هنا تحفظ المعايرة والنسخ لكل جهاز.' })), el('div', { className: 'card no-print' }, info, modeBar, stage));
  copies.value = profile()?.copies || 1; draw(); await build();
}
