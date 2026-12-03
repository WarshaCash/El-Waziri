// تعريفات الطابعات ومقاسات الورق ومعايرة الطباعة بالمليمتر (لكل طابعة ولكل مقاس ورق).
import { el } from '../../core/dom.js';
import { toast } from '../../ui/ui.js';
import { getPapers, saveCustomPapers, getProfiles, saveProfiles, newProfile, PRINTER_TYPES, FEEDS, BUILTIN_PAPERS, paperSize } from '../../infrastructure/printerStore.js';
import { calibrationPage, printPages } from './printing.js';
import { uid } from '../../core/formatters.js';
import { clamp } from '../../domain/layoutOps.js';

const opt = (v, t, sel) => el('option', { value: v, textContent: t, selected: !!sel });
const fld = (label, ...c) => el('label', { className: 'f' }, label, ...c);
const num = (val, set, o = {}) => { const i = el('input', { type: 'number', value: val, step: o.step || 1, style: 'width:100px' }); i.oninput = () => { if (i.value !== '') set(Number(i.value)); }; return i; };
const PRESET = { thermal80: ['T80', 'roll'], thermal58: ['T58', 'roll'], dotmatrix: ['A4', 'continuous'] };

export async function renderPrinters(v) {
  const draw = async () => {
    const [papers, profiles] = await Promise.all([getPapers(), getProfiles()]), err = el('div', { className: 'err' }), custom = papers.filter(p => !BUILTIN_PAPERS.some(b => b.id === p.id));
    const run = fn => async () => { err.textContent = ''; try { await fn(); } catch (e) { err.textContent = e.message; } };
    const pn = el('input', { placeholder: 'اسم المقاس' }), pw = el('input', { type: 'number', placeholder: 'العرض مم', style: 'width:110px' }), ph = el('input', { type: 'number', placeholder: 'الارتفاع مم', style: 'width:110px' });
    const paperCard = el('div', { className: 'card' }, el('h3', { textContent: 'مقاسات الورق' }), el('p', { className: 'hint', textContent: 'المقاسات الشائعة جاهزة. أضف مقاساً مخصصاً بالمليمتر (للدفاتر وأوراق الفواتير الجاهزة).' }),
      el('div', { className: 'tw' }, el('table', {}, el('thead', {}, el('tr', {}, ...['المقاس', 'العرض × الارتفاع (مم)', ''].map(h => el('th', { textContent: h })))), el('tbody', {}, ...papers.map(p => el('tr', {}, el('td', { textContent: p.name }), el('td', { textContent: p.roll ? `${p.w} × تلقائي (رول)` : `${p.w} × ${p.h}` }), el('td', {}, BUILTIN_PAPERS.some(b => b.id === p.id) ? '' : el('button', { className: 'btn danger', type: 'button', textContent: 'حذف', onclick: run(async () => { if (profiles.some(x => x.paperId === p.id)) throw new Error('المقاس مستخدم في تعريف طابعة'); await saveCustomPapers(custom.filter(c => c.id !== p.id)); await draw(); }) }))))))),
      el('div', { className: 'row' }, fld('مقاس جديد', pn), fld('العرض', pw), fld('الارتفاع', ph), el('button', { className: 'btn', type: 'button', textContent: 'إضافة', onclick: run(async () => { const w = Number(pw.value), h = Number(ph.value); if (!pn.value.trim() || !(w >= 20 && w <= 2000) || !(h >= 20 && h <= 5000)) throw new Error('أدخل اسماً وأبعاداً صحيحة بالمليمتر (العرض 20–2000، الارتفاع 20–5000)'); await saveCustomPapers([...custom, { id: 'c-' + uid().slice(0, 8), name: pn.value.trim(), w, h }]); await draw(); }) })), err);
    const profCards = profiles.map(p => {
      const sel = (opts, val, set) => { const s = el('select', {}, ...opts.map(([a, b]) => opt(a, b, a === val))); s.onchange = () => set(s.value); return s; };
      let calPaper = p.paperId; const calBox = el('div', { className: 'row' });
      const drawCal = () => { const c = p.calib[calPaper] = { dx: 0, dy: 0, sx: 100, sy: 100, ...(p.calib[calPaper] || {}) }; calBox.replaceChildren(fld('إزاحة X (مم)', num(c.dx, x => { c.dx = clamp(x, -50, 50); }, { step: .1 })), fld('إزاحة Y (مم)', num(c.dy, x => { c.dy = clamp(x, -50, 50); }, { step: .1 })), fld('قياس أفقي %', num(c.sx, x => { c.sx = clamp(x, 90, 110); }, { step: .1 })), fld('قياس رأسي %', num(c.sy, x => { c.sy = clamp(x, 90, 110); }, { step: .1 }))); };
      drawCal(); const paperSel = el('select', {}, ...papers.map(q => opt(q.id, q.name, q.id === p.paperId))), calSel = el('select', {}, ...papers.map(q => opt(q.id, q.name, q.id === calPaper)));
      paperSel.onchange = () => { p.paperId = paperSel.value; }; calSel.onchange = () => { calPaper = calSel.value; drawCal(); };
      const typeSel = sel(PRINTER_TYPES, p.type, x => { p.type = x; const pre = PRESET[x]; if (pre) { p.paperId = pre[0]; p.feed = pre[1]; paperSel.value = pre[0]; } });
      const name = el('input', { value: p.name, oninput: () => { p.name = name.value; } });
      return el('details', { className: 'card', open: profiles.length <= 2 }, el('summary', { textContent: `${p.name} — ${(PRINTER_TYPES.find(t => t[0] === p.type) || [0, p.type])[1]}`, style: 'font-weight:700;cursor:pointer' }),
        el('div', { className: 'row' }, fld('الاسم', name), fld('النوع', typeSel), fld('الورق الافتراضي', paperSel), fld('الاتجاه', sel([['portrait', 'عمودي'], ['landscape', 'أفقي']], p.orientation, x => { p.orientation = x; })), fld('نوع التغذية', sel(FEEDS, p.feed, x => { p.feed = x; })), fld('عدد النسخ', num(p.copies, x => { p.copies = clamp(Math.round(x), 1, 99); })), fld('حجم الخط %', num(p.fontScale, x => { p.fontScale = clamp(x, 50, 200); }))),
        el('div', { className: 'row' }, ...[['top', 'هامش أعلى'], ['bottom', 'هامش أسفل'], ['left', 'هامش يسار'], ['right', 'هامش يمين']].map(([k, l]) => fld(l + ' (مم)', num(p.margins[k], x => { p.margins[k] = clamp(x, 0, 50); }, { step: .5 })))),
        el('p', { className: 'hint', textContent: 'الهوامش = المنطقة غير القابلة للطباعة في هذه الطابعة؛ يحذّرك النظام عند وجود عناصر داخلها. لا يتم تصغير أي تصميم تلقائياً.' }),
        el('h4', { textContent: 'معايرة الطباعة لمقاس الورق' }), fld('مقاس الورق', calSel), calBox,
        el('label', { className: 'dz-cols' }, el('label', {}, el('input', { type: 'checkbox', checked: p.escpos.cutter, onchange: ev => { p.escpos.cutter = ev.target.checked; } }), ' قاطع الورق (ESC/POS — قيد التجهيز: يُحفظ الإعداد فقط)')), el('label', { className: 'dz-cols' }, el('label', {}, el('input', { type: 'checkbox', checked: p.escpos.drawer, onchange: ev => { p.escpos.drawer = ev.target.checked; } }), ' درج النقود (ESC/POS — قيد التجهيز)')),
        el('div', { className: 'actions' }, el('button', { className: 'btn', type: 'button', textContent: 'حفظ', onclick: run(async () => { await saveProfiles(profiles); toast('تم حفظ تعريف الطابعة'); await draw(); }) }),
          el('button', { className: 'btn light', type: 'button', textContent: 'طباعة صفحة معايرة', onclick: run(async () => { const pp = papers.find(q => q.id === calPaper) || papers[0], sz = paperSize(pp, p.orientation), h = sz.h || 200; printPages([calibrationPage({ w: sz.w, h })], { w: sz.w, h }, { title: 'صفحة معايرة' }); }) }),
          el('button', { className: 'btn light', type: 'button', textContent: 'نسخ', onclick: run(async () => { await saveProfiles([...profiles, { ...structuredClone(p), id: uid(), name: p.name + ' (نسخة)' }]); await draw(); }) }),
          el('button', { className: 'btn danger', type: 'button', textContent: 'حذف', onclick: run(async () => { if (profiles.length < 2) throw new Error('يجب بقاء تعريف طابعة واحد على الأقل'); if (confirm('حذف تعريف الطابعة؟')) { await saveProfiles(profiles.filter(x => x.id !== p.id)); await draw(); } }) })));
    });
    v.replaceChildren(el('div', { className: 'card' }, el('h3', { textContent: 'الطابعات' }), el('p', { className: 'hint', textContent: 'المتصفح لا يسمح للمواقع بقراءة قائمة الطابعات؛ لذلك تختار الطابعة الفعلية من نافذة الطباعة، وهنا تحفظ لكل نوع طابعة: الورق، الاتجاه، النسخ، حجم الخط، الهوامش، والمعايرة بالمليمتر. (دعم الطباعة المباشرة وقاطع الورق ودرج النقود يتطلب برنامجاً وسيطاً ويمكن إضافته لاحقاً.)' }),
      el('div', { className: 'actions' }, el('button', { className: 'btn', type: 'button', textContent: 'إضافة تعريف طابعة', onclick: run(async () => { await saveProfiles([...profiles, newProfile()]); await draw(); }) }))), ...profCards, paperCard);
  };
  await draw();
}
