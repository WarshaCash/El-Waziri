import { el } from '../../core/dom.js';
import { normText } from '../../core/validators.js';
import { uid } from '../../core/formatters.js';
import { creatableKinds } from '../../domain/catalog/kinds/index.js';
import { lab } from '../../ui/controls.js';
import { rowButton } from './catalogContext.js';
import { KIND_FORM_SECTIONS } from './kindFormSections.js';

/** نموذج إضافة قسم جديد أو تعديل قسم قائم. حقول كل نوع تأتي من kindFormSections. */
export function createCategoryForm(ctx) {
  const box = el('div', { className: 'card' });

  function draw(editId = null) {
    const cur = editId ? ctx.config.categories.find((c) => c.id === editId) : null;
    const creatable = creatableKinds();
    const name = el('input', { value: cur?.name || '', maxLength: 40, placeholder: 'اسم القسم' });
    const kindSelect = el('select', { disabled: !!cur }, ...creatable.map((k) => el('option', { value: k.id, textContent: k.label })));
    if (cur && creatable.some((k) => k.id === cur.kind)) kindSelect.value = cur.kind;
    const kindNow = () => (cur ? cur.kind : kindSelect.value);

    const sections = KIND_FORM_SECTIONS.map((section) => ({ section, ...section.build(cur) }));
    const sync = () => sections.forEach((s) => { s.node.hidden = !s.section.kinds.includes(kindNow()); s.sync?.(kindNow()); });
    kindSelect.onchange = sync;
    sync();

    /** يبني تعريف القسم من النموذج أو يرمي خطأً مفهوماً. */
    function readDefinition() {
      const trimmed = name.value.trim();
      if (!trimmed) throw new Error('اسم القسم مطلوب');
      const duplicate = ctx.config.categories.some((c) => c.id !== cur?.id && normText(c.name) === normText(trimmed));
      if (duplicate) throw new Error('يوجد قسم بنفس الاسم');
      const kind = kindNow();
      const def = { ...(cur || {}), id: cur?.id || 'c_' + uid().slice(0, 8), name: trimmed, kind };
      sections.filter((s) => s.section.kinds.includes(kind)).forEach((s) => s.apply(def, kind));
      return def;
    }
    const save = rowButton(cur ? 'حفظ التعديلات' : 'إضافة القسم', async () => {
      try {
        const def = readDefinition();
        const categories = cur ? ctx.config.categories.map((c) => (c.id === cur.id ? def : c)) : [...ctx.config.categories, def];
        await ctx.persist({ ...ctx.config, categories }, cur ? 'تم تعديل القسم' : 'تمت إضافة القسم');
      } catch (error) { ctx.fail(error.message); }
    });

    box.replaceChildren(el('h3', { textContent: cur ? `تعديل القسم: ${cur.name}` : 'إضافة قسم جديد' }),
      el('div', { className: 'row' }, lab('اسم القسم', name), cur ? '' : lab('نوع القسم', kindSelect)),
      ...sections.map((s) => s.node),
      el('div', { className: 'actions' }, save, cur ? rowButton('إلغاء التعديل', () => draw(), true) : ''));
  }
  return { box, draw };
}
