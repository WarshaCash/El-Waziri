// صفحة التجار: ملف لكل تاجر، وفواتيره (نفس بنود العفش وجدول الفاتورة) تُطبع بلا ترويسة ولا تذييل.
import { el } from '../../core/dom.js';
import { getAll, getKV, setKV } from '../../infrastructure/db/store.js';
import { loadCatalog } from '../../infrastructure/catalogStore.js';
import { formatDate, formatEGP, localToday, parsePiastres, uid, nowISO } from '../../core/formatters.js';
import {
  itemsSum, merchantAccount, merchantInvoiceKey, merchantInvoiceTotals, merchantInvoicesFrom, merchantKey,
  merchantsFrom, validateMerchant, validateMerchantInvoice, validateQuickAccount, allocatePayment,
} from '../../domain/merchants.js';
import { toLatinDigits } from '../../core/validators.js';
import { lab } from '../../ui/controls.js';
import { toast } from '../../ui/ui.js';
import { navigate } from '../../shell/router.js';
import { createItemBuilder } from '../invoices/editor/itemBuilder.js';
import { itemsTable } from '../invoices/editor/itemsTable.js';
import { getLayout, sheet } from '../invoices/sheet.js';
import { printAs } from '../archive/archive.js';
import { deleteMerchantForever, deleteMerchantInvoiceForever } from '../../infrastructure/repositories/purgeRepository.js';

const kpi = (title, value) => el('div', { className: 'card kpi' }, el('span', { textContent: title }), el('b', { textContent: value }));
const cell = (c) => (c instanceof Node ? el('td', {}, c) : el('td', { textContent: String(c) }));
const table = (heads, rows) => el('table', {}, el('thead', {}, el('tr', {}, ...heads.map((h) => el('th', { textContent: h })))),
  el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map(cell)))));
const button = (text, onclick, cls = 'btn') => el('button', { className: cls, type: 'button', textContent: text, onclick });
const link = (href, text, cls = 'btn sm') => el('a', { className: cls, href, textContent: text });
const money = (input) => { try { return input.value.trim() ? parsePiastres(input.value) : 0; } catch { return 0; } };
/** حقل هاتف: أرقام فقط وحتى 11 رقماً (يقبل الأرقام العربية). */
const phoneInput = (value = '') => {
  const input = el('input', { placeholder: '11 رقماً', inputMode: 'numeric', maxLength: 11, value });
  input.oninput = () => { input.value = toLatinDigits(input.value).replace(/\D/g, '').slice(0, 11); };
  return input;
};
const piastresText = (p) => String(p / 100);
const newPayment = (amountPiastres, paidAt) => ({
  id: uid(), status: 'active', amountPiastres, paidAt, method: 'نقدي', receiptNo: null, notes: '',
});

const load = async () => {
  const rows = await getAll('settings');
  return { merchants: merchantsFrom(rows), invoices: merchantInvoicesFrom(rows) };
};

/** ينفّذ إجراءً ويعرض خطأه في مكانه. */
const attempt = (error, task) => async () => {
  error.textContent = '';
  try { await task(); } catch (e) { error.textContent = e.message; }
};

// ---------- قائمة التجار + إضافة سريعة ----------
/** سطر واحد للإضافة السريعة: اسم التاجر (جديد أو موجود) + المبلغ + المدفوع؛ الهاتف يظهر فقط لو الاسم جديد. */
function quickCard(merchants) {
  const error = el('div', { className: 'err' });
  const name = el('input', { placeholder: 'اسم التاجر', maxLength: 60, autocomplete: 'off' });
  name.setAttribute('list', 'merchant-names');
  const phone = phoneInput();
  const total = el('input', { placeholder: 'المبلغ', inputMode: 'decimal' });
  const paid = el('input', { placeholder: 'المدفوع', inputMode: 'decimal' });
  const phoneField = lab('الهاتف', phone);
  const known = () => merchants.find((m) => m.name === name.value.trim().replace(/\s+/g, ' '));
  const sync = () => { phoneField.hidden = !name.value.trim() || !!known(); };
  name.oninput = sync;
  sync();
  const save = button('حفظ', attempt(error, async () => {
    const totalPiastres = money(total), paidPiastres = money(paid);
    validateQuickAccount({ totalPiastres, paidPiastres });
    let merchant = known();
    if (!merchant) {
      merchant = { id: uid(), ...validateMerchant({ name: name.value, phone: phone.value }, merchants), createdAt: localToday() };
      await setKV('settings', merchantKey(merchant.id), merchant);
    }
    const day = localToday();
    const payments = paidPiastres > 0 ? [newPayment(paidPiastres, day)] : [];
    const inv = { id: uid(), merchantId: merchant.id, date: day, items: [], totalPiastres, payments, createdAt: nowISO() };
    await setKV('settings', merchantInvoiceKey(inv.id), inv);
    toast(`تم تسجيل ${formatEGP(totalPiastres)} على ${merchant.name} ✓`);
    navigate();
  }));
  const form = el('form', { className: 'row', onsubmit: (e) => { e.preventDefault(); save.click(); } },
    lab('التاجر', name), phoneField, lab('المبلغ (جنيه)', total), lab('المدفوع (جنيه)', paid), save);
  const names = el('datalist', { id: 'merchant-names' }, ...merchants.map((m) => el('option', { value: m.name })));
  return el('div', { className: 'card' }, el('h3', { textContent: 'إضافة سريعة' }), form, error, names);
}

/** زر حذف التاجر في القائمة (يُعيد رسم الصفحة بعده). */
const rowDelete = (merchant, count) => button('حذف', async () => {
  const text = `حذف التاجر «${merchant.name}» نهائياً مع ${count} فاتورة؟\nستُمحى كأنها لم تكن، ولا يمكن التراجع.`;
  if (!confirm(text)) return;
  await deleteMerchantForever(merchant.id);
  toast('تم حذف التاجر');
  navigate();
}, 'btn danger sm');

function merchantsList({ merchants, invoices }) {
  const rows = merchants.map((m) => {
    const a = merchantAccount(invoices.filter((i) => i.merchantId === m.id));
    return [m.name, m.phone || '—', a.count, formatEGP(a.total), formatEGP(a.paid), formatEGP(a.remaining),
      el('span', { className: 'actions' }, link(`#/merchants?m=${m.id}`, 'فتح الملف'), rowDelete(m, a.count))];
  });
  const empty = el('div', { className: 'empty', textContent: 'لم تُضف تجاراً بعد.' });
  return [quickCard(merchants), el('div', { className: 'card' }, el('h3', { textContent: 'التجار' }),
    merchants.length ? table(['التاجر', 'الهاتف', 'الفواتير', 'الإجمالي', 'المدفوع', 'المتبقي', ''], rows) : empty)];
}

/** تحصيل سريع من التاجر: يُوزَّع على أقدم فواتيره المستحقة. */
function collectRow(merchant, mine) {
  const error = el('div', { className: 'err' });
  const amount = el('input', { placeholder: 'المبلغ', inputMode: 'decimal' });
  const save = button('تحصيل', attempt(error, async () => {
    const parts = allocatePayment(mine, money(amount));
    for (const part of parts) {
      const inv = mine.find((i) => i.id === part.id);
      await setKV('settings', merchantInvoiceKey(inv.id), { ...inv, payments: [...inv.payments, newPayment(part.amount, localToday())] });
    }
    toast('تم التحصيل ✓');
    navigate();
  }));
  const all = button('المتبقي كله', () => { amount.value = String(merchantAccount(mine).remaining / 100); }, 'btn light sm');
  const onsubmit = (e) => { e.preventDefault(); save.click(); };
  const form = el('form', { className: 'row', onsubmit }, lab('تحصيل من التاجر', amount), all, save);
  return el('div', { className: 'card' }, form, error);
}

// ---------- تعديل بيانات التاجر ----------
function editMerchantCard(merchant, merchants) {
  const error = el('div', { className: 'err' });
  const name = el('input', { value: merchant.name, maxLength: 60 });
  const phone = phoneInput(merchant.phone || '');
  const date = el('input', { type: 'date', value: merchant.createdAt || localToday() });
  const save = button('حفظ التعديل', attempt(error, async () => {
    const others = merchants.filter((m) => m.id !== merchant.id);
    const data = validateMerchant({ name: name.value, phone: phone.value, date: date.value }, others);
    await setKV('settings', merchantKey(merchant.id), { ...merchant, ...data, createdAt: date.value });
    toast('تم تعديل بيانات التاجر ✓');
    navigate();
  }));
  const card = el('div', { className: 'card', hidden: true }, el('h3', { textContent: 'تعديل بيانات التاجر' }),
    el('div', { className: 'row' }, lab('الاسم', name), lab('الهاتف', phone), lab('التاريخ', date), save), error);
  return card;
}

/** حذف تاجر نهائياً مع كل فواتيره. */
function dropMerchantButton(merchant, invoicesCount) {
  const error = el('span', { className: 'err' });
  const text = `حذف التاجر «${merchant.name}» نهائياً مع ${invoicesCount} فاتورة؟\nستُمحى كأنها لم تكن، ولا يمكن التراجع.`;
  const wrap = el('span', {}, button('حذف التاجر', attempt(error, async () => {
    if (!confirm(text)) return;
    await deleteMerchantForever(merchant.id);
    toast('تم حذف التاجر');
    location.hash = '#/merchants';
  }), 'btn danger'), error);
  return wrap;
}

// ---------- ملف التاجر ----------
function merchantFile(merchant, invoices, merchants) {
  const edit = editMerchantCard(merchant, merchants);
  const mine = invoices.filter((i) => i.merchantId === merchant.id), a = merchantAccount(mine);
  const rows = mine.map((inv) => {
    const t = merchantInvoiceTotals(inv);
    return [formatDate(inv.date), inv.items.length, formatEGP(t.total), formatEGP(t.paid), formatEGP(t.remaining),
      link(`#/merchants?m=${merchant.id}&i=${inv.id}`, 'فتح')];
  });
  const empty = el('div', { className: 'empty', textContent: 'لا توجد فواتير لهذا التاجر.' });
  return [
    el('div', { className: 'card inv-bar' },
      el('div', { className: 'inv-info' }, el('h2', { className: 'pname', textContent: merchant.name }),
        el('span', { className: 'pal-sub', textContent: `${merchant.phone || ''}  —  ${formatDate(merchant.createdAt)}` })),
      el('div', { className: 'actions' }, link(`#/merchants?m=${merchant.id}&new=1`, 'فاتورة جديدة', 'btn'),
        button('تعديل البيانات', () => { edit.hidden = !edit.hidden; }, 'btn light'), link('#/merchants', 'كل التجار', 'btn light'),
        dropMerchantButton(merchant, mine.length))),
    edit,
    el('div', { className: 'grid' }, kpi('عدد الفواتير', String(a.count)), kpi('إجمالي الفواتير', formatEGP(a.total)),
      kpi('إجمالي المدفوع', formatEGP(a.paid)), kpi('المتبقي على التاجر', formatEGP(a.remaining))),
    ...(a.remaining > 0 ? [collectRow(merchant, mine)] : []),
    el('div', { className: 'card' }, el('h3', { textContent: 'الفواتير' }),
      mine.length ? table(['التاريخ', 'البنود', 'الإجمالي', 'المدفوع', 'المتبقي', ''], rows) : empty),
  ];
}

// ---------- فاتورة جديدة ----------
async function newInvoice(merchant) {
  await loadCatalog();
  const items = [];
  const date = el('input', { type: 'date', value: localToday() });
  const total = el('input', { placeholder: 'الإجمالي بالجنيه', inputMode: 'decimal' });
  const paid = el('input', { placeholder: 'المدفوع بالجنيه (اختياري)', inputMode: 'decimal' });
  const list = el('div'), error = el('div', { className: 'err no-print' });
  let manual = false;
  const redraw = () => {
    const sum = itemsSum(items);
    if (!manual && sum > 0) total.value = piastresText(sum);
    list.replaceChildren(itemsTable(items, (i) => { items.splice(i, 1); redraw(); }));
  };
  total.oninput = () => { manual = total.value.trim() !== ''; };
  const onAdd = (item) => { items.push(item); redraw(); toast(`تمت إضافة البند (${items.length}) ✓`); };
  const builder = createItemBuilder({ exceptional: false, onAdd });
  const save = button('حفظ الفاتورة', attempt(error, async () => {
    const totalPiastres = money(total), paidPiastres = money(paid);
    validateMerchantInvoice({ date: date.value, items, totalPiastres, paidPiastres });
    const payments = paidPiastres > 0 ? [newPayment(paidPiastres, date.value)] : [];
    const inv = { id: uid(), merchantId: merchant.id, date: date.value, items, totalPiastres, payments, createdAt: nowISO() };
    await setKV('settings', merchantInvoiceKey(inv.id), inv);
    location.hash = `#/merchants?m=${merchant.id}&i=${inv.id}`;
  }));
  redraw();
  return [
    el('div', { className: 'card inv-bar' }, el('h3', { textContent: `فاتورة جديدة للتاجر: ${merchant.name}` }),
      link(`#/merchants?m=${merchant.id}`, 'رجوع', 'btn light')),
    el('div', { className: 'card no-print' }, el('div', { className: 'row' }, lab('التاريخ', date))),
    builder.card,
    el('div', { className: 'card no-print' }, list,
      el('div', { className: 'row' }, lab('الإجمالي (جنيه)', total), lab('المدفوع (جنيه)', paid))),
    error, el('div', { className: 'actions no-print' }, save),
  ];
}

// ---------- عرض الفاتورة وطباعتها (جدول فقط) ----------
async function invoiceView(merchant, inv) {
  const [layout, saved] = await Promise.all([getLayout(), getKV('settings', 'merchantPrint', {})]);
  const margins = { top: Number(saved.top) || 0, bottom: Number(saved.bottom) || 0 };
  const holder = el('div', { className: 'merchant-sheet' }), error = el('div', { className: 'err no-print' });
  const invoice = { invoiceDate: inv.date, netContractPiastres: inv.totalPiastres };
  const data = { customer: { name: merchant.name, phone: merchant.phone }, invoice, items: inv.items, payments: inv.payments };
  const strip = el('div', { className: 'mp-strip' },
    el('span', {}, el('small', { textContent: 'السيد / ' }), el('b', { textContent: merchant.name })),
    el('span', {}, el('small', { textContent: 'التاريخ: ' }), el('b', { textContent: formatDate(inv.date) })),
    ...(merchant.phone ? [el('span', {}, el('small', { textContent: 'الهاتف: ' }), el('b', { textContent: merchant.phone }))] : []));
  const draw = () => {
    const design = { ...layout.design, wm: { ...layout.design.wm, on: false } };
    holder.replaceChildren(strip, sheet(data, '', { ...layout, ...margins, design, mode: 'letterhead', totals: true, payments: false }));
  };
  const top = el('input', { type: 'number', min: 0, step: 'any', value: margins.top });
  const bottom = el('input', { type: 'number', min: 0, step: 'any', value: margins.bottom });
  const keep = async () => {
    margins.top = Number(top.value) || 0; margins.bottom = Number(bottom.value) || 0;
    await setKV('settings', 'merchantPrint', margins); draw();
  };
  top.onchange = bottom.onchange = keep;
  const t = merchantInvoiceTotals(inv);
  const payAmount = el('input', { placeholder: `حتى ${formatEGP(t.remaining)}`, inputMode: 'decimal' });
  const pay = button('تسجيل دفعة', attempt(error, async () => {
    const amount = money(payAmount);
    if (amount <= 0) throw new Error('اكتب مبلغ الدفعة');
    if (amount > t.remaining) throw new Error(`الدفعة أكبر من المتبقي (${formatEGP(t.remaining)})`);
    await setKV('settings', merchantInvoiceKey(inv.id), { ...inv, payments: [...inv.payments, newPayment(amount, localToday())] });
    toast('تم تسجيل الدفعة ✓'); navigate();
  }), 'btn light');
  const remove = button('حذف الفاتورة', attempt(error, async () => {
    if (!confirm('حذف هذه الفاتورة نهائياً؟')) return;
    await deleteMerchantInvoiceForever(inv.id);
    location.hash = `#/merchants?m=${merchant.id}`;
  }), 'btn danger');
  draw();
  const state = t.remaining > 0 ? `المتبقي ${formatEGP(t.remaining)}` : 'مسددة بالكامل';
  const info = el('span', { className: 'chip ' + (t.remaining > 0 ? 'due' : 'ok'), textContent: state });
  return [
    el('div', { className: 'card no-print inv-bar' }, el('div', { className: 'inv-info' }, el('b', { textContent: merchant.name }), info),
      el('div', { className: 'actions' }, button('طباعة', () => printAs(`فاتورة ${merchant.name}`)),
        link(`#/merchants?m=${merchant.id}`, 'ملف التاجر', 'btn light'), remove)),
    el('div', { className: 'card no-print' }, el('div', { className: 'row' }, lab('دفعة جديدة (جنيه)', payAmount), pay,
      lab('مسافة أعلى الجدول (مم)', top), lab('مسافة أسفل الجدول (مم)', bottom))),
    error, holder,
  ];
}

export async function renderMerchants(view, params) {
  const { merchants, invoices } = await load();
  const merchant = merchants.find((m) => m.id === params.get('m'));
  if (!merchant) return view.append(...merchantsList({ merchants, invoices }));
  const inv = invoices.find((i) => i.id === params.get('i') && i.merchantId === merchant.id);
  if (inv) return view.append(...(await invoiceView(merchant, inv)));
  if (params.get('new') === '1') return view.append(...(await newInvoice(merchant)));
  return view.append(...merchantFile(merchant, invoices, merchants));
}
