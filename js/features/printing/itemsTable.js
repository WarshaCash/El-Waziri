// جدول أصناف الطباعة: بناؤه وقياسه وتوزيعه على الصفحات.
// وضع «ملء المساحة» (props.fill): الجدول يشغل مساحته دائماً؛ يتمدد بزيادة ارتفاع الصفوف إن قلّت الأصناف،
// ويتقلص بتصغير الخط والحشوات إن كثرت، فإن لم يكفِ أصغر خط مقروء تُوزَّع الأصناف على صفحات.
import { el } from '../../core/dom.js';
import { formatEGP } from '../../core/formatters.js';
import { fitScales, pickFit, growRows, packWithLast } from '../../domain/tableFit.js';
import { lineTotal } from './fields.js';
import { PX_PER_MM, col, cell } from './renderKit.js';

const sum = a => a.reduce((t, x) => t + x, 0);
const toMeters = s => String(s).replace(
  /(\d+(?:\.\d+)?)\s*×\s*(\d+(?:\.\d+)?)\s*سم/g,
  (m, a, b) => `${+(a / 100).toFixed(2)} × ${+(b / 100).toFixed(2)} م`,
);
const boxPad = e => (e.style.pad || 0) * 2 + (e.style.bw || 0) * 2;

/* ---------- البناء ---------- */
function itemCols(e, ctx) {
  let cols = e.props.cols.filter(c => c.v);
  if (e.props.autoHidePrice && !ctx.items.some(i => i.unitPricePiastres > 0)) {
    cols = cols.filter(c => c.k !== 'price' && c.k !== 'total');
  }
  const total = cols.reduce((t, c) => t + c.w, 0) || 1;
  return cols.map(c => ({ ...c, pct: c.w / total * 100 }));
}

function makeUnits(e, ctx, env) {
  return ctx.items.map((i, idx) => {
    const hasLines = i.lines && i.lines.length;
    const fallback = [{ text: i.description || '', size: i.sizeText || '—' }];
    const base = hasLines ? i.lines.map(l => ({ text: l.text, size: l.size || '' })) : fallback;
    if (i.notes) base.push({ text: `ملاحظات: ${i.notes}`, size: '' });
    const lines = base.map(l => ({ text: l.text, size: env.sizeUnit === 'm' ? toMeters(l.size) : l.size }));
    return { item: i, idx, lines };
  });
}

function headerCell(c, st) {
  const css = `background-color:${col(st.th, '@navy')};color:${st.gold};font-weight:700;`
    + `padding:${1.4 * st.s}mm ${1.2 * st.s}mm;text-align:center;font-size:${st.fs * 0.95}pt;`;
  return el('th', { textContent: c.l, style: css });
}

function firstRowText(c, u) {
  const i = u.item, priced = i.unitPricePiastres > 0;
  switch (c.k) {
    case 'no': return String(u.idx + 1);
    case 'cat': return i.category || '';
    case 'qty': return String(i.qty);
    case 'price': return priced ? formatEGP(i.unitPricePiastres) : '—';
    default: return priced ? formatEGP(lineTotal(i)) : '—';
  }
}

function lineRow(u, k, cols, st, zebra, extraPad) {
  const top = k === 0 ? `border-top:0.35mm solid ${st.gold};` : `border-top:0.15mm dotted ${st.bd};`;
  const pad = `padding:${1.1 * st.s + extraPad}mm ${1.5 * st.s}mm;word-break:break-word;overflow-wrap:anywhere;`;
  const base = `${top}${zebra}${st.grid}${pad}`, mid = `${base}vertical-align:middle;text-align:center;`;
  const cat = `${base}vertical-align:middle;text-align:right;font-weight:700;color:${col(st.th, '@navy')};font-size:${st.fs * 1.08}pt;`;
  const tr = el('tr', {}), ln = u.lines[k];
  for (const c of cols) {
    if (c.k === 'spec') tr.append(cell(`${base}text-align:right;white-space:pre-wrap;`, ln.text));
    else if (c.k === 'size') tr.append(cell(`${base}text-align:center;direction:ltr;unicode-bidi:plaintext;`, ln.size));
    else if (k === 0) tr.append(cell(c.k === 'cat' ? cat : mid, firstRowText(c, u), { rowSpan: u.lines.length }));
  }
  return tr;
}

/** صف تعبئة فارغ يكمل أعمدة الجدول حتى أسفل مساحته. */
function fillerBody(cols, leftover, st) {
  const css = `border-top:0.35mm solid ${st.gold};${st.grid}padding:0;height:${Math.max(0, leftover - 0.2)}mm;`;
  return el('tbody', {}, el('tr', {}, ...cols.map(() => cell(css, ''))));
}

/** view: { scale, grow:[مم لكل صنف], leftover, grid } — بلا view يُبنى الجدول بحجمه الطبيعي. */
function itemsTable(e, ctx, env, units, view = {}) {
  const th = env.th, cols = itemCols(e, ctx), s = view.scale || 1, fs = e.style.fs * env.scale * s;
  const bd = col(th, '@goldLight'), gold = col(th, '@gold');
  const grid = view.grid ? `border-left:0.15mm solid ${bd};border-right:0.15mm solid ${bd};` : '';
  const st = { th, fs, s, bd, gold, grid };
  const frame = view.grid ? `border-bottom:0.35mm solid ${gold};` : '';
  const table = el('table', { style: `width:100%;border-collapse:collapse;table-layout:fixed;direction:rtl;font-size:${fs}pt;${frame}` });
  table.append(el('colgroup', {}, ...cols.map(c => el('col', { style: `width:${c.pct}%` }))));
  table.append(el('thead', {}, el('tr', {}, ...cols.map(c => headerCell(c, st)))));
  units.forEach((u, ui) => {
    const zebra = e.props.zebra && ui % 2 === 1 ? `background-color:${col(th, '@bgLight')};` : '';
    const extraPad = ((view.grow && view.grow[ui]) || 0) / u.lines.length / 2;
    table.append(el('tbody', {}, ...u.lines.map((_, k) => lineRow(u, k, cols, st, zebra, extraPad))));
  });
  if (view.grid) table.append(fillerBody(cols, view.leftover || 0, st));
  return table;
}

/* ---------- القياس والترقيم ---------- */
export function measureHost(e, env) {
  const s = e.style;
  const css = `position:fixed;left:-20000px;top:0;visibility:hidden;width:${e.w}mm;box-sizing:border-box;`
    + `font-family:${s.ff},Tahoma,Arial,sans-serif;font-size:${s.fs * env.scale}pt;line-height:${s.lh};direction:${s.dir};`
    + `padding:${s.pad || 0}mm;border:${s.bw || 0}mm solid transparent;`;
  const wrap = el('div', { style: css });
  document.body.append(wrap);
  return wrap;
}

function measureAt(e, ctx, env, units, host, scale) {
  host.replaceChildren(itemsTable(e, ctx, env, units, { scale }));
  const table = host.firstChild, mm = n => n.getBoundingClientRect().height / PX_PER_MM;
  return { scale, headH: mm(table.tHead), unitH: [...table.tBodies].map(mm) };
}

function splitUnit(u, h, availRows) {
  const n = u.lines.length, per = Math.max(1, Math.floor(availRows / (h / n))), out = [];
  for (let k = 0; k < n; k += per) {
    const lines = u.lines.slice(k, k + per);
    out.push({ unit: { ...u, lines }, h: h * lines.length / n });
  }
  return out;
}

/** الصنف الذي يزيد عن صفحة كاملة فقط هو الذي يُقسَّم على أسطره. */
function splitOversize(units, unitH, avail) {
  return units.flatMap((u, i) => (unitH[i] > avail && u.lines.length > 1 ? splitUnit(u, unitH[i], avail) : [{ unit: u, h: unitH[i] }]));
}

function chunkItems(units, m, pad, areaFor) {
  const entries = splitOversize(units, m.unitH, Math.max(10, areaFor(0, false) - pad - m.headH));
  const roomFor = last => i => areaFor(i, last) - pad - m.headH;
  const pages = packWithLast(entries.map(x => x.h), roomFor(false), roomFor(true));
  const make = ix => {
    const unitH = ix.map(i => entries[i].h);
    return { units: ix.map(i => entries[i].unit), unitH, scale: m.scale, headH: m.headH, usedH: m.headH + sum(unitH) + pad };
  };
  return pages.length ? pages.map(make) : [{ units: [], unitH: [], scale: m.scale, headH: m.headH, usedH: m.headH + pad }];
}

/** يختار معامل التصغير الذي يتسع عنده كل الأصناف في صفحة واحدة (وضع الملء) أو يبقى على الحجم الطبيعي. */
function measureForFit(e, ctx, env, units, host, pad, areaFor) {
  if (!env.fill) return measureAt(e, ctx, env, units, host, 1);
  const scales = fitScales(e.style.fs * env.scale), room = areaFor(0, true);
  const fits = m => m.headH + sum(m.unitH) + pad <= room + 0.01;
  return pickFit(scales, s => measureAt(e, ctx, env, units, host, s), fits).m;
}

/**
 * يقسم الأصناف على صفحات. areaFor(i, last) = ارتفاع مساحة الجدول المتاحة في الصفحة i (يتغير مع سجل الدفعات).
 * كل قطعة: { units, unitH, scale, headH, usedH }.
 */
export function paginateItems(e, ctx, env, areaFor = () => e.h) {
  const units = makeUnits(e, ctx, env), host = measureHost(e, env), pad = boxPad(e);
  try {
    const m = measureForFit(e, ctx, env, units, host, pad, areaFor);
    if (env.roll) return [{ units, unitH: m.unitH, scale: 1, headH: m.headH, usedH: m.headH + sum(m.unitH) + pad }];
    return chunkItems(units, m, pad, areaFor);
  } finally { host.remove(); }
}

/* ---------- العرض النهائي ---------- */
/** يوزّع فراغ مساحة الجدول (boxH) على الصفوف + صف تعبئة، فيملأ الجدول مساحته بالضبط. */
function fillView(e, chunk, boxH) {
  const free = boxH - boxPad(e) - chunk.headH - sum(chunk.unitH);
  const { grow, leftover } = growRows(chunk.units.length, free);
  return { scale: chunk.scale, grow, leftover, grid: true };
}

/** محتوى عنصر الجدول لصفحة (chunk) أو للمعاينة التصميمية (بلا chunk). */
export function itemsContent(e, ctx, env, geo, chunk) {
  const units = chunk ? chunk.units : makeUnits(e, ctx, env);
  const view = chunk && env.fill ? fillView(e, chunk, geo.h) : { scale: (chunk && chunk.scale) || 1 };
  return itemsTable(e, ctx, env, units, view);
}
