// تحقق مشترك لقواعد الأقسام. المقاسات بالسنتيمتر دائماً.
const MAX_SIZE_CM = 2000;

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

/** المقاس العام للبند: العرض × الطول بالسنتيمتر (اختياري، لكن إن كُتب أحدهما وجب الآخر). */
export function normalizeSize(width, length) {
  const w = String(width ?? '').trim();
  const l = String(length ?? '').trim();
  if (!w && !l) return null;
  const W = Number(w);
  const L = Number(l);
  const valid = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_SIZE_CM;
  if (!w || !l || !valid(W) || !valid(L)) {
    throw new Error(`المقاس: أدخل العرض والطول معاً كأعداد صحيحة بالسنتيمتر (من 1 إلى ${MAX_SIZE_CM})`);
  }
  return { widthCm: W, lengthCm: L, text: `${W} × ${L} سم` };
}
