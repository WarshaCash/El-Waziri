// مشاركة الفاتورة كملف PDF على واتساب.
// الهاتف/الجهاز اللوحي: نافذة المشاركة الأصلية (Web Share) فيُرسَل ملف PDF نفسه إلى واتساب مباشرة.
// الحاسوب (حيث لا تدعم المتصفحات مشاركة الملفات): يُنزَّل الملف ثم يُفتح واتساب على محادثة العميل لإرفاقه.
import { formatDate, formatEGP } from '../../core/formatters.js';
import { toLatinDigits } from '../../core/validators.js';
import { invoiceTotals } from '../../domain/accounting.js';
import { businessNameFrom } from '../../domain/expenses.js';
import { getKV } from '../../infrastructure/db/store.js';
import { safeName } from '../../infrastructure/backup.js';
import { invoiceImages } from '../archive/archive.js';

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
    const lines = i.lines && i.lines.length ? i.lines.map(l => [l.text, l.size].filter(x => x && x !== '-' && x !== '—').join(' ')).join('، ') : [i.description, i.sizeText].filter(Boolean).join(' ');
    const price = i.unitPricePiastres > 0 ? ` = ${formatEGP(i.qty * i.unitPricePiastres)}` : '';
    return `${n + 1}) ${lines} × ${i.qty}${price}`;
  });
  return [`*${business || 'فاتورة'}*`, `العميل: ${customer?.name || ''}`.trim(), `التاريخ: ${formatDate(invoice.invoiceDate)}`, '', ...rows, '',
    `الإجمالي: ${formatEGP(totals.net)}`, `المدفوع: ${formatEGP(totals.paid)}`,
    totals.remaining > 0 ? `المتبقي: ${formatEGP(totals.remaining)}` : 'الفاتورة مسددة بالكامل ✅'].join('\n');
}

const canShareFile = (file) => typeof navigator.canShare === 'function' && typeof navigator.share === 'function'
  && navigator.canShare({ files: [file] });

/** يجهّز صور الفاتورة الكاملة مسبقاً (عملية بطيئة على الهاتف، لذلك تُنفَّذ قبل الضغط). */
export async function prepareInvoiceImages(data, clause) {
  const pngs = await invoiceImages(data, clause);
  const base = `فاتورة ${safeName(data.customer?.name || 'عميل')}`;
  return { images: pngs.map((b, i) => new File([b], pngs.length > 1 ? `${base} ${i + 1}.png` : `${base}.png`, { type: 'image/png' })) };
}

/** يحفظ الصور على الجهاز (حين لا تدعم المنصة مشاركة الملفات). */
function downloadImages(files) {
  files.forEach((f, i) => setTimeout(() => {
    const url = URL.createObjectURL(f), a = Object.assign(document.createElement('a'), { href: url, download: f.name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000);
  }, i * 400));
}

/**
 * يشارك صورة الفاتورة الكاملة عبر نافذة المشاركة الأصلية فيختار المستخدم واتساب ثم جهة الاتصال.
 * يُستدعى navigator.share بشكل متزامن داخل الضغطة (شرط المتصفحات). النتيجة:
 *  { how: 'shared' } | { how: 'cancelled' } | { how: 'unsupported' } (نُزِّلت الصورة) | { how: 'error', error }
 */
export async function shareInvoiceImages(prepared) {
  const files = prepared.images;
  if (!(typeof navigator.canShare === 'function' && typeof navigator.share === 'function' && navigator.canShare({ files }))) {
    downloadImages(files);
    return { how: 'unsupported' };
  }
  try {
    await navigator.share({ files });
    return { how: 'shared' };
  } catch (error) {
    if (error?.name === 'AbortError') return { how: 'cancelled' };
    return { how: 'error', error };
  }
}
