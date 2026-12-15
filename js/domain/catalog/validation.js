// تحقق مشترك لقواعد الأقسام. المقاسات بالسنتيمتر دائماً وهي حرة: أي رقم أكبر من صفر بلا حد أدنى أو أقصى.

/** يتحقق أن القيمة عدد صحيح بين min و max، أو يرمي خطأً مفهوماً باسم الحقل. */
export function int(value, min, max, label) {
  const n = Number(value);
  if (value === '' || !Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${label} يجب أن يكون عدداً صحيحاً من ${min} إلى ${max}`);
  }
  return n;
}

/** القيمة الرقمية المُدخلة لقسم عدد/مقاس (تقبل الأسماء القديمة للحقل للتوافق مع بيانات سابقة). */
export const rawNumber = (raw) => raw.value ?? raw.sizeCm ?? raw.doors ?? raw.chairs;

/** مقاس حر بالسنتيمتر: أي رقم أكبر من صفر (يقبل الكسور مثل 187.5) بلا حد أدنى أو أقصى. */
export function freeSize(value, label = 'المقاس') {
  const text = String(value ?? '').trim();
  const n = Number(text);
  if (!text || !Number.isFinite(n) || n <= 0) throw new Error(`${label}: اكتب رقماً أكبر من صفر`);
  return n;
}

/** المقاس العام للبند: العرض × الطول بالسنتيمتر (اختياري، لكن إن كُتب أحدهما وجب الآخر). حر بلا حدود. */
export function normalizeSize(width, length) {
  const w = String(width ?? '').trim();
  const l = String(length ?? '').trim();
  if (!w && !l) return null;
  const W = Number(w);
  const L = Number(l);
  const valid = (n) => Number.isFinite(n) && n > 0;
  if (!w || !l || !valid(W) || !valid(L)) {
    throw new Error('المقاس: أدخل العرض والطول معاً كرقمين أكبر من صفر بالسنتيمتر');
  }
  return { widthCm: W, lengthCm: L, text: `${W} × ${L} سم` };
}
