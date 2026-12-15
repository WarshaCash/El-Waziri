// تخطيط وضع «ملء المساحة»: الرأس والتذييل وكل ما حول الجدول ثابت تماماً؛ الجدول وحده يمتد أو يضيق.
// العنصر النامي (سجل الدفعات) يبقى طرفه السفلي مثبتاً، ويأخذ حاجته من ارتفاع الجدول (أو يعيدها إن غاب).
import { MIN_TABLE_MM, slotDelta } from '../../domain/tableFit.js';
import { scopeOk } from './renderKit.js';

/** العناصر النامية وما تضيفه كل منها: measure(e) = ارتفاعها الفعلي (0 إن لم يظهر). */
export function growSlots(els, tableEl, measure) {
  const gap = e => Math.max(0, e.y - (tableEl.y + tableEl.h));
  return els.filter(e => e.grow && e.type !== 'items').map(e => {
    const h = measure(e);
    return { e, h, delta: slotDelta(h, e.h, gap(e)) };
  });
}

const deltaFor = (slots, pi, last) =>
  slots.filter(s => scopeOk(s.e, pi, last)).reduce((t, s) => t + s.delta, 0);

/** ارتفاع الجدول في الصفحة pi بعد إفساح ما تحتاجه العناصر النامية. */
export const tableHeightFor = (tableEl, slots, pi, last) => tableEl.h - deltaFor(slots, pi, last);

/** هل يبقى للجدول حد أدنى مقبول؟ وإلا يُعاد للتخطيط التقليدي (انتقال للصفحة التالية). */
export function fillFits(tableEl, slots) {
  const worst = Math.max(deltaFor(slots, 0, true), deltaFor(slots, 1, true));
  return tableEl.h - worst >= MIN_TABLE_MM;
}

/** مواضع العناصر في صفحة: الكل في مكانه التصميمي، والجدول بارتفاعه الجديد، والنامي مثبت من أسفله. */
export function layoutFilledPage(list, slots, pi, last) {
  const delta = deltaFor(slots, pi, last), out = [];
  for (const e of [...list].sort((a, b) => a.y - b.y || a.z - b.z)) {
    if (e.type === 'items') out.push({ e, y: e.y, h: e.h - delta });
    else if (e.grow) pushGrower(out, e, slots, pi, last);
    else out.push({ e, y: e.y, h: e.h });
  }
  return out;
}

function pushGrower(out, e, slots, pi, last) {
  const slot = slots.find(s => s.e === e);
  if (!slot || !slot.h) return;
  const below = slots.filter(s => scopeOk(s.e, pi, last) && s.e.y >= e.y).reduce((t, s) => t + s.delta, 0);
  out.push({ e, y: e.y - below, h: Math.max(slot.h, 1) });
}
