// خط الطباعة: طباعة بمقاس الورق الحقيقي 100% (بلا Fit to Page)، تصدير PDF بمقاس الورق، صفحة معايرة بالمليمتر.
import { el } from '../../core/dom.js';
import { inlineStyles } from '../archive/archive.js';
import { pdfFromJpegs } from '../../infrastructure/pdf.js';
import { PX_PER_MM } from './renderDoc.js';

const PT_PER_MM = 72 / 25.4;
const withoutBg = (node, keep) => { if (!keep) node.querySelectorAll('.pp-bg:not(.keep)').forEach(x => x.remove()); return node; };

/** يطبع الصفحات المختارة (أرقام تبدأ من 1) بعدد النسخ المطلوب. الخلفية الإرشادية لا تُطبع إلا إذا فُعّل خيار طباعتها في القالب. */
export function printPages(pages, paper, { copies = 1, range = null, title = '' } = {}) {
  const sel = (range || pages.map((_, i) => i + 1)).map(n => pages[n - 1]).filter(Boolean); if (!sel.length) throw new Error('لا توجد صفحات للطباعة');
  const host = el('div', { id: 'pp-host' }), n = Math.min(99, Math.max(1, Math.round(copies) || 1));
  for (let c = 0; c < n; c++) sel.forEach(p => host.append(withoutBg(p.cloneNode(true), false)));
  const style = el('style', { id: 'pp-page-style', textContent: `@page{size:${paper.w}mm ${paper.h}mm;margin:0}` }), oldTitle = document.title;
  document.head.append(style); document.body.append(host); document.body.classList.add('ppd'); if (title) document.title = title;
  const done = () => { host.remove(); style.remove(); document.body.classList.remove('ppd'); document.title = oldTitle; };
  addEventListener('afterprint', done, { once: true }); setTimeout(() => { try { print(); } catch (e) { done(); throw e; } }, 60);
}
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('تعذّر تحويل الصفحة إلى صورة')); i.src = src; });
/** PDF بمقاس الورق الفعلي. النص يُحوَّل إلى صورة عالية الدقة (3×) للحفاظ على شكل الحروف العربية والشعار. */
export async function exportPdf(pages, paper, { range = null, scale = 3 } = {}) {
  const sel = (range || pages.map((_, i) => i + 1)).map(n => pages[n - 1]).filter(Boolean); if (!sel.length) throw new Error('لا توجد صفحات للتصدير');
  const host = el('div', { style: 'position:fixed;left:-30000px;top:0;background:#fff' }); document.body.append(host); const out = [];
  try {
    for (const p of sel) {
      const node = withoutBg(p.cloneNode(true), false); host.append(node); await new Promise(r => setTimeout(r, 30));
      const W = Math.round(paper.w * PX_PER_MM), H = Math.round(paper.h * PX_PER_MM), clone = node.cloneNode(true); inlineStyles(node, clone);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${new XMLSerializer().serializeToString(clone)}</foreignObject></svg>`;
      const img = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)), c = document.createElement('canvas'); c.width = W * scale; c.height = H * scale;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('تعذّر إنشاء الصورة')), 'image/jpeg', 0.93));
      out.push({ data: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height, pw: +(paper.w * PT_PER_MM).toFixed(2), ph: +(paper.h * PT_PER_MM).toFixed(2) }); node.remove();
    }
  } finally { host.remove(); }
  return pdfFromJpegs(out);
}
/** صفحة معايرة: شبكة 1/5/10 مم وأرقام كل سم، علامات تقاطع على بعد 10 مم من كل حافة، ومربع 50×50 مم لقياس النسبة. */
export function calibrationPage(paper) {
  const W = paper.w, H = paper.h || 200, ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('width', W + 'mm'); s.setAttribute('height', H + 'mm'); s.setAttribute('style', 'display:block');
  const add = (tag, a, text) => { const n = document.createElementNS(ns, tag); for (const k in a) n.setAttribute(k, a[k]); if (text) n.textContent = text; s.append(n); };
  for (let x = 0; x <= W; x++) add('line', { x1: x, y1: 0, x2: x, y2: H, stroke: x % 10 === 0 ? '#555' : x % 5 === 0 ? '#999' : '#ddd', 'stroke-width': x % 10 === 0 ? 0.2 : 0.08 });
  for (let y = 0; y <= H; y++) add('line', { x1: 0, y1: y, x2: W, y2: y, stroke: y % 10 === 0 ? '#555' : y % 5 === 0 ? '#999' : '#ddd', 'stroke-width': y % 10 === 0 ? 0.2 : 0.08 });
  for (let x = 10; x < W; x += 10) add('text', { x: x + 0.6, y: 5, 'font-size': 2.6, fill: '#000', 'font-family': 'Tahoma' }, String(x / 10));
  for (let y = 10; y < H; y += 10) add('text', { x: 1, y: y - 0.6, 'font-size': 2.6, fill: '#000', 'font-family': 'Tahoma' }, String(y / 10));
  for (const [cx, cy] of [[10, 10], [W - 10, 10], [10, H - 10], [W - 10, H - 10]]) { add('line', { x1: cx - 6, y1: cy, x2: cx + 6, y2: cy, stroke: '#000', 'stroke-width': 0.35 }); add('line', { x1: cx, y1: cy - 6, x2: cx, y2: cy + 6, stroke: '#000', 'stroke-width': 0.35 }); add('circle', { cx, cy, r: 2.5, fill: 'none', stroke: '#000', 'stroke-width': 0.35 }); }
  const bx = (W - 50) / 2, by = Math.max(20, (H - 50) / 2); add('rect', { x: bx, y: by, width: 50, height: 50, fill: 'none', stroke: '#b00020', 'stroke-width': 0.5 });
  add('text', { x: W / 2, y: by + 26, 'font-size': 4, fill: '#b00020', 'text-anchor': 'middle', 'font-family': 'Tahoma' }, 'مربع 50 × 50 مم');
  add('text', { x: W / 2, y: 18, 'font-size': 4.2, fill: '#000', 'text-anchor': 'middle', 'font-family': 'Tahoma', 'font-weight': 'bold' }, `صفحة المعايرة — ${W} × ${paper.h || 'تلقائي'} مم — الأرقام بالسنتيمتر`);
  const page = el('div', { className: 'pp-page', style: `position:relative;width:${W}mm;height:${H}mm;background:#fff;overflow:hidden;` }, s); page.style.setProperty('--ph', H + 'mm'); return page;
}
/** بيانات تجريبية بنفس شكل بيانات الفاتورة الفعلية */
export function sampleDoc() {
  const today = new Date().toISOString().slice(0, 10), items = [
    { category: 'نوم', qty: 1, unitPricePiastres: 15000000, lines: [['الاستايل: مودرن', ''], ['دولاب (ضلفة)', '60 × 200 سم'], ['سرير (ميكانيزم)', '—'], ['تسريحة', '—'], ['كومودينو × 1', '—'], ['بانكيت', '—']].map(([text, size]) => ({ text, size })) },
    { category: 'أطفال', qty: 1, unitPricePiastres: 0, lines: [['الاستايل: مودرن', ''], ['دولاب (ضلفة)', '—'], ['سرير (سحارة)', '—'], ['تسريحة', '—']].map(([text, size]) => ({ text, size })) },
  ];
  return { customer: { name: 'حاتم أشرف', phone: '01111111111', address: 'الأقصر' }, invoice: { id: 'sample', invoiceDate: today, netContractPiastres: 15000000 }, items, payments: [{ status: 'active', amountPiastres: 5000000, paidAt: today, method: 'نقدي', notes: 'عربون', receiptNo: '1' }] };
}
/** صفحة بمقاسها الحقيقي داخل إطار مُكبَّر/مُصغَّر للعرض فقط (الطباعة تستخدم الصفحة الأصلية بدون تحجيم) */
export function scaledSheet(page, zoom, paper) {
  const w = paper.w * PX_PER_MM * zoom, h = paper.h * PX_PER_MM * zoom;
  page.style.transformOrigin = '0 0'; page.style.transform = `scale(${zoom})`;
  return el('div', { className: 'pv-sheet', style: `width:${w}px;height:${h}px;position:relative;overflow:hidden` }, page);
}
export const fileToDataUrl = (file, maxDim = 1600, type = 'image/jpeg') => new Promise((res, rej) => {
  const r = new FileReader(); r.onerror = () => rej(new Error('تعذّرت قراءة الملف'));
  r.onload = () => { const i = new Image(); i.onerror = () => rej(new Error('الملف ليس صورة صالحة')); i.onload = () => { const k = Math.min(1, maxDim / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); const g = c.getContext('2d'); if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(i, 0, 0, c.width, c.height); res(c.toDataURL(type, 0.86)); }; i.src = r.result; };
  r.readAsDataURL(file);
});
