// مصمم قوالب الطباعة: لوحة ورقة بالمليمتر (سحب/تحجيم/محاذاة/تحديد متعدد/تراجع) + لوحة خصائص + معاينة صفحات فعلية.
import { el } from '../../core/dom.js';
import { toast } from '../../ui/ui.js';
import { getKV, getAll, get, getByIndex } from '../../infrastructure/db/store.js';
import { getTemplate, saveTemplate, restoreBuiltin, newElement, TYPE_NAMES, THEME_LABELS, FONTS, getBg, setBg, exportTemplateJSON } from './templates.js';
import { FIELDS, makeCtx, getBiz, fieldLabel, DEFAULT_CLAUSE_TEXT, TERM_SECTIONS } from './fields.js';
import { renderDesignElement, renderDocument, PX_PER_MM } from './renderDoc.js';
import { alignElements, centerOnPage, distribute, sameSize, reorder, snap, round, clamp } from '../../domain/layoutOps.js';
import { getPapers, DOC_TYPES, paperSize, getProfiles, getCalib } from '../../infrastructure/printerStore.js';
import { printPages, sampleDoc, calibrationPage, scaledSheet, fileToDataUrl } from './printing.js';
import { formatDate } from '../../core/formatters.js';

const opt = (v, t, sel) => el('option', { value: v, textContent: t, selected: !!sel });
const fld = (label, ...c) => el('label', { className: 'dz-fld' }, el('span', { textContent: label }), ...c);
const hexOf = (th, v) => /^#[0-9a-f]{6}$/i.test(v) ? v : (v && v[0] === '@' && /^#[0-9a-f]{6}$/i.test(th[v.slice(1)]) ? th[v.slice(1)] : '#ffffff');
const download = (name, text, type = 'application/json') => { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); };

export async function renderDesigner(v, params) {
  const id = params.get('id'), found = await getTemplate(id); if (!found) throw new Error('القالب غير موجود');
  let tpl = structuredClone(found), bgData = await getBg(id);
  const [papers, profiles, biz, clauseText, invList, customers] = await Promise.all([getPapers(), getProfiles(), getBiz(), getKV('settings', 'priceClause', DEFAULT_CLAUSE_TEXT), getAll('invoices'), getAll('customers')]);
  const custName = Object.fromEntries(customers.map(c => [c.id, c.name]));
  let data = sampleDoc(), profileId = profiles[0]?.id || '', mode = 'edit', zoom = 1, snapStep = 1, showGrid = true, showBg = true, dirty = false, clip = [];
  const sel = new Set(), hist = [], redo = []; let ctx = null, drag = null;
  v.classList.add('dz-view');
  const snapshot = () => JSON.stringify({ name: tpl.name, docType: tpl.docType, paper: tpl.paper, theme: tpl.theme, bg: tpl.bg, opts: tpl.opts, calib: tpl.calib, elements: tpl.elements });
  hist.push(snapshot());
  const E = i => tpl.elements.find(e => e.id === i), selEls = () => [...sel].map(E).filter(Boolean), pageH = () => tpl.paper.roll ? (tpl.paper.ch || 200) : tpl.paper.h;
  const mkCtx = () => { ctx = makeCtx(data, { biz, clause: clauseText, payment: data.payments.find(p => p.status === 'active') || null, docNo: '00001', docTitle: (DOC_TYPES.find(d => d[0] === tpl.docType) || [0, tpl.name])[1] }); };
  mkCtx();

  /* ---------- الحالة والتاريخ ---------- */
  const status = el('span', { className: 'dz-status' });
  const setDirty = d => { dirty = d; status.textContent = d ? '● تعديلات غير محفوظة' : 'محفوظ'; status.style.color = d ? '#b45309' : ''; onbeforeunload = d ? () => 'لديك تعديلات غير محفوظة' : null; };
  const commit = () => { const s = snapshot(); if (s === hist[hist.length - 1]) return; hist.push(s); if (hist.length > 80) hist.shift(); redo.length = 0; setDirty(true); };
  const restore = s => { const o = JSON.parse(s); Object.assign(tpl, { name: o.name, docType: o.docType, paper: o.paper, theme: o.theme, bg: o.bg, opts: o.opts, calib: o.calib, elements: o.elements }); [...sel].forEach(i => { if (!E(i)) sel.delete(i); }); mkCtx(); fullRedraw(); };
  const undo = () => { if (hist.length < 2) return; redo.push(hist.pop()); restore(hist[hist.length - 1]); setDirty(true); };
  const redoFn = () => { if (!redo.length) return; const s = redo.pop(); hist.push(s); restore(s); setDirty(true); };

  /* ---------- اللوحة ---------- */
  const page = el('div', { className: 'dz-page' }), sizer = el('div', { className: 'dz-sizer' }, page), stage = el('div', { className: 'dz-stage' }, sizer);
  const gridL = el('div', { className: 'dz-grid' }), ov = el('div', { className: 'dz-ov' });
  const toMM = ev => { const r = page.getBoundingClientRect(); return { x: (ev.clientX - r.left) / (r.width / tpl.paper.w), y: (ev.clientY - r.top) / (r.height / pageH()) }; };
  function layout() {
    const W = tpl.paper.w, H = pageH(), pm = PX_PER_MM * zoom;
    page.style.cssText = `width:${W}mm;height:${H}mm;transform:scale(${zoom});`; sizer.style.width = W * pm + 'px'; sizer.style.height = H * pm + 'px';
    const g = 'rgba(37,99,235,.28)', g5 = 'rgba(37,99,235,.12)', g1 = 'rgba(37,99,235,.07)';
    gridL.style.display = showGrid ? '' : 'none';
    gridL.style.backgroundImage = `linear-gradient(to right,${g} .12mm,transparent .12mm),linear-gradient(to bottom,${g} .12mm,transparent .12mm),linear-gradient(to right,${g5} .1mm,transparent .1mm),linear-gradient(to bottom,${g5} .1mm,transparent .1mm)${zoom >= 1.4 ? `,linear-gradient(to right,${g1} .08mm,transparent .08mm),linear-gradient(to bottom,${g1} .08mm,transparent .08mm)` : ''}`;
    gridL.style.backgroundSize = `10mm 10mm,10mm 10mm,5mm 5mm,5mm 5mm${zoom >= 1.4 ? ',1mm 1mm,1mm 1mm' : ''}`;
    sizer.querySelectorAll('.dz-ruler').forEach(r => r.remove());
    const rh = el('div', { className: 'dz-ruler', style: `left:0;top:-20px;width:${W * pm}px;height:18px` }), rv = el('div', { className: 'dz-ruler', style: `left:-24px;top:0;width:22px;height:${H * pm}px` });
    for (let x = 0; x <= W; x += 10) rh.append(el('span', { textContent: x / 10, style: `left:${x * pm + 2}px;top:3px` }));
    for (let y = 0; y <= H; y += 10) rv.append(el('span', { textContent: y / 10, style: `top:${y * pm + 1}px;left:3px` }));
    sizer.append(rh, rv);
  }
  function bgNode() { if (!showBg || !bgData || !tpl.bg.has) return null; return el('div', { style: `position:absolute;left:${tpl.bg.x}mm;top:${tpl.bg.y}mm;width:${tpl.bg.w}mm;height:${tpl.bg.h}mm;opacity:${tpl.bg.opacity};background-image:url(${bgData});background-size:100% 100%;z-index:0;pointer-events:none` }); }
  const nodeFor = e => { const n = renderDesignElement(e, tpl, ctx); if (!e.visible) n.style.opacity = '.3'; return n; };
  function drawEls() { page.replaceChildren(...[bgNode()].filter(Boolean), ...[...tpl.elements].sort((a, b) => a.z - b.z).map(nodeFor), gridL, ov); drawSel(); }
  function refreshEl(e) { const old = page.querySelector(`.pp-el[data-id="${e.id}"]`), n = nodeFor(e); if (old) old.replaceWith(n); else page.insertBefore(n, gridL); drawSel(); }
  function drawSel() {
    ov.replaceChildren(); const els = selEls();
    els.forEach(e => {
      const b = el('div', { className: 'dz-sel' + (els.length > 1 ? ' multi' : ''), style: `left:${e.x}mm;top:${e.y}mm;width:${e.w}mm;height:${Math.max(e.h, 0.4)}mm` });
      if (els.length === 1) for (const [d, cx, cy] of [['nw', 0, 0], ['n', .5, 0], ['ne', 1, 0], ['w', 0, .5], ['e', 1, .5], ['sw', 0, 1], ['s', .5, 1], ['se', 1, 1]]) { const h = el('div', { className: 'dz-h', style: `left:calc(${cx * 100}% - 1.2mm);top:calc(${cy * 100}% - 1.2mm);cursor:${d}-resize` }); h.dataset.h = d; b.append(h); }
      ov.append(b);
    });
  }
  const guides = []; const clearGuides = () => { guides.splice(0).forEach(g => g.remove()); };
  const guide = (vertical, pos) => { const g = el('div', { className: 'dz-guide', style: vertical ? `left:${pos}mm;top:0;width:.25mm;height:100%` : `top:${pos}mm;left:0;height:.25mm;width:100%` }); ov.append(g); guides.push(g); };
  function snapMove(prim, nx, ny, skip) {
    const others = tpl.elements.filter(e => !skip.has(e.id) && e.visible), W = tpl.paper.w, H = pageH(), tol = 1.2; clearGuides();
    const xs = [0, W / 2, W, ...others.flatMap(o => [o.x, o.x + o.w / 2, o.x + o.w])], ys = [0, H / 2, H, ...others.flatMap(o => [o.y, o.y + o.h / 2, o.y + o.h])];
    const fit = (vals, lines) => { let best = null; for (const a of vals) for (const l of lines) { const d = l - a; if (Math.abs(d) <= tol && (best === null || Math.abs(d) < Math.abs(best.d))) best = { d, l }; } return best; };
    const bx = fit([nx, nx + prim.w / 2, nx + prim.w], xs), by = fit([ny, ny + prim.h / 2, ny + prim.h], ys);
    if (snapStep > 0 && !bx) nx = snap(nx, snapStep); if (snapStep > 0 && !by) ny = snap(ny, snapStep);
    if (bx) { nx += bx.d; guide(true, bx.l); } if (by) { ny += by.d; guide(false, by.l); }
    return [round(nx), round(ny)];
  }
  page.addEventListener('pointerdown', ev => {
    if (mode !== 'edit' || ev.button !== 0) return; const p = toMM(ev), hnd = ev.target.closest('[data-h]'), hit = ev.target.closest('.pp-el'); page.setPointerCapture(ev.pointerId);
    if (hnd) { const e = selEls()[0]; drag = { kind: 'resize', dir: hnd.dataset.h, start: p, o: { x: e.x, y: e.y, w: e.w, h: e.h }, id: e.id, moved: false }; return; }
    if (hit) {
      const i = hit.dataset.id; if (ev.shiftKey || ev.ctrlKey || ev.metaKey) { sel.has(i) ? sel.delete(i) : sel.add(i); } else if (!sel.has(i)) { sel.clear(); sel.add(i); }
      drag = { kind: 'move', start: p, prim: i, origs: new Map(selEls().map(e => [e.id, { x: e.x, y: e.y }])), moved: false }; drawSel(); renderProps(); return;
    }
    if (!ev.shiftKey) sel.clear(); drag = { kind: 'marq', start: p, box: el('div', { className: 'dz-marq' }) }; ov.append(drag.box); drawSel(); renderProps();
  });
  page.addEventListener('pointermove', ev => {
    if (!drag) return; const p = toMM(ev), dx = p.x - drag.start.x, dy = p.y - drag.start.y;
    if (drag.kind === 'move') {
      if (!drag.moved && Math.hypot(dx, dy) < 0.4) return; drag.moved = true; const prim = E(drag.prim), o = drag.origs.get(drag.prim);
      const [nx, ny] = snapMove(prim, o.x + dx, o.y + dy, new Set(drag.origs.keys())), ddx = nx - o.x, ddy = ny - o.y;
      for (const [i, oo] of drag.origs) { const e = E(i); e.x = round(oo.x + ddx); e.y = round(oo.y + ddy); const n = page.querySelector(`.pp-el[data-id="${i}"]`); if (n) { n.style.left = e.x + 'mm'; n.style.top = e.y + 'mm'; } }
      const sels = ov.querySelectorAll('.dz-sel'); selEls().forEach((e, k) => { sels[k].style.left = e.x + 'mm'; sels[k].style.top = e.y + 'mm'; });
    } else if (drag.kind === 'resize') {
      drag.moved = true; const e = E(drag.id), o = drag.o, d = drag.dir; let { x, y, w, h } = o; const sn = v => snapStep > 0 ? snap(v, snapStep) : round(v);
      if (d.includes('e')) w = Math.max(1, sn(o.x + o.w + dx) - o.x); if (d.includes('s')) h = Math.max(0.2, sn(o.y + o.h + dy) - o.y);
      if (d.includes('w')) { const nx = Math.min(sn(o.x + dx), o.x + o.w - 1); w = o.x + o.w - nx; x = nx; } if (d.includes('n')) { const ny = Math.min(sn(o.y + dy), o.y + o.h - 0.2); h = o.y + o.h - ny; y = ny; }
      Object.assign(e, { x: round(x), y: round(y), w: round(w), h: round(h) }); refreshEl(e);
    } else if (drag.kind === 'marq') {
      const x1 = Math.min(p.x, drag.start.x), y1 = Math.min(p.y, drag.start.y), x2 = Math.max(p.x, drag.start.x), y2 = Math.max(p.y, drag.start.y);
      drag.box.style.cssText = `left:${x1}mm;top:${y1}mm;width:${x2 - x1}mm;height:${y2 - y1}mm`;
      sel.clear(); tpl.elements.forEach(e => { if (e.x < x2 && e.x + e.w > x1 && e.y < y2 && e.y + Math.max(e.h, .5) > y1) sel.add(e.id); }); drag.sel = true;
    }
  });
  const endDrag = () => { if (!drag) return; const d = drag; drag = null; clearGuides(); d.box?.remove(); if (d.moved) { commit(); selEls().forEach(refreshEl); } drawSel(); renderProps(); };
  page.addEventListener('pointerup', endDrag); page.addEventListener('pointercancel', endDrag);

  /* ---------- عمليات التعديل ---------- */
  const applySel = (fn, { redrawProps = false } = {}) => { const els = selEls(); els.forEach(fn); els.forEach(refreshEl); setDirty(true); if (redrawProps) renderProps(); };
  const addEl = (type, over = {}) => {
    const e = newElement(type, over), r = stage.getBoundingClientRect(), pm = PX_PER_MM * zoom;
    if (over.x === undefined) { e.x = round(clamp((stage.scrollLeft + r.width / 2 - 28) / pm - e.w / 2, 0, tpl.paper.w - e.w)); e.y = round(clamp((stage.scrollTop + r.height / 2 - 28) / pm - e.h / 2, 0, pageH() - e.h)); }
    e.z = Math.max(0, ...tpl.elements.map(x => x.z)) + 1; tpl.elements.push(e); sel.clear(); sel.add(e.id); commit(); drawEls(); renderProps(); renderLayers(); return e;
  };
  const del = () => { if (!sel.size) return; tpl.elements = tpl.elements.filter(e => !sel.has(e.id)); sel.clear(); commit(); drawEls(); renderProps(); renderLayers(); };
  const dup = () => { const els = selEls(); if (!els.length) return; sel.clear(); for (const e of els) { const c = structuredClone(e); c.id = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()); c.x = round(e.x + 4); c.y = round(e.y + 4); c.z = Math.max(...tpl.elements.map(x => x.z)) + 1; c.name += ' (نسخة)'; tpl.elements.push(c); sel.add(c.id); } commit(); drawEls(); renderProps(); renderLayers(); };
  const nudge = (dx, dy) => { if (!sel.size) return; applySel(e => { e.x = round(e.x + dx); e.y = round(e.y + dy); }); commit(); };
  const kd = ev => {
    if (!v.isConnected) return removeEventListener('keydown', kd); const t = ev.target; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || mode !== 'edit') return;
    const k = ev.key, ctl = ev.ctrlKey || ev.metaKey, st = ev.shiftKey ? 5 : ev.altKey ? 0.1 : 0.5;
    if (ctl && k === 'z') { ev.preventDefault(); ev.shiftKey ? redoFn() : undo(); } else if (ctl && k === 'y') { ev.preventDefault(); redoFn(); }
    else if (ctl && k === 'd') { ev.preventDefault(); dup(); } else if (ctl && k === 'a') { ev.preventDefault(); tpl.elements.forEach(e => sel.add(e.id)); drawSel(); renderProps(); }
    else if (ctl && k === 'c') { clip = selEls().map(e => structuredClone(e)); } else if (ctl && k === 'v' && clip.length) { sel.clear(); for (const e of clip) { const c = structuredClone(e); c.id = crypto.randomUUID(); c.x = round(c.x + 5); c.y = round(c.y + 5); c.z = Math.max(...tpl.elements.map(x => x.z)) + 1; tpl.elements.push(c); sel.add(c.id); } commit(); drawEls(); renderProps(); renderLayers(); }
    else if (k === 'Delete' || k === 'Backspace') { ev.preventDefault(); del(); } else if (k === 'Escape') { sel.clear(); drawSel(); renderProps(); }
    else if (k === 'ArrowLeft') { ev.preventDefault(); nudge(-st, 0); } else if (k === 'ArrowRight') { ev.preventDefault(); nudge(st, 0); } else if (k === 'ArrowUp') { ev.preventDefault(); nudge(0, -st); } else if (k === 'ArrowDown') { ev.preventDefault(); nudge(0, st); }
  };
  addEventListener('keydown', kd);

  /* ---------- خصائص ---------- */
  const side = el('div', { className: 'dz-side' }), props = el('div', { className: 'dz-props' }), layers = el('ul', { className: 'dz-layers' });
  const numBox = (val, set, o = {}) => { const i = el('input', { type: 'number', value: round(val ?? 0, 2), step: o.step || 0.5 }); if (o.min !== undefined) i.min = o.min; if (o.max !== undefined) i.max = o.max; i.oninput = () => { if (i.value !== '') set(Number(i.value)); }; i.onchange = commit; return i; };
  const txtBox = (val, set, multi) => { const i = el(multi ? 'textarea' : 'input', { value: val ?? '' }); if (multi) i.rows = 4; i.oninput = () => set(i.value); i.onchange = commit; return i; };
  const checkBox = (label, val, set) => el('label', { className: 'dz-cols' }, el('label', {}, el('input', { type: 'checkbox', checked: !!val, onchange: ev => { set(ev.target.checked); commit(); } }), ' ' + label));
  const selBox = (opts, val, set) => { const s = el('select', {}, ...opts.map(([a, b]) => opt(a, b, a === val))); s.onchange = () => { set(s.value); commit(); }; return s; };
  function colorCtl(val, set, allowNone) {
    const sel = el('select', {}, ...(allowNone ? [opt('', 'بدون')] : []), ...Object.entries(THEME_LABELS).map(([k, l]) => opt('@' + k, l)), opt('custom', 'لون مخصص…')), ci = el('input', { type: 'color', value: hexOf(tpl.theme, val) });
    sel.value = !val ? '' : val[0] === '@' ? val : 'custom'; if (!val && !allowNone) sel.value = 'custom';
    sel.onchange = () => { set(sel.value === 'custom' ? ci.value : sel.value); ci.value = hexOf(tpl.theme, sel.value === 'custom' ? ci.value : sel.value); commit(); };
    ci.oninput = () => { sel.value = 'custom'; set(ci.value); }; ci.onchange = commit; return el('div', { className: 'dz-colors' }, sel, ci);
  }
  const tokenInsert = ta => { const s = el('select', {}, opt('', 'إدراج حقل بيانات…'), ...FIELDS.map(([k, l]) => opt(k, l))); s.onchange = () => { if (!s.value) return; const t = `{${s.value}}`, a = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, a) + t + ta.value.slice(ta.selectionEnd ?? a); ta.oninput(); ta.onchange(); s.value = ''; }; return s; };
  function colsEditor(e, defs) {
    const wrap = el('div', { className: 'dz-cols' });
    e.props.cols.forEach((c, i) => wrap.append(el('div', { style: 'display:flex;gap:4px;align-items:center' },
      el('input', { type: 'checkbox', checked: c.v, onchange: ev => { c.v = ev.target.checked; refreshEl(e); commit(); } }), el('input', { value: c.l, style: 'flex:1;min-height:30px', oninput: ev => { c.l = ev.target.value; refreshEl(e); setDirty(true); }, onchange: commit }),
      el('input', { type: 'number', value: c.w, min: 2, max: 80, title: 'العرض النسبي', oninput: ev => { c.w = Math.max(1, Number(ev.target.value) || 1); refreshEl(e); setDirty(true); }, onchange: commit }),
      el('button', { className: 'btn light', type: 'button', textContent: '↑', onclick: () => { if (i > 0) { [e.props.cols[i - 1], e.props.cols[i]] = [e.props.cols[i], e.props.cols[i - 1]]; refreshEl(e); commit(); renderProps(); } } }),
      el('button', { className: 'btn light', type: 'button', textContent: '↓', onclick: () => { if (i < e.props.cols.length - 1) { [e.props.cols[i + 1], e.props.cols[i]] = [e.props.cols[i], e.props.cols[i + 1]]; refreshEl(e); commit(); renderProps(); } } }))));
    return wrap;
  }
  function typeProps(e) {
    const p = e.props, out = [], re = () => refreshEl(e);
    if (e.type === 'text') { const t = txtBox(p.text, x => { p.text = x; re(); setDirty(true); }, true); out.push(fld('النص (يدعم {الحقول})', t, tokenInsert(t)), checkBox('تصغير الخط تلقائياً ليتسع', p.fit, x => { p.fit = x; })); }
    if (e.type === 'field') out.push(fld('الحقل', selBox(FIELDS, p.field, x => { p.field = x; if (!p.label || FIELDS.some(f => p.label === f[1] + ': ')) p.label = fieldLabel(x) + ': '; re(); renderProps(); })), fld('العنوان قبل القيمة', txtBox(p.label, x => { p.label = x; re(); setDirty(true); })));
    if (e.type === 'logo') out.push(checkBox('اقتصاص دائري (كما في الشعار الأصلي)', p.circle, x => { p.circle = x; re(); }), el('div', { className: 'dz-status', textContent: 'الشعار يحافظ على نسبته ولا يتمدد؛ غيّر الحجم من العرض/الارتفاع.' }));
    if (e.type === 'image') out.push(fld('رفع صورة', el('input', { type: 'file', accept: 'image/*', onchange: async ev => { const f = ev.target.files[0]; if (!f) return; try { p.src = await fileToDataUrl(f, 900, 'image/png'); re(); commit(); } catch (er) { toast(er.message); } } })), el('button', { className: 'btn light', type: 'button', textContent: 'إزالة الصورة', onclick: () => { p.src = ''; re(); commit(); } }));
    if (e.type === 'items') out.push(el('div', { className: 'dz-status', textContent: 'الأعمدة: تفعيل | الاسم | العرض النسبي | ترتيب' }), colsEditor(e), checkBox('خلفيات متبادلة للأصناف', p.zebra, x => { p.zebra = x; re(); }), checkBox('إخفاء أعمدة الأسعار تلقائياً إن لم تُسعَّر الأصناف', p.autoHidePrice, x => { p.autoHidePrice = x; re(); }), checkBox('تقليص الجدول حسب عدد الأصناف (للأوراق غير المطبوعة)', p.shrink, x => { p.shrink = x; }), el('div', { className: 'dz-status', textContent: 'ارتفاع الجدول = المساحة المتاحة لكل صفحة؛ عند زيادته تنتقل الأصناف تلقائياً لصفحة تالية مع تكرار رأس الجدول.' }));
    if (e.type === 'items') {
      const onFill = x => { p.fill = x; re(); };
      out.push(checkBox('ملء مساحة الجدول (يتمدد ويتقلص والرأس والتذييل ثابتان)', p.fill, onFill));
    }
    if (e.type === 'payments') out.push(fld('العنوان', txtBox(p.title, x => { p.title = x; re(); setDirty(true); })), colsEditor(e), el('div', { className: 'dz-status', textContent: 'لا يظهر إن لم توجد دفعات، ويزيد ارتفاعه تلقائياً مع كل دفعة (مع تحريك العناصر «المتحركة» تحته).' }));
    if (e.type === 'totals') out.push(...[['net', 'الإجمالي النهائي'], ['paid', 'المدفوعات'], ['remaining', 'المتبقي'], ['credit', 'رصيد دائن (يظهر عند وجود زيادة)']].map(([k, l]) => checkBox(l, p.rows[k], x => { p.rows[k] = x; re(); })), checkBox('عرض الإجمالي بالحروف العربية', p.words, x => { p.words = x; re(); }));
    if (e.type === 'terms') out.push(fld('العنوان', txtBox(p.title, x => { p.title = x; re(); setDirty(true); })), ...TERM_SECTIONS.map(([k, l]) => checkBox(l, p.sections.includes(k), x => { p.sections = x ? [...new Set([...p.sections, k])] : p.sections.filter(s => s !== k); re(); })), checkBox('تصغير الخط تلقائياً ليتسع', p.fit, x => { p.fit = x; }), el('div', { className: 'dz-status', textContent: 'نصوص الشروط تُكتب من «قوالب الطباعة ← بيانات المعرض والشروط».' }));
    if (e.type === 'qr') { const t = txtBox(p.text, x => { p.text = x; re(); setDirty(true); }, true); out.push(fld('محتوى الرمز (يدعم {الحقول})', t, tokenInsert(t)), el('div', { className: 'dz-status', textContent: 'يُقرأ بأي كاميرا. اجعله مربعاً بحجم 18 مم فأكثر.' })); }
    if (e.type === 'signature') out.push(fld('العنوان', txtBox(p.label, x => { p.label = x; re(); setDirty(true); })), fld('الشكل', selBox([['line', 'خط توقيع'], ['stamp', 'مربع ختم']], p.kind, x => { p.kind = x; re(); })));
    if (e.type === 'pagenum') out.push(fld('الصيغة ({page} و{pages})', txtBox(p.text, x => { p.text = x; re(); setDirty(true); })));
    return out;
  }
  function alignBar(els) {
    const pg = { w: tpl.paper.w, h: pageH() }, run = fn => () => { fn(); els.forEach(refreshEl); commit(); renderProps(); }, b = (t, fn, title) => el('button', { type: 'button', textContent: t, title, onclick: run(fn) });
    return el('div', { className: 'dz-tools' }, b('⇤ يسار', () => alignElements(els, 'left', pg)), b('↔ منتصف', () => alignElements(els, 'hcenter', pg)), b('⇥ يمين', () => alignElements(els, 'right', pg)), b('⤒ أعلى', () => alignElements(els, 'top', pg)), b('↕ وسط', () => alignElements(els, 'vmiddle', pg)), b('⤓ أسفل', () => alignElements(els, 'bottom', pg)),
      b('توزيع أفقي', () => { if (!distribute(els, 'x')) toast('التوزيع يحتاج 3 عناصر فأكثر'); }), b('توزيع رأسي', () => { if (!distribute(els, 'y')) toast('التوزيع يحتاج 3 عناصر فأكثر'); }), b('نفس العرض', () => sameSize(els, 'w')), b('نفس الارتفاع', () => sameSize(els, 'h')),
      b('توسيط الصفحة ↔', () => centerOnPage(els, 'x', pg)), b('توسيط الصفحة ↕', () => centerOnPage(els, 'y', pg)));
  }
  const orderBar = () => { const go = m => () => { reorder(tpl.elements, [...sel], m); drawEls(); commit(); renderLayers(); }; return el('div', { className: 'dz-tools' }, ...[['أمام الكل', 'front'], ['للأمام', 'up'], ['للخلف', 'down'], ['خلف الكل', 'back']].map(([t, m]) => el('button', { type: 'button', textContent: t, onclick: go(m) }))); };
  function renderProps() {
    props.replaceChildren(); const els = selEls();
    if (!els.length) return templatePanel();
    const first = els[0], s = first.style, multi = els.length > 1;
    props.append(el('h4', { textContent: multi ? `تحديد متعدد (${els.length})` : `${TYPE_NAMES[first.type]}` }), alignBar(els), orderBar());
    if (!multi) props.append(fld('اسم العنصر', txtBox(first.name, x => { first.name = x; setDirty(true); }, false)), checkBox('ظاهر في الطباعة', first.visible, x => { first.visible = x; refreshEl(first); renderLayers(); }),
      el('div', { className: 'dz-row2' }, fld('الصفحات', selBox([['all', 'كل الصفحات'], ['first', 'الأولى فقط'], ['last', 'الأخيرة فقط']], first.page, x => { first.page = x; })), fld('الحركة مع الجدول', selBox([['0', 'ثابت'], ['1', 'يتحرك مع الجدول']], first.flow ? '1' : '0', x => { first.flow = x === '1'; })), ),
      el('h4', { textContent: 'الموضع والمقاس (مم)' }), el('div', { className: 'dz-row4' }, fld('X', numBox(first.x, x => applySel(e => { e.x = x; }))), fld('Y', numBox(first.y, x => applySel(e => { e.y = x; }))), fld('عرض', numBox(first.w, x => applySel(e => { e.w = Math.max(.1, x); }), { min: .1 })), fld('ارتفاع', numBox(first.h, x => applySel(e => { e.h = Math.max(0, x); }), { min: 0 }))));
    props.append(el('h4', { textContent: 'الخط والمحاذاة' }),
      el('div', { className: 'dz-row2' }, fld('حجم الخط (pt)', numBox(s.fs, x => applySel(e => { e.style.fs = clamp(x, 3, 96); }), { step: .5, min: 3 })), fld('الخط', selBox(FONTS.map(f => [f, f]), s.ff, x => applySel(e => { e.style.ff = x; })))),
      el('div', { className: 'dz-row2' }, fld('المحاذاة', selBox([['right', 'يمين'], ['center', 'وسط'], ['left', 'يسار']], s.align, x => applySel(e => { e.style.align = x; }))), fld('الاتجاه', selBox([['rtl', 'عربي RTL'], ['ltr', 'لاتيني LTR']], s.dir, x => applySel(e => { e.style.dir = x; })))),
      el('div', { className: 'dz-row2' }, fld('المحاذاة الرأسية', selBox([['top', 'أعلى'], ['middle', 'وسط'], ['bottom', 'أسفل']], s.va, x => applySel(e => { e.style.va = x; }))), fld('تباعد الأسطر', numBox(s.lh, x => applySel(e => { e.style.lh = clamp(x, .8, 4); }), { step: .05 }))),
      checkBox('خط عريض', s.bold, x => applySel(e => { e.style.bold = x; })), checkBox('زخرفة هندسية ذهبية على الخلفية', s.pat, x => applySel(e => { e.style.pat = x; })), fld('لون النص', colorCtl(s.color, x => applySel(e => { e.style.color = x; }), false)),
      el('h4', { textContent: 'الخلفية والحدود' }), fld('لون الخلفية', colorCtl(s.bg, x => applySel(e => { e.style.bg = x; }), true)),
      el('div', { className: 'dz-row2' }, fld('سمك الحد (مم)', numBox(s.bw, x => applySel(e => { e.style.bw = Math.max(0, x); }), { step: .1, min: 0 })), fld('لون الحد', colorCtl(s.bc, x => applySel(e => { e.style.bc = x; }), false))),
      el('div', { className: 'dz-row2' }, fld('تدوير الزوايا (مم)', numBox(s.br, x => applySel(e => { e.style.br = Math.max(0, x); }), { step: .5, min: 0 })), fld('مسافة داخلية (مم)', numBox(s.pad, x => applySel(e => { e.style.pad = Math.max(0, x); }), { step: .5, min: 0 }))),
      fld('الشفافية (0–1)', numBox(s.opacity, x => applySel(e => { e.style.opacity = clamp(x, 0, 1); }), { step: .05, min: 0, max: 1 })));
    if (!multi) { const tp = typeProps(first); if (tp.length) props.append(el('h4', { textContent: 'خصائص ' + TYPE_NAMES[first.type] }), ...tp); }
    props.append(el('div', { className: 'actions', style: 'margin-top:10px' }, el('button', { className: 'btn light', type: 'button', textContent: 'نسخ العنصر', onclick: dup }), el('button', { className: 'btn danger', type: 'button', textContent: 'حذف', onclick: del })));
  }
  function templatePanel() {
    const t = tpl; props.append(el('h4', { textContent: 'إعدادات القالب' }), fld('اسم القالب', txtBox(t.name, x => { t.name = x; setDirty(true); })), fld('نوع المستند', selBox(DOC_TYPES, t.docType, x => { t.docType = x; mkCtx(); drawEls(); })));
    const pSel = el('select', {}, ...papers.map(p => opt(p.id, `${p.name}${p.roll ? '' : ` (${p.w}×${p.h})`}`, p.id === t.paper.id)), opt('custom', 'مقاس مخصص', !papers.some(p => p.id === t.paper.id)));
    const apply = (p, orient) => { const old = { w: t.paper.w, h: t.paper.h }, sz = paperSize(p, orient); t.paper = { id: p.id, w: sz.w, h: sz.roll ? 0 : sz.h, orientation: orient, roll: sz.roll, ch: t.paper.ch || 200 }; if (Math.abs(t.bg.w - old.w) < .01) { t.bg.w = sz.w; t.bg.h = sz.h || 297; } commit(); layout(); drawEls(); renderProps(); };
    pSel.onchange = () => { const p = papers.find(x => x.id === pSel.value); if (p) apply(p, t.paper.orientation); else { t.paper.id = 'custom'; commit(); renderProps(); } };
    props.append(fld('مقاس الورق', pSel), fld('الاتجاه', selBox([['portrait', 'عمودي'], ['landscape', 'أفقي']], t.paper.orientation, x => { const p = papers.find(q => q.id === t.paper.id) || { id: 'custom', w: Math.min(t.paper.w, t.paper.h), h: Math.max(t.paper.w, t.paper.h) }; apply(p, x); })));
    props.append(el('div', { className: 'dz-row2' }, fld('عرض الورق (مم)', numBox(t.paper.w, x => { t.paper.w = clamp(x, 20, 2000); t.paper.id = 'custom'; layout(); drawEls(); setDirty(true); }, { step: 1 })), t.paper.roll ? fld('ارتفاع لوحة التصميم', numBox(t.paper.ch, x => { t.paper.ch = clamp(x, 50, 2000); layout(); drawEls(); setDirty(true); }, { step: 5 })) : fld('ارتفاع الورق (مم)', numBox(t.paper.h, x => { t.paper.h = clamp(x, 20, 5000); t.paper.id = 'custom'; layout(); drawEls(); setDirty(true); }, { step: 1 }))));
    props.append(el('h4', { textContent: 'ألوان القالب' }), ...Object.entries(THEME_LABELS).map(([k, l]) => fld(l, el('input', { type: 'color', value: t.theme[k], oninput: ev => { t.theme[k] = ev.target.value; drawEls(); setDirty(true); }, onchange: commit }))));
    props.append(el('h4', { textContent: 'خيارات' }), fld('وحدة المقاسات في الجدول', selBox([['cm', 'سنتيمتر'], ['m', 'متر']], t.opts.sizeUnit, x => { t.opts.sizeUnit = x; drawEls(); })), checkBox('إظهار الحقول الفارغة', t.opts.showEmpty, x => { t.opts.showEmpty = x; }));
    props.append(el('h4', { textContent: 'ورقة مطبوعة مسبقاً (خلفية إرشادية)' }), el('div', { className: 'dz-status', textContent: 'ارفع صورة ممسوحة للورقة الفارغة لتضع الحقول فوق خاناتها. الخلفية للمعاينة فقط ولا تُطبع إلا إذا فعّلت ذلك صراحة.' }),
      fld('صورة الورقة', el('input', { type: 'file', accept: 'image/*', onchange: async ev => { const f = ev.target.files[0]; if (!f) return; try { bgData = await fileToDataUrl(f, 2200); await setBg(id, bgData); tpl.bg.has = true; tpl.bg.x = 0; tpl.bg.y = 0; tpl.bg.w = tpl.paper.w; tpl.bg.h = pageH(); showBg = true; commit(); drawEls(); renderProps(); toast('تم رفع الخلفية'); } catch (er) { toast(er.message); } } })),
      el('div', { className: 'dz-row2' }, fld('الشفافية', numBox(t.bg.opacity, x => { t.bg.opacity = clamp(x, 0, 1); drawEls(); setDirty(true); }, { step: .05, min: 0, max: 1 })), el('button', { className: 'btn light', type: 'button', textContent: 'إزالة الخلفية', onclick: async () => { await setBg(id, null); bgData = null; tpl.bg.has = false; commit(); drawEls(); renderProps(); } })),
      el('div', { className: 'dz-row4' }, fld('X', numBox(t.bg.x, x => { t.bg.x = x; drawEls(); setDirty(true); })), fld('Y', numBox(t.bg.y, x => { t.bg.y = x; drawEls(); setDirty(true); })), fld('عرض', numBox(t.bg.w, x => { t.bg.w = Math.max(1, x); drawEls(); setDirty(true); })), fld('ارتفاع', numBox(t.bg.h, x => { t.bg.h = Math.max(1, x); drawEls(); setDirty(true); }))),
      checkBox('⚠ طباعة الخلفية مع المستند (لا تفعّله على الورق المطبوع مسبقاً)', t.bg.printIt, x => { t.bg.printIt = x; }));
    props.append(el('h4', { textContent: 'إزاحة القالب (معايرة)' }), el('div', { className: 'dz-row2' }, fld('إزاحة X (مم)', numBox(t.calib.dx, x => { t.calib.dx = clamp(x, -50, 50); setDirty(true); }, { step: .1 })), fld('إزاحة Y (مم)', numBox(t.calib.dy, x => { t.calib.dy = clamp(x, -50, 50); setDirty(true); }, { step: .1 }))), el('div', { className: 'dz-status', textContent: 'تُضاف لمعايرة الطابعة المختارة. استخدمها لتطابق البيانات مع الخانات المطبوعة بالمليمتر.' }));
  }
  function renderLayers() {
    layers.replaceChildren(...[...tpl.elements].sort((a, b) => b.z - a.z).map(e => { const li = el('li', { className: (sel.has(e.id) ? 'on ' : '') + (e.visible ? '' : 'off') }, el('span', { textContent: e.visible ? '👁' : '—', onclick: ev => { ev.stopPropagation(); e.visible = !e.visible; commit(); refreshEl(e); renderLayers(); }, title: 'إظهار/إخفاء' }), el('span', { textContent: e.name, style: 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' })); li.onclick = ev => { if (ev.shiftKey) sel.has(e.id) ? sel.delete(e.id) : sel.add(e.id); else { sel.clear(); sel.add(e.id); } drawSel(); renderProps(); renderLayers(); }; return li; }));
  }

  /* ---------- الشريط العلوي والمعاينة ---------- */
  const profSel = el('select', {}, ...profiles.map(p => opt(p.id, p.name, p.id === profileId))); profSel.onchange = () => { profileId = profSel.value; if (mode === 'preview') drawPreview(); };
  const dataSel = el('select', {}, opt('sample', 'بيانات تجريبية'), ...[...invList].filter(i => i.status === 'active').sort((a, b) => (b.invoiceDate || '').localeCompare(a.invoiceDate || '')).slice(0, 40).map(i => opt(i.id, `${custName[i.customerId] || '—'} — ${formatDate(i.invoiceDate)}`)));
  dataSel.onchange = async () => { try { if (dataSel.value === 'sample') data = sampleDoc(); else { const inv = await get('invoices', dataSel.value), [c, items, payments] = await Promise.all([get('customers', inv.customerId), getByIndex('invoiceItems', 'invoiceId', inv.id), getByIndex('payments', 'invoiceId', inv.id)]); items.sort((a, b) => a.lineNo - b.lineNo); data = { customer: c, invoice: inv, items, payments }; } mkCtx(); fullRedraw(); } catch (e) { toast(e.message); } };
  const profile = () => profiles.find(p => p.id === profileId), calibNow = () => { const pr = profile(); return { cal: getCalib(pr, tpl.paper.id), fs: pr?.fontScale || 100 }; };
  const buildDoc = () => { const { cal, fs } = calibNow(); return renderDocument(tpl, ctx, { calib: cal, fontScale: fs, bgData, showBg }); };
  const pvStage = el('div', { className: 'pv-stage', style: 'display:none' });
  function drawPreview() { try { const d = buildDoc(); pvStage.replaceChildren(el('div', { className: 'dz-status', textContent: `${d.count} صفحة — مقاس الورق ${d.paper.w} × ${round(d.paper.h, 1)} مم` , style: 'margin-bottom:8px;direction:rtl'}), ...d.pages.map(p => scaledSheet(p, zoom, d.paper))); } catch (e) { pvStage.textContent = e.message; } }
  function fullRedraw() { layout(); drawEls(); renderLayers(); renderProps(); if (mode === 'preview') drawPreview(); }
  const setMode = m => { mode = m; stage.style.display = m === 'edit' ? '' : 'none'; pvStage.style.display = m === 'edit' ? 'none' : ''; modeBtn.textContent = m === 'edit' ? '👁 معاينة الصفحات' : '✎ العودة للتحرير'; if (m === 'preview') drawPreview(); };
  const setZoom = z => { zoom = clamp(round(z, 2), 0.3, 4); zoomLbl.textContent = Math.round(zoom * 100) + '%'; layout(); if (mode === 'preview') drawPreview(); };
  const zoomLbl = el('span', { textContent: '100%', style: 'min-width:44px;text-align:center;font-weight:700' }), modeBtn = el('button', { className: 'btn light', type: 'button', textContent: '👁 معاينة الصفحات', onclick: () => setMode(mode === 'edit' ? 'preview' : 'edit') });
  const save = async () => { try { tpl.bg.has = !!bgData; const s = await saveTemplate(tpl); tpl = structuredClone(s); hist.length = 0; hist.push(snapshot()); setDirty(false); toast('تم حفظ القالب'); } catch (e) { toast(e.message); } };
  const doPrint = () => { try { const d = buildDoc(); printPages(d.pages, d.paper, { copies: profile()?.copies || 1, title: tpl.name }); } catch (e) { toast(e.message); } };
  const top = el('div', { className: 'dz-top' },
    el('button', { className: 'btn', type: 'button', textContent: '💾 حفظ', onclick: save }), status, el('span', { style: 'flex:1' }),
    el('button', { className: 'btn light', type: 'button', textContent: '↶', title: 'تراجع', onclick: undo }), el('button', { className: 'btn light', type: 'button', textContent: '↷', title: 'إعادة', onclick: redoFn }),
    el('button', { className: 'btn light', type: 'button', textContent: '−', onclick: () => setZoom(zoom - .1) }), zoomLbl, el('button', { className: 'btn light', type: 'button', textContent: '+', onclick: () => setZoom(zoom + .1) }), el('button', { className: 'btn light', type: 'button', textContent: 'ملاءمة', onclick: () => setZoom(clamp((stage.clientWidth - 60) / (tpl.paper.w * PX_PER_MM), .3, 3)) }),
    fld('الشبكة', selBox([['1', '1 مم'], ['0.5', '0.5 مم'], ['5', '5 مم'], ['0', 'بلا التقاط']], String(snapStep), x => { snapStep = Number(x); })), el('label', { className: 'dz-cols' }, el('label', {}, el('input', { type: 'checkbox', checked: true, onchange: ev => { showGrid = ev.target.checked; layout(); } }), ' شبكة')), el('label', { className: 'dz-cols' }, el('label', {}, el('input', { type: 'checkbox', checked: true, onchange: ev => { showBg = ev.target.checked; drawEls(); if (mode === 'preview') drawPreview(); } }), ' الخلفية')),
    fld('بيانات المعاينة', dataSel), fld('الطابعة (للمعايرة)', profSel), modeBtn, el('button', { className: 'btn light', type: 'button', textContent: '🖨 طباعة تجريبية', onclick: doPrint }),
    el('button', { className: 'btn light', type: 'button', textContent: 'طباعة صفحة معايرة', onclick: () => { try { const pg = calibrationPage({ w: tpl.paper.w, h: pageH() }); printPages([pg], { w: tpl.paper.w, h: pageH() }, { title: 'صفحة معايرة' }); } catch (e) { toast(e.message); } } }),
    el('button', { className: 'btn light', type: 'button', textContent: 'تصدير القالب', onclick: async () => { download(`${tpl.name}.template.json`, await exportTemplateJSON(id)); } }),
    found.builtin ? el('button', { className: 'btn light', type: 'button', textContent: 'استعادة التصميم الأصلي', onclick: async () => { if (!confirm('سيُستبدل تصميم هذا القالب بالتصميم الأصلي (تُفقد تعديلاتك عليه). متابعة؟')) return; await restoreBuiltin(id); tpl = structuredClone(await getTemplate(id)); bgData = null; sel.clear(); hist.length = 0; hist.push(snapshot()); setDirty(false); fullRedraw(); toast('تمت استعادة القالب الأصلي'); } }) : '');
  const pal = [['text', 'نص ثابت'], ['logo', 'الشعار'], ['image', 'صورة'], ['items', 'جدول الأصناف'], ['payments', 'سجل الدفعات'], ['totals', 'الإجماليات'], ['terms', 'الشروط'], ['line', 'خط فاصل'], ['rect', 'مستطيل / خلفية'], ['qr', 'QR Code'], ['signature', 'توقيع / ختم'], ['pagenum', 'ترقيم الصفحات']];
  const fieldAdd = el('select', {}, opt('', 'إضافة حقل بيانات…'), ...FIELDS.map(([k, l]) => opt(k, l))); fieldAdd.onchange = () => { if (!fieldAdd.value) return; addEl('field', { name: fieldLabel(fieldAdd.value), props: { field: fieldAdd.value, label: fieldLabel(fieldAdd.value) + ': ' } }); fieldAdd.value = ''; };
  side.append(el('h4', { textContent: 'إضافة عنصر' }), el('div', { className: 'dz-pal' }, ...pal.map(([t, l]) => el('button', { type: 'button', textContent: l, onclick: () => { if (t === 'items' && tpl.elements.some(e => e.type === 'items')) return toast('القالب يحتوي جدول أصناف بالفعل'); addEl(t); } }))), fld('', fieldAdd),
    el('div', { className: 'dz-pal', style: 'margin-top:6px' }, el('button', { type: 'button', textContent: 'تاريخ', onclick: () => addEl('field', { name: 'التاريخ', props: { field: 'invoice.date', label: 'التاريخ: ' } }) }), el('button', { type: 'button', textContent: 'رقم المستند', onclick: () => addEl('field', { name: 'رقم المستند', props: { field: 'doc.no', label: 'رقم المستند: ' } }) })),
    el('h4', { textContent: 'الطبقات' }), layers);
  v.replaceChildren(top, el('div', { className: 'dz' }, props, el('div', {}, stage, pvStage), side));
  setDirty(false); layout(); drawEls(); renderLayers(); renderProps();
  setTimeout(() => setZoom(clamp((stage.clientWidth - 60) / (tpl.paper.w * PX_PER_MM), .3, 3)), 30);
  addEventListener('hashchange', () => { v.classList.remove('dz-view'); removeEventListener('keydown', kd); onbeforeunload = null; }, { once: true });
}
