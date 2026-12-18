import { toastUndo } from '../../ui/ui.js';
import { el } from '../../core/dom.js';
import { normText } from '../../core/validators.js';
import { rowButton, actionsCell, headerRow } from './catalogContext.js';

const sameStyle = (a, b) => normText(a) === normText(b);

/** لوحة الاستايلات: إضافة وتعديل وحذف (لا يُحذف آخر استايل). */
export function createStylesPanel(ctx) {
  const box = el('div', { className: 'card' });

  function addRow() {
    const input = el('input', { placeholder: 'استايل جديد (مثال: مودرن 2027)', maxLength: 40 });
    const add = rowButton('إضافة', async () => {
      const name = input.value.trim();
      if (!name) return ctx.fail('اكتب اسم الاستايل');
      if (ctx.config.styles.some((s) => sameStyle(s, name))) return ctx.fail('الاستايل موجود بالفعل');
      await ctx.persist({ ...ctx.config, styles: [...ctx.config.styles, name] }, 'تمت إضافة الاستايل');
    });
    return el('div', { className: 'row' }, input, add);
  }

  function editingRow(style, index) {
    const input = el('input', { value: style, maxLength: 40 });
    const save = rowButton('حفظ', async () => {
      const name = input.value.trim();
      if (!name) return ctx.fail('اسم الاستايل مطلوب');
      if (ctx.config.styles.some((other, j) => j !== index && sameStyle(other, name))) return ctx.fail('الاستايل موجود بالفعل');
      await ctx.persist({ ...ctx.config, styles: ctx.config.styles.map((s, j) => (j === index ? name : s)) }, 'تم تعديل الاستايل');
    });
    return el('tr', {}, el('td', {}, input), actionsCell(save, rowButton('إلغاء', () => draw(), true)));
  }

  function readRow(style, index) {
    const remove = rowButton('حذف', async () => {
      if (ctx.config.styles.length <= 1) return ctx.fail('لا يمكن حذف آخر استايل');
      const before = structuredClone(ctx.config);
      await ctx.persist({ ...ctx.config, styles: ctx.config.styles.filter((_, j) => j !== index) }, 'تم حذف الاستايل');
      toastUndo(`تم حذف الاستايل «${style}»`, () => ctx.persist(before, 'تم التراجع عن حذف الاستايل'));
    }, true);
    return el('tr', {}, el('td', { textContent: style }), actionsCell(rowButton('تعديل', () => draw(index)), remove));
  }

  function draw(editingIndex = -1) {
    const rows = ctx.config.styles.map((s, i) => (i === editingIndex ? editingRow(s, i) : readRow(s, i)));
    const table = el('table', {}, headerRow('الاستايل', 'إجراءات'), el('tbody', {}, ...rows));
    box.replaceChildren(el('h3', { textContent: 'الاستايلات' }), addRow(), table);
  }
  return { box, draw };
}
