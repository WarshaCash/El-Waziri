import { el } from '../../core/dom.js';
import { formatDate } from '../../core/formatters.js';
import { ICONS } from '../../infrastructure/assets/iconsData.js';
import { ICON_LABELS } from './sheetDesign.js';

/** الأجزاء الثابتة في الفاتورة: الترويسة + مستطيل (الاسم/التاريخ/الهاتف)، والتذييل. تصميمها من sheetDesign. */
const cf = (label, value) => el('span', { className: 'cf' }, el('small', { textContent: label }), el('b', { textContent: value }));

/** بيانات العميل والتاريخ: تظهر على الشاشة وفي PDF، ويُطبع المستطيل بعناوينه وقيمه فارغة (انظر CSS). blank = قالب فارغ. */
const custStrip = (d, blank = false) => el('div', { className: 'sh-cust scr-only' },
  cf('اسم صاحب الفاتورة:', blank ? '' : d.customer?.name || ''),
  cf('التاريخ:', blank ? '' : formatDate(d.invoice.invoiceDate)),
  cf('الهاتف:', blank ? '' : d.customer?.phone || '-'));

export function buildHead(g, d, blank, heightMm) {
  const logo = el('img', { src: g.logo || 'assets/logo.webp', alt: '', className: 'logo' });
  logo.onerror = () => logo.replaceWith(el('div', { className: 'logo ph', textContent: 'الشعار' }));
  const text = el('div', { className: 'sh-txt' },
    el('h2', { textContent: g.name }),
    el('div', { className: 'sh-sub' }, el('i'), el('span', { textContent: g.sub }), el('i')),
    el('div', { className: 'sh-tag', textContent: g.tag }));
  return el('div', { className: 'sh-top', style: `height:${heightMm}mm` },
    el('div', { className: 'sh-head', style: `background-color:${g.navy}` }, text, logo),
    el('div', { className: 'sh-gold' }), custStrip(d, blank));
}

export function buildFoot(g, clause, heightMm) {
  const icons = ICON_LABELS.filter(([key]) => g.icons[key])
    .map(([key, title]) => el('img', { src: ICONS[key] || `assets/icons/${key}.svg`, alt: title, title, className: 'ico' }));
  const contact = el('span', { className: 'contact' },
    ...(icons.length ? [el('span', { className: 'ico-row' }, ...icons)] : []),
    ...(g.phone ? [el('span', { className: 'num', textContent: g.phone })] : []));
  const block = (label, extra = '') => el('span', { className: 'sh-blk' },
    el('span', { textContent: label }), el('span', { className: 'stamp ' + extra }));
  return el('div', { className: 'sh-foot', style: `height:${heightMm}mm` },
    el('p', { className: 'clause', textContent: clause }),
    el('div', { className: 'sh-row' }, block(g.signLabel, 'sigbox'), contact, block(g.admin ? `الإدارة : ${g.admin}` : '')));
}

/** علامة مائية في منتصف منطقة الجدول (هوامش area بالمليمتر من حواف الورقة)؛ تتكرر في كل صفحة عند الطباعة. */
export function buildWatermark(wm, area) {
  const img = el('img', { src: 'assets/watermark.webp', alt: '', style: `opacity:${wm.opacity / 100};max-width:${wm.size}%` });
  const box = `top:${area.top}mm;bottom:${area.bottom}mm;left:${area.left}mm;right:${area.right}mm`;
  return el('div', { className: 'wm', style: box }, img);
}

/** يصغّر خط العنصر خطوة خطوة حتى يتسع في العرض المتاح (أدنى حجم 10px). */
function shrinkToFit(node, available, min = 10) {
  if (!available) return;
  let size = parseFloat(getComputedStyle(node).fontSize);
  for (let i = 0; i < 60 && node.scrollWidth > available && size > min; i++) { size -= 0.5; node.style.fontSize = size + 'px'; }
}

/** يجعل نصوص الترويسة (الاسم والشعار الفرعي) وشريط بيانات العميل في سطر واحد مهما كان طول النص أو نوع الخط على الجهاز.
 *  يُستدعى بعد إدراج الورقة في الصفحة (القياس يحتاج تخطيطاً فعلياً)، وبهامش أمان 8% لاختلاف الخطوط عند التحويل إلى صورة/PDF. */
export function fitSheetText(root) {
  root.querySelectorAll('.sh-head .sh-txt').forEach(box => {
    const width = box.clientWidth * 0.92;
    box.querySelectorAll('h2,.sh-tag').forEach(n => { n.style.whiteSpace = 'nowrap'; shrinkToFit(n, width); });
    box.querySelectorAll('.sh-sub span').forEach(n => { n.style.whiteSpace = 'nowrap'; shrinkToFit(n, width * 0.7); });
  });
  root.querySelectorAll('.sh-cust').forEach(strip => {
    const cells = [...strip.querySelectorAll('.cf')], cs = getComputedStyle(strip), gap = parseFloat(cs.columnGap) || 0;
    const room = () => (strip.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)) * 0.88; // هامش أمان 12% لاختلاف الخط عند التحويل إلى صورة
    const need = () => cells.reduce((sum, c) => sum + c.offsetWidth, 0) + gap * Math.max(0, cells.length - 1);
    const over = () => strip.scrollWidth > strip.clientWidth + 1 || need() > room();
    let size = parseFloat(getComputedStyle(cells[0] || strip).fontSize);
    for (let i = 0; i < 20 && over() && size > 11; i++) { size -= 0.5; cells.forEach(c => { c.style.fontSize = size + 'px'; }); }
    if ((strip.scrollWidth > strip.clientWidth + 1 || need() > room() * 1.1) && cells[0]) cells[0].style.flex = '1 1 0'; // اسم طويل جداً: يُقصّ بنقاط بدل أن يخرج من الشريط
  });
}
