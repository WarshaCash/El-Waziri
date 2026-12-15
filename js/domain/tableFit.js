// قواعد نقية (بلا DOM) لتمدد جدول الأصناف وتقلصه: معاملات التصغير، توزيع الفراغ، وتوزيع الأصناف على الصفحات.

const MIN_FONT_PT = 6.5; // أصغر خط مقروء عند تقليص الجدول
const MAX_ROW_GROW_MM = 14; // أقصى زيادة لارتفاع الصنف الواحد عند التمدد؛ الباقي يملؤه صف فارغ
export const MIN_TABLE_MM = 40; // أقل ارتفاع للجدول عند إفساح مكان لسجل الدفعات
const SCALE_STEP = 0.03;
const EPS = 0.01;

/** معاملات التصغير المتاحة من 1 نزولاً إلى أصغر معامل يُبقي الخط مقروءاً. */
export function fitScales(fontPt) {
  const min = Math.min(1, Math.max(0.5, MIN_FONT_PT / fontPt)), out = [];
  for (let s = 1; s > min + 1e-9; s -= SCALE_STEP) out.push(+s.toFixed(3));
  out.push(+min.toFixed(3));
  return out;
}

/** أكبر معامل يتسع عنده المحتوى؛ وإن لم يتسع أي معامل يُعاد القياس عند أصغرها مع fitted=false. */
export function pickFit(scales, measureAt, fits) {
  let m = null;
  for (const s of scales) {
    m = measureAt(s);
    if (fits(m)) return { m, fitted: true };
  }
  return { m, fitted: false };
}

/** يوزّع الفراغ على الأصناف بالتساوي بسقف لكل صنف، والباقي يُترك لصف تعبئة فارغ. */
export function growRows(count, free, cap = MAX_ROW_GROW_MM) {
  const room = Math.max(0, free);
  if (!count) return { grow: [], leftover: room };
  const per = Math.min(room / count, cap);
  return { grow: Array(count).fill(per), leftover: room - per * count };
}

/** ما يأخذه عنصر نامٍ (سجل الدفعات) من مساحة الجدول: موجب = الجدول يتقلص، سالب = يتمدد. */
export function slotDelta(actual, reserved, gap) {
  return actual > 0 ? actual - reserved : -(reserved + gap);
}

/** توزيع متتابع للارتفاعات على صفحات؛ roomAt(i) = المتاح في الصفحة i. يعيد مصفوفات فهارس. */
function packHeights(heights, roomAt) {
  const pages = [];
  let cur = [], used = 0;
  heights.forEach((h, i) => {
    if (cur.length && used + h > roomAt(pages.length) + EPS) { pages.push(cur); cur = []; used = 0; }
    cur.push(i);
    used += h;
  });
  if (cur.length) pages.push(cur);
  return pages;
}

/** كالسابق، لكن الصفحة الأخيرة لها متاح أصغر (roomLast) لأنها تحمل الإجماليات وسجل الدفعات. */
export function packWithLast(heights, roomAt, roomLast) {
  const pages = packHeights(heights, roomAt);
  const last = pages[pages.length - 1];
  if (!last) return pages;
  const need = last.reduce((t, i) => t + heights[i], 0);
  if (need <= roomLast(pages.length - 1) + EPS) return pages;
  const head = pages.slice(0, -1);
  const tail = packHeights(last.map(i => heights[i]), k => roomLast(head.length + k));
  return [...head, ...tail.map(p => p.map(i => last[i]))];
}
