// إدارة قوالب الطباعة + القوالب الافتراضية لكل مستند + بيانات المعرض والشروط.
import { promptDialog, confirmDialog } from '../../ui/dialog.js';
import { el } from '../../core/dom.js';
import { toast, toastUndo } from '../../ui/ui.js';
import { getTemplates, saveTemplate, deleteTemplate, getBg, setBg, duplicateTemplate, restoreBuiltin, exportTemplateJSON, importTemplateJSON, normalizeTemplate, newElement } from './templates.js';
import { DOC_TYPES, docTypeName, getPrintDefaults, savePrintDefaults, getProfiles } from '../../infrastructure/printerStore.js';
import { getBiz, saveBiz, TERM_SECTIONS } from './fields.js';

const opt = (v, t, sel) => el('option', { value: v, textContent: t, selected: !!sel });
const fld = (label, ...c) => el('label', { className: 'f' }, label, ...c);
const download = (name, text) => { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }); document.body.append(a); a.click(); a.remove(); };

export async function renderTemplates(v) {
  const draw = async () => {
    const [list, defaults, profiles, biz] = await Promise.all([getTemplates(), getPrintDefaults(), getProfiles(), getBiz()]), err = el('div', { className: 'err' });
    const run = fn => async () => { err.textContent = ''; try { await fn(); } catch (e) { err.textContent = e.message; } };
    const isDef = t => defaults[t.docType]?.templateId === t.id || (!defaults[t.docType]?.templateId && list.find(x => x.docType === t.docType)?.id === t.id);
    /* --- قوالب --- */
    const nName = el('input', { placeholder: 'اسم القالب الجديد' }), nType = el('select', {}, ...DOC_TYPES.map(([a, b]) => opt(a, b))), nBase = el('select', {}, opt('', 'قالب فارغ'), ...list.map(t => opt(t.id, `نسخة من: ${t.name}`)));
    const create = run(async () => {
      const name = nName.value.trim() || 'قالب جديد'; let t;
      if (nBase.value) { t = await duplicateTemplate(nBase.value, name); t.docType = nType.value; t = await saveTemplate(t); }
      else t = await saveTemplate(normalizeTemplate({ name, docType: nType.value, paper: { id: 'A4', w: 210, h: 297, orientation: 'portrait' }, elements: [newElement('logo', { x: 172, y: 10, w: 28, h: 28 })] }));
      location.hash = `#/print/designer?id=${t.id}`;
    });
    const file = el('input', { type: 'file', accept: '.json,application/json', onchange: run(async () => { const f = file.files[0]; if (!f) return; const t = await importTemplateJSON(await f.text()); toast('تم استيراد القالب'); await draw(); }) });
    const rows = list.map(t => el('tr', {}, el('td', {}, el('b', { textContent: t.name }), t.builtin ? el('span', { className: 'chip', textContent: 'أصلي', style: 'margin-inline-start:6px' }) : ''), el('td', { textContent: docTypeName(t.docType) }), el('td', { textContent: `${t.paper.w} × ${t.paper.roll ? 'رول' : t.paper.h} مم` }), el('td', { textContent: isDef(t) ? '✓ افتراضي' : '' }), el('td', { textContent: (t.updatedAt || '').slice(0, 10) }),
      el('td', {}, el('div', { className: 'actions' },
        el('a', { className: 'btn', href: `#/print/designer?id=${t.id}`, textContent: 'تعديل' }),
        el('button', { className: 'btn light', type: 'button', textContent: 'نسخ', onclick: run(async () => { await duplicateTemplate(t.id); await draw(); }) }),
        el('button', { className: 'btn light', type: 'button', textContent: 'إعادة تسمية', onclick: run(async () => { const n = await promptDialog({ title: 'إعادة تسمية القالب', label: 'الاسم الجديد', value: t.name, required: true, confirmText: 'حفظ الاسم' }); if (n) { await saveTemplate({ ...t, name: n }); await draw(); } }) }),
        el('button', { className: 'btn light', type: 'button', textContent: 'افتراضي', onclick: run(async () => { defaults[t.docType] = { ...(defaults[t.docType] || {}), templateId: t.id }; await savePrintDefaults(defaults); await draw(); }) }),
        el('button', { className: 'btn light', type: 'button', textContent: 'تصدير', onclick: run(async () => download(`${t.name}.template.json`, await exportTemplateJSON(t.id))) }),
        t.builtin ? el('button', { className: 'btn light', type: 'button', textContent: 'استعادة الأصلي', onclick: run(async () => { if (await confirmDialog({ title: 'استعادة القالب الأصلي', message: 'سيُستبدل تصميم القالب بالتصميم الأصلي (تُفقد تعديلاتك عليه).', confirmText: 'استعادة', danger: true })) { await restoreBuiltin(t.id); await draw(); } }) })
          : el('button', { className: 'btn danger', type: 'button', textContent: 'حذف', onclick: run(async () => { const snapshot = structuredClone(t), bg = await getBg(t.id); await deleteTemplate(t.id); await draw(); toastUndo(`تم حذف القالب «${snapshot.name}»`, async () => { await saveTemplate(snapshot, false); if (bg) await setBg(snapshot.id, bg); await draw(); }); }) })))));
    /* --- افتراضيات --- */
    const defRows = DOC_TYPES.map(([k, label]) => { const ts = list.filter(t => t.docType === k), d = defaults[k] || {};
      const ts_ = el('select', {}, ...ts.map(t => opt(t.id, t.name, t.id === (d.templateId || ts[0]?.id)))), ps = el('select', {}, ...profiles.map(p => opt(p.id, p.name, p.id === (d.profileId || profiles[0]?.id))));
      const sv = run(async () => { defaults[k] = { templateId: ts_.value, profileId: ps.value }; await savePrintDefaults(defaults); toast('تم الحفظ'); }); ts_.onchange = sv; ps.onchange = sv;
      return el('tr', {}, el('td', { textContent: label }), el('td', {}, ts_), el('td', {}, ps)); });
    /* --- بيانات المعرض والشروط --- */
    const b = structuredClone(biz), inp = (key, ph, multi) => { const i = el(multi ? 'textarea' : 'input', { value: key.split('.').reduce((o, k) => o[k], b) || '', placeholder: ph || '', className: 'wide' }); if (multi) i.rows = 3; i.oninput = () => { const ks = key.split('.'), last = ks.pop(); ks.reduce((o, k) => o[k], b)[last] = i.value; }; return i; };
    const bizCard = el('div', { className: 'card' }, el('h3', { textContent: 'بيانات المعرض والشروط (تُستخدم في كل القوالب)' }), el('div', { className: 'row' }, fld('اسم المعرض', inp('name')), fld('هاتف المعرض', inp('phone')), fld('واتساب', inp('whatsapp')), fld('العنوان', inp('address')), fld('المدير', inp('manager')), fld('الموظف المسؤول', inp('employee'))), fld('العبارة الختامية (التذييل)', inp('footer')), ...TERM_SECTIONS.filter(s => s[0] !== 'clause').map(([k, l]) => fld(l, inp('terms.' + k, '', true))),
      el('div', { className: 'actions' }, el('button', { className: 'btn', type: 'button', textContent: 'حفظ البيانات والشروط', onclick: run(async () => { await saveBiz(b); toast('تم الحفظ'); }) })));
    v.replaceChildren(el('div', { className: 'card' }, el('h3', { textContent: 'قوالب الطباعة' }),
      el('div', { className: 'row' }, fld('اسم القالب', nName), fld('نوع المستند', nType), fld('الأساس', nBase), el('button', { className: 'btn', type: 'button', textContent: 'إنشاء وفتح المصمم', onclick: create }), fld('استيراد قالب (JSON)', file)), err,
      el('div', { className: 'tw' }, el('table', {}, el('thead', {}, el('tr', {}, ...['القالب', 'المستند', 'الورق', '', 'آخر تعديل', 'إجراءات'].map(h => el('th', { textContent: h })))), el('tbody', {}, ...rows)))),
      el('div', { className: 'card' }, el('h3', { textContent: 'الإعدادات الافتراضية لكل نوع مستند' }), el('div', { className: 'tw' }, el('table', {}, el('thead', {}, el('tr', {}, ...['المستند', 'القالب الافتراضي', 'الطابعة الافتراضية'].map(h => el('th', { textContent: h })))), el('tbody', {}, ...defRows)))), bizCard);
  };
  await draw();
}
