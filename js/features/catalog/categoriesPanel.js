import { confirmDialog } from '../../ui/dialog.js';
import { toastUndo } from '../../ui/ui.js';
import { el } from '../../core/dom.js';
import { DEFAULT_CATEGORIES, DEFAULT_STYLES } from '../../domain/catalog/catalog.js';
import { kindLabel, categorySummary } from '../../domain/catalog/kinds/index.js';
import { rowButton, actionsCell, headerRow } from './catalogContext.js';

/** جدول الأقسام: النوع والقواعد يأتيان من وصف النوع نفسه، فلا يلزم تعديل هذا الملف لنوع جديد. */
export function createCategoriesPanel(ctx, { editCategory }) {
  const box = el('div', { className: 'card' });

  const removeButton = (category) => rowButton('حذف', async () => {
    const before = structuredClone(ctx.config);
    await ctx.persist({ ...ctx.config, categories: ctx.config.categories.filter((c) => c.id !== category.id) }, 'تم حذف القسم');
    toastUndo(`تم حذف القسم «${category.name}»`, () => ctx.persist(before, 'تم التراجع عن حذف القسم'));
  }, true);

  const row = (category) => el('tr', {},
    el('td', { textContent: category.name }),
    el('td', { textContent: kindLabel(category.kind) }),
    el('td', { textContent: categorySummary(category) }),
    actionsCell(rowButton('تعديل', () => editCategory(category.id)), category.locked ? '' : removeButton(category)));

  const restoreDefaults = () => rowButton('استعادة الأقسام والاستايلات الافتراضية', async () => {
    const ok = await confirmDialog({
      title: 'استعادة القوائم الافتراضية', message: 'سيُستبدل ما أضفته أو عدّلته بالقوائم الافتراضية.',
      confirmText: 'استعادة', danger: true,
    });
    if (!ok) return;
    const defaults = { styles: [...DEFAULT_STYLES], categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })) };
    await ctx.persist(defaults, 'تمت استعادة القوائم الافتراضية');
  }, true);

  function draw() {
    box.replaceChildren(el('h3', { textContent: 'الأقسام' }),
      el('table', {}, headerRow('القسم', 'النوع', 'القواعد', 'إجراءات'),
        el('tbody', {}, ...ctx.config.categories.map(row))),
      restoreDefaults());
  }
  return { box, draw };
}
