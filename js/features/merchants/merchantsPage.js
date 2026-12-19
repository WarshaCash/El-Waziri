// صفحة التجار: ملف لكل تاجر، وفواتيره (نفس بنود العفش وجدول الفاتورة) تُطبع بلا ترويسة ولا تذييل.
import { el } from '../../core/dom.js';
import { getAll, getKV, setKV } from '../../infrastructure/db/store.js';
import { loadCatalog } from '../../infrastructure/catalogStore.js';
import { formatDate, formatEGP, localToday, parsePiastres, uid, nowISO, moneyInputText } from '../../core/formatters.js';
import {
  itemsSum, merchantAccount, merchantInvoiceKey, merchantInvoiceTotals, merchantInvoicesFrom, merchantKey,
  merchantsFrom, validateMerchant, validateMerchantInvoice, allocatePayment,
} from '../../domain/merchants.js';
import { toLatinDigits } from '../../core/validators.js';
import { lab } from '../../ui/controls.js';
import { toast, toastUndo } from '../../ui/ui.js';
import { mountFab } from '../../ui/fab.js';
import { emptyState } from '../../ui/emptyState.js';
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
/** مبلغ حقل بالقروش: الفارغ = 0، وأي نص غير صالح يرمي خطأً يظهر للمستخدم (بدل أن يُعامَل كصفر بصمت). */
const money = (input, label = 'المبلغ') => {
  if (!input.value.trim()) return 0;
  try { return parsePiastres(input.value); } catch { throw new Error(`${label} غير صالح: اكتب أرقاماً فقط (مثل 1500 أو 1500.50)`); }
};
/** حقل هاتف: أرقام فقط وحتى 11 رقماً (يقبل الأرقام العربية). */
const phoneInput = (value = '') => {
  const input = el('input', { placeholder: '11 رقماً', inputMode: 'numeric', maxLength: 11, value });
  input.oninput = () => { input.value = toLatinDigits(input.value).replace(/\D/g, '').slice(0, 11); };
  return input;
};
const piastresText = moneyInputText;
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
/** إضافة سريعة: اسم التاجر (جديد أو موجود) + الهاتف (للجديد فقط) ثم فتح فاتورة جديدة.
 *  التاجر الجديد لا يُحفظ إلا مع حفظ أول فاتورة له. */
function quickCard(merchants) {
  const error = el('div', { className: 'err' });
  const name = el('input', { placeholder: 'اسم التاجر', maxLength: 60, autocomplete: 'off' });
  name.setAttribute('list', 'merchant-names');
  const phone = phoneInput();
  const known = () => merchants.find((m) => m.name === name.value.trim().replace(/\s+/g, ' '));
  const save = button('إنشاء فاتورة', attempt(error, async () => {
    const merchant = known();
    if (merchant) { location.hash = `#/merchants?m=${merchant.id}&new=1`; return; }
    const data = validateMerchant({ name: name.value, phone: phone.value }, merchants);
    location.hash = `#/merchants?new=1&name=${encodeURIComponent(data.name)}&phone=${data.phone}`;
  }), 'btn');
  const form = el('form', { className: 'row', onsubmit: (e) => { e.preventDefault(); save.click(); } },
    lab('التاجر', name), lab('الهاتف', phone), save);
  const names = el('datalist', { id: 'merchant-names' }, ...merchants.map((m) => el('option', { value: m.name })));
  return el('div', { className: 'card' }, el('h3', { textContent: 'إضافة سريعة' }), form, error, names);
}

/** يحذف التاجر مع فواتيره ويعرض «تراجع» يعيد كل ذلك كما كان (بدل سؤال التأكيد). */
async function deleteMerchantWithUndo(merchant, mine) {
  await deleteMerchantForever(merchant.id);
  const withInvoices = mine.length ? ` مع ${mine.length} فاتورة` : '';
  toastUndo(`تم حذف التاجر «${merchant.name}»${withInvoices}`, async () => {
    await setKV('settings', merchantKey(merchant.id), merchant);
    for (const inv of mine) await setKV('settings', merchantInvoiceKey(inv.id), inv);
    navigate();
  });
}

/** زر حذف التاجر في القائمة (يُعيد رسم الصفحة بعده). */
const rowDelete = (merchant, mine) => button('حذف', async () => {
  await deleteMerchantWithUndo(merchant, mine);
  navigate();
}, 'btn danger sm');

function merchantsList({ merchants, invoices }) {
  const rows = merchants.map((m) => {
    const mine = invoices.filter((i) => i.merchantId === m.id), a = merchantAccount(mine);
    return [m.name, m.phone || '-', a.count, formatEGP(a.total), formatEGP(a.paid), formatEGP(a.remaining),
      el('span', { className: 'actions' }, link(`#/merchants?m=${m.id}`, 'فتح الملف'), rowDelete(m, mine))];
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
    const parts = allocatePayment(mine, money(amount, 'مبلغ التحصيل'));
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
function dropMerchantButton(merchant, mine) {
  const error = el('span', { className: 'err' });
  const wrap = el('span', {}, button('حذف التاجر', attempt(error, async () => {
    await deleteMerchantWithUndo(merchant, mine);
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
  const empty = emptyState({ title: 'لا توجد فواتير لهذا التاجر', text: 'سجّل أول فاتورة من هذا التاجر ليظهر حسابه هنا.', action: 'فاتورة جديدة', href: `#/merchants?m=${merchant.id}&new=1` });
  return [
    el('div', { className: 'card inv-bar' },
      el('div', { className: 'inv-info' }, el('h2', { className: 'pname', textContent: merchant.name }),
        el('span', { className: 'pal-sub', textContent: `${merchant.phone || ''}  -  ${formatDate(merchant.createdAt)}` })),
      el('div', { className: 'actions' }, link(`#/merchants?m=${merchant.id}&new=1`, 'فاتورة جديدة', 'btn'),
        button('تعديل البيانات', () => { edit.hidden = !edit.hidden; }, 'btn light'), link('#/merchants', 'كل التجار', 'btn light'),
        dropMerchantButton(merchant, mine))),
    edit,
    el('div', { className: 'grid' }, kpi('عدد الفواتير', String(a.count)), kpi('إجمالي الفواتير', formatEGP(a.total)),
      kpi('إجمالي المدفوع', formatEGP(a.paid)), kpi('المتبقي على التاجر', formatEGP(a.remaining))),
    ...(a.remaining > 0 ? [collectRow(merchant, mine)] : []),
    el('div', { className: 'card' }, el('h3', { textContent: 'الفواتير' }),
      mine.length ? table(['التاريخ', 'البنود', 'الإجمالي', 'المدفوع', 'المتبقي', ''], rows) : empty),
  ];
}

// ---------- فاتورة جديدة ----------
/** pending = تاجر جديد لم يُحفظ بعد: يُحفظ مع أول فاتورة فقط، فلا يبقى تاجر بلا فواتير لو انصرف المستخدم. */
async function newInvoice(merchant, pending = false) {
  await loadCatalog();
  const items = [];
  const date = el('input', { type: 'date', value: localToday() });
  const total = el('input', { placeholder: 'الإجمالي بالجنيه', inputMode: 'decimal' });
  const paid = el('input', { placeholder: 'المدفوع بالجنيه (اختياري)', inputMode: 'decimal' });
  const list = el('div'), error = el('div', { className: 'err no-print' });
  let manual = false, saving = false;
  const redraw = () => {
    const sum = itemsSum(items);
    if (!manual && sum > 0) total.value = piastresText(sum);
    list.replaceChildren(itemsTable(items, (i) => { items.splice(i, 1); redraw(); }));
  };
  total.oninput = () => { manual = total.value.trim() !== ''; };
  const onAdd = (item) => { items.push(item); redraw(); toast(`تمت إضافة البند (${items.length}) ✓`); };
  const builder = createItemBuilder({ exceptional: false, onAdd });
  const save = button('حفظ الفاتورة', attempt(error, async () => {
    const totalPiastres = money(total, 'الإجمالي'), paidPiastres = money(paid, 'المدفوع');
    validateMerchantInvoice({ date: date.value, items, totalPiastres, paidPiastres });
    if (saving) return;
    saving = true;
    try {
      if (pending) {
        const data = validateMerchant({ name: merchant.name, phone: merchant.phone }, merchantsFrom(await getAll('settings')));
        await setKV('settings', merchantKey(merchant.id), { ...merchant, ...data });
      }
      const payments = paidPiastres > 0 ? [newPayment(paidPiastres, date.value)] : [];
      const inv = { id: uid(), merchantId: merchant.id, date: date.value, items, totalPiastres, payments, createdAt: nowISO() };
      await setKV('settings', merchantInvoiceKey(inv.id), inv);
      location.hash = `#/merchants?m=${merchant.id}&i=${inv.id}`;
    } catch (e) { saving = false; throw e; }
  }));
  redraw();
  return [
    el('div', { className: 'card inv-bar' }, el('h3', { textContent: `فاتورة جديدة للتاجر: ${merchant.name}` }),
      link(pending ? '#/merchants' : `#/merchants?m=${merchant.id}`, 'رجوع', 'btn light')),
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
    const amount = money(payAmount, 'مبلغ الدفعة');
    if (amount <= 0) throw new Error('اكتب مبلغ الدفعة');
    if (amount > t.remaining) throw new Error(`الدفعة أكبر من المتبقي (${formatEGP(t.remaining)})`);
    await setKV('settings', merchantInvoiceKey(inv.id), { ...inv, payments: [...inv.payments, newPayment(amount, localToday())] });
    toast('تم تسجيل الدفعة ✓'); navigate();
  }), 'btn light');
  const remove = button('حذف الفاتورة', attempt(error, async () => {
    await deleteMerchantInvoiceForever(inv.id);
    toastUndo('تم حذف الفاتورة', async () => { await setKV('settings', merchantInvoiceKey(inv.id), inv); navigate(); });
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

/** تاجر جديد قادم من «الإضافة السريعة» (لم يُحفظ): من الاسم والهاتف في الرابط، وإلا null. */
function pendingMerchant(params, merchants) {
  if (params.get('new') !== '1' || !params.get('name')) return null;
  try {
    return { id: uid(), ...validateMerchant({ name: params.get('name'), phone: params.get('phone') }, merchants), createdAt: localToday() };
  } catch { return null; }
}

export async function renderMerchants(view, params) {
  const { merchants, invoices } = await load();
  const merchant = merchants.find((m) => m.id === params.get('m'));
  if (!merchant) {
    const draft = pendingMerchant(params, merchants);
    if (draft) return view.append(...(await newInvoice(draft, true)));
    view.append(...merchantsList({ merchants, invoices }));
    return undefined;
  }
  const inv = invoices.find((i) => i.id === params.get('i') && i.merchantId === merchant.id);
  if (inv) return view.append(...(await invoiceView(merchant, inv)));
  if (params.get('new') === '1') return view.append(...(await newInvoice(merchant)));
  view.append(...merchantFile(merchant, invoices, merchants));
  mountFab(view).set('فاتورة جديدة', () => { location.hash = `#/merchants?m=${merchant.id}&new=1`; });
  return undefined;
}
