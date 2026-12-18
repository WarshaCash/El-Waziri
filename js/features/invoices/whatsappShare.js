// مشاركة الفاتورة كملف PDF على واتساب.
// الهاتف/الجهاز اللوحي: نافذة المشاركة الأصلية (Web Share) فيُرسَل ملف PDF نفسه إلى واتساب مباشرة.
// الحاسوب (حيث لا تدعم المتصفحات مشاركة الملفات): يُنزَّل الملف ثم يُفتح واتساب على محادثة العميل لإرفاقه.
import { formatDate, formatEGP } from '../../core/formatters.js';
import { toLatinDigits } from '../../core/validators.js';
import { invoiceTotals } from '../../domain/accounting.js';
import { businessNameFrom } from '../../domain/expenses.js';
import { getKV } from '../../infrastructure/db/store.js';
import { safeName } from '../../infrastructure/backup.js';
import { invoicePdfBytes, savePdfBytes } from '../archive/archive.js';

/** رقم واتساب الدولي من رقم مصري محلي (01012345678 → 201012345678)، أو '' إن لم يكن صالحاً. */
export function whatsappNumber(phone) {
  const digits = toLatinDigits(String(phone ?? '')).replace(/\D/g, '');
  if (/^01\d{9}$/.test(digits)) return `2${digits}`;
  if (/^201\d{9}$/.test(digits)) return digits;
  return '';
}

/** رابط محادثة واتساب بنص جاهز (بدون رقم: يختار المستخدم جهة الاتصال). */
export const whatsappLink = (number, text) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

/** رسالة مرافقة للملف: ملخص الفاتورة والمتبقي. */
export function invoiceMessage({ customer, invoice, totals, business }) {
  const lines = [
    `السلام عليكم ${customer?.name || ''}`.trim(),
    `مرفق فاتورتكم بتاريخ ${formatDate(invoice.invoiceDate)}.`,
    `الإجمالي: ${formatEGP(totals.net)}`,
    `المدفوع: ${formatEGP(totals.paid)}`,
    totals.remaining > 0 ? `المتبقي: ${formatEGP(totals.remaining)}` : 'الفاتورة مسددة بالكامل ✅',
    business ? `شكراً لتعاملكم مع ${business}.` : 'شكراً لتعاملكم معنا.',
  ];
  return lines.join('\n');
}

/** الفاتورة كاملة كنص (للإرسال المباشر عبر رابط واتساب عندما لا تدعم المنصة مشاركة الملفات). */
export function invoiceFullText({ customer, invoice, items, totals, business }) {
  const rows = (items || []).map((i, n) => {
    const lines = i.lines && i.lines.length ? i.lines.map(l => [l.text, l.size].filter(x => x && x !== '—').join(' ')).join('، ') : [i.description, i.sizeText].filter(Boolean).join(' ');
    const price = i.unitPricePiastres > 0 ? ` = ${formatEGP(i.qty * i.unitPricePiastres)}` : '';
    return `${n + 1}) ${lines} × ${i.qty}${price}`;
  });
  return [`*${business || 'فاتورة'}*`, `العميل: ${customer?.name || ''}`.trim(), `التاريخ: ${formatDate(invoice.invoiceDate)}`, '', ...rows, '',
    `الإجمالي: ${formatEGP(totals.net)}`, `المدفوع: ${formatEGP(totals.paid)}`,
    totals.remaining > 0 ? `المتبقي: ${formatEGP(totals.remaining)}` : 'الفاتورة مسددة بالكامل ✅'].join('\n');
}

const canShareFile = (file) => typeof navigator.canShare === 'function' && typeof navigator.share === 'function'
  && navigator.canShare({ files: [file] });

/** يجهّز ملف PDF للفاتورة الكاملة ونص الرسالة (عملية بطيئة على الهاتف، لذلك تُنفَّذ مسبقاً قبل الضغط). */
export async function prepareInvoicePdf(data, clause) {
  const { customer, invoice } = data;
  const totals = invoiceTotals(data.items, data.payments, invoice);
  const business = businessNameFrom(await getKV('settings', 'printBiz', null));
  const bytes = await invoicePdfBytes(data, clause);
  const name = `فاتورة ${safeName(customer?.name || 'عميل')}.pdf`;
  return { bytes, name, text: invoiceMessage({ customer, invoice, totals, business }), full: invoiceFullText({ customer, invoice, items: data.items, totals, business }) };
}

/**
 * يشارك PDF الفاتورة الكاملة. النتيجة:
 *  - { how: 'shared' } فُتحت نافذة المشاركة، أو { how: 'cancelled' } أغلقها المستخدم.
 *  - { how: 'needs-tap', ready } انتهت مهلة لمسة المستخدم أثناء تجهيز الملف: الملف جاهز ويُمرَّر ready في الضغطة التالية.
 *  - { how: 'download', name, link } لا تدعم المنصة مشاركة الملفات: نُزِّل الملف ويُفتح واتساب عبر link.
 * مهم: عند تمرير ready يُستدعى navigator.share بشكل متزامن داخل الضغطة (شرط المتصفحات لفتح نافذة المشاركة).
 */
export async function shareInvoicePdf(data, clause, ready = null) {
  const { customer } = data;
  const prepared = ready || await prepareInvoicePdf(data, clause);
  const { bytes, name, text } = prepared;
  const file = new File([bytes], name, { type: 'application/pdf' });
  if (canShareFile(file)) {
    try {
      await navigator.share({ files: [file], text, title: name });
      return { how: 'shared' };
    } catch (error) {
      if (error?.name === 'AbortError') return { how: 'cancelled' };
      // أي خطأ آخر من نافذة المشاركة: نكمل بالطريقة البديلة بدل أن يضيع الملف
    }
  }
  await savePdfBytes(bytes, name, customer, null);
  return { how: 'download', name, link: whatsappLink(whatsappNumber(customer?.phone), prepared.full || text) };
}
