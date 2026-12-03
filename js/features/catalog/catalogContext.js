// حالة شاشة الأقسام المشتركة بين لوحاتها: الإعداد الحالي، الحفظ، والرسائل.
import { el } from '../../core/dom.js';
import { getConfig } from '../../domain/catalog/catalog.js';
import { saveCatalog } from '../../infrastructure/catalogStore.js';

/** redrawAll تُعيَّن من الشاشة بعد إنشاء اللوحات (تجنباً للاعتماد الدائري بينها وبين السياق). */
export function createCatalogContext() {
  const message = el('div', { className: 'err' });
  const hint = el('div', { className: 'hint' });
  const ctx = {
    config: structuredClone(getConfig()),
    message, hint, redrawAll: () => {},
    fail(text) { message.textContent = text; hint.textContent = ''; },
    /** يحفظ الإعداد الجديد ثم يعيد رسم الشاشة، أو يعرض سبب الفشل. */
    async persist(next, done) {
      try {
        await saveCatalog(next);
        ctx.config = structuredClone(getConfig());
        ctx.fail('');
        hint.textContent = done || 'تم الحفظ';
        ctx.redrawAll();
      } catch (error) { ctx.fail('تعذّر الحفظ: ' + error.message); }
    },
  };
  return ctx;
}

/** أزرار الصفوف: عادي أو خطر. */
export const rowButton = (text, onclick, danger = false) =>
  el('button', { className: danger ? 'btn danger' : 'btn', type: 'button', textContent: text, onclick });
export const actionsCell = (...buttons) => el('td', {}, el('div', { className: 'acts' }, ...buttons));
export const headerRow = (...titles) => el('thead', {}, el('tr', {}, ...titles.map((t) => el('th', { textContent: t }))));
