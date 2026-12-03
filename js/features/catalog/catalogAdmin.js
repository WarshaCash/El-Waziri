// شاشة الأقسام والاستايلات: تجمع اللوحات الثلاث (الاستايلات، الأقسام، نموذج القسم) حول سياق مشترك.
import { loadCatalog } from '../../infrastructure/catalogStore.js';
import { createCatalogContext } from './catalogContext.js';
import { createStylesPanel } from './stylesPanel.js';
import { createCategoriesPanel } from './categoriesPanel.js';
import { createCategoryForm } from './categoryForm.js';

export async function renderCatalog(view) {
  await loadCatalog();
  const ctx = createCatalogContext();
  const styles = createStylesPanel(ctx);
  const form = createCategoryForm(ctx);
  const editCategory = (id) => { form.draw(id); form.box.scrollIntoView({ behavior: 'smooth' }); };
  const categories = createCategoriesPanel(ctx, { editCategory });

  ctx.redrawAll = () => { styles.draw(); categories.draw(); form.draw(); };
  ctx.redrawAll();
  view.append(ctx.message, ctx.hint, styles.box, categories.box, form.box);
}
