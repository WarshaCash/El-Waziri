// حقول البيانات المتاحة للقوالب + بيانات المعرض والشروط. لا حسابات هنا: كل الأرقام من accounting.js.
import { getKV, setKV } from '../../infrastructure/db/store.js';
import { invoiceTotals, lineTotal } from '../../domain/accounting.js';
import { formatEGP, formatDate } from '../../core/formatters.js';
import { amountInWords } from '../../core/words.js';

export const DEFAULT_CLAUSE_TEXT = 'اذا حدث ارتفاع في الاسعار خارج عن ارادتنا من تعويم او حروب او ازمات داخل البلد خلال فتره التعاقد يتم احتساب نسبه الزياده علي العقد وذلك بعد ال50% المقدم واذا تم دفع ال 75% يتحمل المصنع الزيادات.';
export const TERM_SECTIONS = [['clause', 'شرط الأسعار'], ['payment', 'شروط الدفع'], ['delivery', 'مواعيد التسليم'], ['manufacturing', 'شروط التصنيع'], ['sizeChange', 'تعديل المقاسات'], ['cancel', 'سياسة الإلغاء'], ['notes', 'ملاحظات إضافية']];
export const DEFAULT_BIZ = { name: 'معرض و ورشة أولاد الحاج حمادة نافع وزيري', phone: '01114010151', whatsapp: '', address: '', manager: 'محمد حمادة نافع', employee: '', footer: '', terms: { payment: '', delivery: '', manufacturing: '', sizeChange: '', cancel: '', notes: '' } };
export async function getBiz() { const b = await getKV('settings', 'printBiz', {}); return { ...DEFAULT_BIZ, ...b, terms: { ...DEFAULT_BIZ.terms, ...(b.terms || {}) } }; }
export const saveBiz = b => setKV('settings', 'printBiz', b);

/** [المفتاح، التسمية]. المفاتيح التي لا قيمة لها تُخفى تلقائياً عند الطباعة. */
export const FIELDS = [
  ['customer.name', 'اسم العميل'], ['customer.phone', 'هاتف العميل'], ['customer.address', 'عنوان العميل'],
  ['invoice.date', 'تاريخ المستند'], ['today', 'تاريخ اليوم'], ['doc.no', 'رقم المستند'], ['doc.title', 'عنوان المستند'],
  ['biz.name', 'اسم المعرض'], ['biz.phone', 'هاتف المعرض'], ['biz.whatsapp', 'واتساب المعرض'], ['biz.address', 'عنوان المعرض'], ['biz.manager', 'مدير المعرض'], ['biz.employee', 'الموظف المسؤول'], ['biz.footer', 'العبارة الختامية'],
  ['money.net', 'إجمالي الفاتورة'], ['money.paid', 'إجمالي المدفوع'], ['money.remaining', 'المتبقي'], ['money.words', 'الإجمالي بالحروف'],
  ['pay.amount', 'مبلغ الدفعة'], ['pay.words', 'مبلغ الدفعة بالحروف'], ['pay.date', 'تاريخ الدفعة'], ['pay.method', 'طريقة الدفع'], ['pay.note', 'ملاحظات الدفعة'], ['pay.receipt', 'رقم السند'],
];
export const fieldLabel = k => (FIELDS.find(f => f[0] === k) || [0, k])[1];

/** يبني سياق الطباعة من بيانات الفاتورة الفعلية. ctx.totals من accounting.js فقط. */
export function makeCtx(data, { biz = DEFAULT_BIZ, clause = DEFAULT_CLAUSE_TEXT, payment = null, docNo = '', docTitle = '', today = new Date().toISOString().slice(0, 10) } = {}) {
  return { customer: data.customer || {}, invoice: data.invoice || {}, items: data.items || [], payments: (data.payments || []).filter(p => p.status === 'active'), payment, biz, clause, docNo, docTitle, today, totals: invoiceTotals(data.items || [], data.payments || [], data.invoice) };
}
const METHOD = { cash: 'نقدي', transfer: 'تحويل', check: 'شيك', wallet: 'محفظة' };
export function resolveField(ctx, key) {
  const c = ctx.customer, p = ctx.payment, t = ctx.totals;
  switch (key) {
    case 'customer.name': return c.name || ''; case 'customer.phone': return c.phone || ''; case 'customer.address': return c.address || '';
    case 'invoice.date': return ctx.invoice.invoiceDate ? formatDate(ctx.invoice.invoiceDate) : ''; case 'today': return formatDate(ctx.today);
    case 'doc.no': return ctx.docNo || ''; case 'doc.title': return ctx.docTitle || '';
    case 'biz.name': return ctx.biz.name || ''; case 'biz.phone': return ctx.biz.phone || ''; case 'biz.whatsapp': return ctx.biz.whatsapp || ''; case 'biz.address': return ctx.biz.address || '';
    case 'biz.manager': return ctx.biz.manager || ''; case 'biz.employee': return ctx.biz.employee || ''; case 'biz.footer': return ctx.biz.footer || '';
    case 'money.net': return formatEGP(t.net); case 'money.paid': return formatEGP(t.paid); case 'money.remaining': return formatEGP(t.remaining); case 'money.words': return amountInWords(t.net);
    case 'pay.amount': return p ? formatEGP(p.amountPiastres) : ''; case 'pay.words': return p ? amountInWords(p.amountPiastres) : '';
    case 'pay.date': return p ? formatDate(p.paidAt) : ''; case 'pay.method': return p ? (METHOD[p.method] || p.method || '') : '';
    case 'pay.note': return p?.notes || ''; case 'pay.receipt': return p ? (p.receiptNo || '') : '';
    default: return '';
  }
}
/** {key} داخل أي نص يُستبدل بقيمة الحقل (المجهول يبقى كما هو) */
export const fillTokens = (text, ctx) => String(text ?? '').replace(/\{([\w.]+)\}/g, (m, k) => FIELDS.some(f => f[0] === k) ? resolveField(ctx, k) : m);
export { lineTotal };
