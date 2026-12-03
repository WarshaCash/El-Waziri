// محرك عرض المستندات: قالب (مواضع بالمليمتر) + بيانات فعلية → صفحات DOM جاهزة للمعاينة والطباعة وPDF.
// لا يحسب أي مبلغ: كل الأرقام من fields.js/accounting.js. الترقيم يحافظ على وحدة الصنف الواحدة كاملة في صفحة واحدة.
import { el } from '../../core/dom.js';
import { PX_PER_MM, col, cell, scopeOk } from './renderKit.js';
import { paginateItems, itemsContent, measureHost } from './itemsTable.js';
import { growSlots, tableHeightFor, fillFits, layoutFilledPage } from './fillLayout.js';
import { LOGO_DATA } from '../../infrastructure/assets/logoData.js';
import { qrMatrix, qrPath } from '../../core/qr.js';
import { resolveField, fillTokens, TERM_SECTIONS } from './fields.js';
import { formatEGP, formatDate } from '../../core/formatters.js';
import { amountInWords } from '../../core/words.js';

export { PX_PER_MM };
const VA = { top: 'flex-start', middle: 'center', bottom: 'flex-end' };
const svgNS = 'http://www.w3.org/2000/svg';
const hexA = (h, a) => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || ''); return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : `rgba(214,170,60,${a})`; };
/** زخرفة هندسية خفيفة (شبكة معينات ذهبية) للخلفيات الكحلية */
const pattern = th => `background-image:radial-gradient(circle at 10% 50%,${hexA(th.gold, .28)},transparent 34%),repeating-linear-gradient(45deg,${hexA(th.gold, .13)} 0 1px,transparent 1px 4mm),repeating-linear-gradient(-45deg,${hexA(th.gold, .13)} 0 1px,transparent 1px 4mm);`;

/* ---------- أنماط ---------- */
function boxCss(e, env, geo) {
  const s = e.style, th = env.th, line = e.type === 'line' || e.type === 'rect';
  let css = `position:absolute;left:${geo.x}mm;top:${geo.y}mm;width:${e.w}mm;height:${geo.h}mm;z-index:${e.z};box-sizing:border-box;overflow:hidden;display:flex;flex-direction:column;justify-content:${VA[s.va] || 'flex-start'};`;
  css += `font-family:${s.ff},Tahoma,Arial,sans-serif;font-size:${s.fs * env.scale}pt;font-weight:${s.bold ? 700 : 400};color:${col(th, s.color)};text-align:${s.align};direction:${s.dir};line-height:${s.lh};opacity:${s.opacity};`;
  if (s.bg) css += `background-color:${col(th, s.bg)};`;
  if (s.pat) css += pattern(th);
  if (s.pad && !line) css += `padding:${s.pad}mm;`;
  if (s.bw > 0) css += `border:${s.bw}mm solid ${col(th, s.bc)};`;
  if (s.br > 0) css += `border-radius:${s.br}mm;`;
  return css;
}

/* ---------- محتوى كل نوع عنصر ---------- */
const kv = (label, value, th, strong) => el('div', { style: 'display:flex;justify-content:space-between;align-items:center;width:100%;' }, el('span', { textContent: label }), el('span', { textContent: value, style: `font-weight:${strong ? 700 : 400}` }));
function totalsNode(e, ctx, env) {
  const th = env.th, p = e.props, t = ctx.totals, rows = [];
  if (p.rows.net) rows.push(['الإجمالي', formatEGP(t.net), 'hi']); if (p.rows.paid) rows.push(['المدفوعات', formatEGP(t.paid), 'ok']);
  if (p.rows.remaining) rows.push(['المتبقي', formatEGP(t.remaining), 'hi']); if (p.rows.credit && t.credit > 0) rows.push(['رصيد دائن (زيادة مدفوعة)', formatEGP(t.credit), 'ok']);
  if (!rows.length && !p.words) return null;
  const box = el('div', { style: 'display:flex;flex-direction:column;width:100%;height:100%;' });
  for (const [l, v, k] of rows) box.append(el('div', { style: `flex:1;display:flex;align-items:center;padding:0 2.5mm;${k === 'hi' ? `background-color:${col(th, '@navy')};color:${col(th, '@gold')};font-weight:700;` : `border-bottom:0.2mm solid ${col(th, '@goldLight')};${k === 'ok' ? 'color:#166534;' : ''}`}` }, kv(l, v, th, k === 'hi')));
  if (p.words) box.append(el('div', { style: `flex:1.4;display:flex;align-items:center;padding:0.5mm 2.5mm;font-size:0.85em;color:${col(th, '@muted')};`, textContent: amountInWords(t.net) }));
  return box;
}
function paymentsNode(e, ctx, env) {
  if (!ctx.payments.length && !env.design) return null;
  const th = env.th, cols = e.props.cols.filter(c => c.v), sum = cols.reduce((t, c) => t + c.w, 0) || 1, fs = e.style.fs * env.scale;
  const box = el('div', { style: 'width:100%;' }); if (e.props.title) box.append(el('div', { textContent: e.props.title, style: `font-weight:700;color:${col(th, '@navy')};margin-bottom:1mm;` }));
  const t = el('table', { style: `width:100%;border-collapse:collapse;table-layout:fixed;direction:rtl;font-size:${fs}pt;` });
  t.append(el('colgroup', {}, ...cols.map(c => el('col', { style: `width:${c.w / sum * 100}%` }))), el('thead', {}, el('tr', {}, ...cols.map(c => el('th', { textContent: c.l, style: `background-color:${col(th, '@navy')};color:${col(th, '@gold')};padding:1.2mm;text-align:center;font-weight:700;` })))));
  const val = (p, k) => k === 'date' ? formatDate(p.paidAt) : k === 'amount' ? formatEGP(p.amountPiastres) : k === 'method' ? (p.method || '') : k === 'receipt' ? (p.receiptNo || '—') : (p.notes || '—');
  t.append(el('tbody', {}, ...ctx.payments.map(p => el('tr', {}, ...cols.map(c => cell(`padding:1mm 1.5mm;text-align:center;border-bottom:0.15mm solid ${col(th, '@goldLight')};`, val(p, c.k)))))));
  box.append(t); return box;
}
function termsNode(e, ctx, env) {
  const th = env.th, p = e.props, secs = p.sections.map(k => [k, (TERM_SECTIONS.find(s => s[0] === k) || [0, k])[1], k === 'clause' ? ctx.clause : (ctx.biz.terms || {})[k]]).filter(s => String(s[2] || '').trim());
  if (!secs.length) return env.design ? el('div', { textContent: 'لا توجد شروط مكتوبة — أضفها من «بيانات المعرض والشروط»', style: 'opacity:.55' }) : null;
  const box = el('div', { style: 'width:100%;' }); if (p.title) box.append(el('div', { textContent: p.title, style: `font-weight:700;color:${col(th, '@navy')};margin-bottom:0.8mm;` }));
  for (const [k, l, txt] of secs) box.append(el('div', { style: 'margin-bottom:0.6mm;white-space:pre-wrap;' }, ...(k === 'clause' ? [] : [el('b', { textContent: l + ': ' })]), String(txt)));
  return box;
}
function qrNode(e, ctx, env) {
  const text = fillTokens(e.props.text, ctx); if (!text.trim()) return null;
  let m; try { m = qrMatrix(text); } catch (err) { return env.design ? el('div', { textContent: err.message, style: 'color:#b91c1c;font-size:7pt' }) : null; }
  const n = m.length, side = Math.min(e.w, e.h), svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `-2 -2 ${n + 4} ${n + 4}`); svg.setAttribute('width', side + 'mm'); svg.setAttribute('height', side + 'mm'); svg.setAttribute('style', `display:block;margin:auto;width:${side}mm;height:${side}mm;shape-rendering:crispEdges;`);
  const bgR = document.createElementNS(svgNS, 'rect'); bgR.setAttribute('x', -2); bgR.setAttribute('y', -2); bgR.setAttribute('width', n + 4); bgR.setAttribute('height', n + 4); bgR.setAttribute('fill', '#fff');
  const path = document.createElementNS(svgNS, 'path'); path.setAttribute('d', qrPath(m)); path.setAttribute('fill', col(env.th, e.style.color) || '#000'); svg.append(bgR, path); return svg;
}
function contentFor(e, ctx, env, page) {
  const p = e.props, th = env.th;
  switch (e.type) {
    case 'text': { const t = fillTokens(p.text, ctx); return !t.trim() && !env.design ? null : el('div', { textContent: t, style: 'white-space:pre-wrap;width:100%;' }); }
    case 'field': {
      const v = resolveField(ctx, p.field); if (!v && !env.design) return null;
      return el('div', { style: 'width:100%;white-space:pre-wrap;' }, ...(p.label ? [el('span', { textContent: p.label, style: `color:${col(th, '@muted')};font-weight:400;` })] : []), el('span', { textContent: v || '—', style: `font-weight:${p.label || e.style.bold ? 700 : 400};${p.label ? `color:${col(th, '@navy')};` : ''}unicode-bidi:isolate;` }));
    }
    case 'logo': { if (!LOGO_DATA) return null; const side = Math.min(e.w, e.h); return el('img', { src: LOGO_DATA, alt: 'شعار المعرض', style: `display:block;margin:auto;width:${side}mm;height:${side}mm;object-fit:${p.circle ? 'cover' : 'contain'};${p.circle ? 'clip-path:circle(44.5% at 49.5% 50.5%);' : ''}` }); }
    case 'image': return p.src ? el('img', { src: p.src, style: 'display:block;width:100%;height:100%;object-fit:contain;' }) : (env.design ? el('div', { textContent: 'صورة (ارفعها من الخصائص)', style: 'opacity:.5;margin:auto;font-size:8pt' }) : null);
    case 'items': return null; // يُبنى خارجاً لأنه يعتمد على القطعة (chunk)
    case 'payments': return paymentsNode(e, ctx, env);
    case 'totals': return totalsNode(e, ctx, env);
    case 'terms': return termsNode(e, ctx, env);
    case 'qr': return qrNode(e, ctx, env);
    case 'signature': return p.kind === 'stamp'
      ? el('div', { style: `flex:1;border:0.4mm dashed ${col(th, '@muted')};border-radius:1.5mm;display:flex;align-items:center;justify-content:center;color:${col(th, '@muted')};`, textContent: p.label })
      : el('div', { style: 'margin-top:auto;width:100%;' }, el('div', { style: `border-top:0.3mm solid ${col(th, '@text')};padding-top:1mm;text-align:center;`, textContent: p.label }));
    case 'pagenum': return el('div', { textContent: String(p.text).replace('{page}', page.no).replace('{pages}', page.count), style: 'width:100%;' });
    default: return null; // line / rect: بلا محتوى
  }
}
/** وضع «ملء المساحة»: يعيد خطة الارتفاعات، أو null إن لم يكن مفعّلاً أو لم يبقَ للجدول حد أدنى مقبول. */
function planFill(tableEl, els, ctx, env) {
  if (!tableEl || env.roll || !tableEl.props.fill) return null;
  const slots = growSlots(els, tableEl, e => measuredHeight(e, ctx, env));
  if (!fillFits(tableEl, slots)) return null;
  return { slots, areaFor: (pi, last) => tableHeightFor(tableEl, slots, pi, last) };
}
/** عنصر واحد بمكانه النهائي (y,h بالمليمتر) */
function elementNode(e, ctx, env, geo, page, chunk) {
  let content;
  if (e.type === 'items') content = itemsContent(e, ctx, env, geo, chunk);
  else { content = contentFor(e, ctx, env, page); if (!content && e.type !== 'line' && e.type !== 'rect') return null; }
  const w = el('div', { className: 'pp-el', style: boxCss(e, env, geo) }); w.dataset.id = e.id; if (content) w.append(content);
  if (e.props.fit && (e.type === 'terms' || e.type === 'text')) w.dataset.fit = '1';
  return w;
}
/** أعلى ارتفاع فعلي لعنصر ينمو (سجل الدفعات) */
function measuredHeight(e, ctx, env) {
  const host = measureHost(e, env); const c = contentFor(e, ctx, env, { no: 1, count: 1 }); if (!c) { host.remove(); return 0; }
  host.append(c); const h = host.getBoundingClientRect().height / PX_PER_MM; host.remove(); return h;
}

/* ---------- تخطيط الصفحات ---------- */
function layoutPage(list, ctx, env, chunk, last, tableEl) {
  const ordered = [...list].sort((a, b) => a.y - b.y || a.z - b.z), out = []; let shift = 0;
  for (const e of ordered) {
    if (e.type === 'items') { const ah = last && e.props.shrink ? chunk.usedH : e.h; out.push({ e, y: e.y + shift, h: ah }); shift += ah - e.h; continue; }
    if (e.grow) { const h = e.type === 'payments' ? measuredHeight(e, ctx, env) : e.h; if (!h) { shift -= e.h; continue; } out.push({ e, y: e.y + shift, h: Math.max(h, 1) }); shift += h - e.h; continue; }
    out.push({ e, y: e.flow ? e.y + shift : e.y, h: e.h });
  }
  return out;
}
/**
 * يبني صفحات المستند. opts: { fontScale(%), calib:{dx,dy,sx,sy}, bgData, showBg }
 * يعيد { pages:[HTMLElement], paper:{w,h,roll}, count, bgData }
 */
export function renderDocument(tpl, ctx, opts = {}) {
  const th = tpl.theme, roll = !!tpl.paper.roll, env = { th, roll, showEmpty: tpl.opts.showEmpty, scale: (opts.fontScale || 100) / 100, sizeUnit: tpl.opts.sizeUnit, design: false };
  const els = tpl.elements.filter(e => e.visible), tableEl = els.find(e => e.type === 'items');
  const plan = planFill(tableEl, els, ctx, env);
  env.fill = !!plan;
  const chunks = tableEl ? paginateItems(tableEl, ctx, env, plan ? plan.areaFor : undefined) : [{ units: [], usedH: 0 }];
  let pages = chunks.map((chunk, pi) => ({ chunk, place: [] }));
  pages.forEach((pg, pi) => {
    const last = pi === pages.length - 1, list = els.filter(e => scopeOk(e, pi, last));
    pg.place = env.fill ? layoutFilledPage(list, plan.slots, pi, last) : layoutPage(list, ctx, env, pg.chunk, last, tableEl);
  });
  // فيض الصفحة الأخيرة: العناصر المرنة التي لا تتسع تنتقل مع التذييل لصفحة جديدة بدل أن تتداخل
  if (!roll && !env.fill) {
    const lp = pages[pages.length - 1], fixedBelow = lp.place.filter(p => !p.e.flow && !p.e.grow && p.e.type !== 'items' && p.e.page === 'last').map(p => p.y);
    const limit = fixedBelow.length ? Math.min(...fixedBelow) - 0.5 : tpl.paper.h - 4, flowP = lp.place.filter(p => (p.e.flow || p.e.grow) && p.e.type !== 'items');
    const over = flowP.filter(p => p.y + p.h > limit).sort((a, b) => a.y - b.y);
    if (over.length) {
      const cut = over[0].y, moved = new Set([...flowP.filter(p => p.y >= cut - 0.001), ...lp.place.filter(p => p.e.page === 'last' && !p.e.flow && !p.e.grow && p.e.type !== 'items')]);
      const shiftN = 15 - cut, np = { chunk: { units: [], usedH: 0 }, place: [] };
      lp.place = lp.place.filter(p => !moved.has(p)); np.place = [...els.filter(e => e.page === 'all' && !e.flow && !e.grow && e.type !== 'items' && e.y < 45).map(e => ({ e, y: e.y, h: e.h })), ...[...moved].map(p => (p.e.flow || p.e.grow) ? { ...p, y: p.y + shiftN } : p)];
      pages.push(np);
    }
  }
  const count = pages.length; let H = tpl.paper.h;
  if (roll) { const mb = Math.max(...pages[0].place.map(p => p.y + p.h), 20); H = Math.ceil(mb + 4); }
  const c = { dx: (opts.calib?.dx || 0) + (tpl.calib?.dx || 0), dy: (opts.calib?.dy || 0) + (tpl.calib?.dy || 0), sx: (opts.calib?.sx || 100) / 100, sy: (opts.calib?.sy || 100) / 100 };
  const probe = el('div', { style: 'position:fixed;left:-30000px;top:0;visibility:hidden;' }); document.body.append(probe);
  const out = pages.map((pg, pi) => {
    const page = el('div', { className: 'pp-page', style: `position:relative;width:${tpl.paper.w}mm;height:${H}mm;background:#fff;overflow:hidden;` }); page.style.setProperty('--ph', H + 'mm'); page.dataset.page = pi + 1;
    if (opts.showBg && opts.bgData) page.append(el('div', { className: 'pp-bg' + (tpl.bg.printIt ? ' keep' : ''), style: `position:absolute;left:${tpl.bg.x}mm;top:${tpl.bg.y}mm;width:${tpl.bg.w}mm;height:${tpl.bg.h}mm;opacity:${tpl.bg.opacity};background-image:url(${opts.bgData});background-size:100% 100%;background-repeat:no-repeat;z-index:0;` }));
    const inner = el('div', { className: 'pp-inner', style: `position:absolute;left:0;top:0;width:100%;height:100%;transform-origin:0 0;transform:translate(${c.dx}mm,${c.dy}mm) scale(${c.sx},${c.sy});z-index:1;` });
    for (const p of pg.place.sort((a, b) => a.e.z - b.e.z)) { const n = elementNode(p.e, ctx, env, { x: p.e.x, y: p.y, h: p.h }, { no: pi + 1, count }, p.e.type === 'items' ? pg.chunk : null); if (n) inner.append(n); }
    page.append(inner); probe.append(page); return page;
  });
  // ملاءمة الخط: الشروط والنصوص الطويلة تصغّر خطها حتى تتسع بدل أن تُقص
  probe.querySelectorAll('[data-fit="1"]').forEach(w => { let fs = parseFloat(w.style.fontSize); while (w.scrollHeight > w.clientHeight + 1 && fs > 5.5) { fs -= 0.25; w.style.fontSize = fs + 'pt'; } });
  out.forEach(p => p.remove()); probe.remove();
  return { pages: out, paper: { w: tpl.paper.w, h: H, roll }, count };
}
/** عنصر واحد بمكانه التصميمي (للوحة المصمم): بيانات عيّنة، الجدول مقصوص على ارتفاعه */
export function renderDesignElement(e, tpl, ctx, scale = 1) {
  const env = { th: tpl.theme, roll: false, showEmpty: true, scale, sizeUnit: tpl.opts.sizeUnit, design: true };
  return elementNode(e, ctx, env, { x: e.x, y: e.y, h: e.h }, { no: 1, count: 1 }, null) || el('div', { className: 'pp-el', style: boxCss(e, env, { x: e.x, y: e.y, h: e.h }) });
}
