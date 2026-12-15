// التجار الذين يشترون عفشاً جاهزاً ويبيعونه لعملائهم: السجلات تُحفظ في الإعدادات (merchant:<id> و merchantInvoice:<id>).
// دوال نقية: التحقق والحسابات.
import { normalizePhone } from '../core/validators.js';

const MERCHANT = 'merchant:';
const INVOICE = 'merchantInvoice:';

export const merchantKey = (id) => MERCHANT + id;
export const merchantInvoiceKey = (id) => INVOICE + id;

const valuesOf = (rows, prefix) => rows.filter((r) => String(r.key).startsWith(prefix) && r.value).map((r) => r.value);

export const merchantsFrom = (rows) => valuesOf(rows, MERCHANT).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
export const merchantInvoicesFrom = (rows) => valuesOf(rows, INVOICE)
  .map((inv) => ({ ...inv, items: inv.items || [], payments: inv.payments || [] }))
  .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : String(b.createdAt).localeCompare(String(a.createdAt))));

const clean = (s) => String(s || '').trim().replace(/\s+/g, ' ');

/** بيانات تاجر (جديد أو معدَّل): الاسم مطلوب وغير مكرر، والهاتف 11 رقماً بالضبط، والتاريخ صحيح. existing = بقية التجار. */
export function validateMerchant({ name, phone, date }, existing) {
  const n = clean(name);
  if (n.length < 2) throw new Error('اكتب اسم التاجر');
  if (existing.some((m) => clean(m.name) === n)) throw new Error('يوجد تاجر بنفس الاسم');
  const p = normalizePhone(phone);
  if (date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new Error('التاريخ مطلوب');
  return { name: n, phone: p };
}

const sum = (list) => list.reduce((s, x) => s + x, 0);
export const itemsSum = (items) => sum(items.map((i) => i.qty * i.unitPricePiastres));

/** الإجمالي والمدفوع والمتبقي لفاتورة تاجر. */
export function merchantInvoiceTotals(inv) {
  const paid = sum(inv.payments.filter((p) => p.status === 'active').map((p) => p.amountPiastres));
  return { total: inv.totalPiastres, paid, remaining: Math.max(inv.totalPiastres - paid, 0) };
}

/** مجموع فواتير تاجر واحد. */
export function merchantAccount(invoices) {
  const rows = invoices.map(merchantInvoiceTotals);
  return {
    count: rows.length, total: sum(rows.map((r) => r.total)),
    paid: sum(rows.map((r) => r.paid)), remaining: sum(rows.map((r) => r.remaining)),
  };
}

/** يتحقق من فاتورة تاجر قبل الحفظ. */
export function validateMerchantInvoice({ date, items, totalPiastres, paidPiastres }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new Error('تاريخ الفاتورة مطلوب');
  if (!items.length) throw new Error('أضف بنداً واحداً على الأقل');
  if (!Number.isInteger(totalPiastres) || totalPiastres <= 0) throw new Error('الإجمالي يجب أن يكون أكبر من صفر');
  if (paidPiastres < 0 || paidPiastres > totalPiastres) throw new Error('المدفوع لا يزيد عن الإجمالي');
  return true;
}

/** حساب سريع بلا بنود: الإجمالي أكبر من صفر والمدفوع لا يزيد عنه. */
export function validateQuickAccount({ totalPiastres, paidPiastres }) {
  if (!Number.isInteger(totalPiastres) || totalPiastres <= 0) throw new Error('اكتب المبلغ');
  if (paidPiastres < 0 || paidPiastres > totalPiastres) throw new Error('المدفوع لا يزيد عن المبلغ');
  return true;
}

/** يوزّع تحصيلاً من التاجر على فواتيره الأقدم فالأحدث: [{ id, amount }]. يرمي خطأ إن زاد عن المتبقي. */
export function allocatePayment(invoices, amountPiastres) {
  if (!Number.isInteger(amountPiastres) || amountPiastres <= 0) throw new Error('اكتب مبلغ التحصيل');
  const open = [...invoices].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((inv) => ({ id: inv.id, left: merchantInvoiceTotals(inv).remaining })).filter((x) => x.left > 0);
  const owed = open.reduce((s, x) => s + x.left, 0);
  if (amountPiastres > owed) throw new Error('المبلغ أكبر من المتبقي على التاجر');
  const out = [];
  let rest = amountPiastres;
  for (const inv of open) {
    if (rest <= 0) break;
    const take = Math.min(inv.left, rest);
    out.push({ id: inv.id, amount: take });
    rest -= take;
  }
  return out;
}
