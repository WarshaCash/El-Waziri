// عمليات تخطيط نقية (بلا DOM) للمصمم: محاذاة، توزيع، ترتيب، نطاقات الصفحات. كل القياسات بالمليمتر.
export const round = (v, d = 2) => { const k = 10 ** d; return Math.round((Number(v) + Number.EPSILON) * k) / k; };
export const snap = (v, step) => step > 0 ? round(Math.round(v / step) * step) : round(v);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function bbox(els) {
  if (!els.length) return null;
  const x1 = Math.min(...els.map(e => e.x)), y1 = Math.min(...els.map(e => e.y)), x2 = Math.max(...els.map(e => e.x + e.w)), y2 = Math.max(...els.map(e => e.y + e.h));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}
/** محاذاة: left|hcenter|right|top|vmiddle|bottom — إلى حدود التحديد، أو إلى الصفحة إذا كان العنصر وحيداً */
export function alignElements(els, mode, page) {
  const box = els.length === 1 ? { x: 0, y: 0, w: page.w, h: page.h } : bbox(els);
  for (const e of els) {
    if (mode === 'left') e.x = box.x; else if (mode === 'right') e.x = box.x + box.w - e.w; else if (mode === 'hcenter') e.x = box.x + (box.w - e.w) / 2;
    else if (mode === 'top') e.y = box.y; else if (mode === 'bottom') e.y = box.y + box.h - e.h; else if (mode === 'vmiddle') e.y = box.y + (box.h - e.h) / 2;
    e.x = round(e.x); e.y = round(e.y);
  }
}
export function centerOnPage(els, axis, page) {
  const b = bbox(els); if (!b) return;
  const dx = axis === 'x' ? (page.w - b.w) / 2 - b.x : 0, dy = axis === 'y' ? (page.h - b.h) / 2 - b.y : 0;
  els.forEach(e => { e.x = round(e.x + dx); e.y = round(e.y + dy); });
}
/** توزيع متساوٍ للمسافات بين 3 عناصر فأكثر */
export function distribute(els, axis) {
  if (els.length < 3) return false;
  const k = axis === 'x' ? 'x' : 'y', s = axis === 'x' ? 'w' : 'h', list = [...els].sort((a, b) => a[k] - b[k]);
  const first = list[0], last = list[list.length - 1], total = (last[k] + last[s]) - first[k], used = list.reduce((t, e) => t + e[s], 0), gap = (total - used) / (list.length - 1);
  let pos = first[k]; for (const e of list) { e[k] = round(pos); pos += e[s] + gap; }
  return true;
}
export function sameSize(els, dim) { if (els.length < 2) return; const ref = els[0]; els.forEach(e => { e[dim] = ref[dim]; }); }
/** ترتيب الطبقات: front|back|up|down — يعيد ترقيم z بأعداد صحيحة متتالية */
export function reorder(all, ids, mode) {
  const sorted = [...all].sort((a, b) => a.z - b.z), sel = new Set(ids);
  if (mode === 'front') sorted.sort((a, b) => (sel.has(a.id) - sel.has(b.id)) || a.z - b.z);
  else if (mode === 'back') sorted.sort((a, b) => (sel.has(b.id) - sel.has(a.id)) || a.z - b.z);
  else if (mode === 'up') { for (let i = sorted.length - 2; i >= 0; i--) if (sel.has(sorted[i].id) && !sel.has(sorted[i + 1].id)) [sorted[i], sorted[i + 1]] = [sorted[i + 1], sorted[i]]; }
  else if (mode === 'down') { for (let i = 1; i < sorted.length; i++) if (sel.has(sorted[i].id) && !sel.has(sorted[i - 1].id)) [sorted[i], sorted[i - 1]] = [sorted[i - 1], sorted[i]]; }
  sorted.forEach((e, i) => { e.z = i + 1; });
}
/** «1,3-4» → [1,3,4] ضمن 1..total؛ نص فارغ = كل الصفحات */
export function parseRange(str, total) {
  const s = String(str || '').trim(); if (!s) return Array.from({ length: total }, (_, i) => i + 1);
  const out = new Set();
  for (const part of s.split(/[,،\s]+/).filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part); if (!m) throw new Error('نطاق صفحات غير صالح: ' + part);
    let a = +m[1], b = m[2] ? +m[2] : a; if (a > b) [a, b] = [b, a];
    for (let i = a; i <= b; i++) if (i >= 1 && i <= total) out.add(i);
  }
  if (!out.size) throw new Error('لا توجد صفحات ضمن هذا النطاق'); return [...out].sort((x, y) => x - y);
}
