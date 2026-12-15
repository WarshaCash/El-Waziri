// إعداد الأقسام والاستايلات الحالي + بوابة التحقق الموحدة normalize().
// قواعد كل نوع قسم في kinds/. المقاس حر؛ وحدته سم افتراضياً أو متر (sizeUnit: 'm').
import { DEFAULT_STYLES, DEFAULT_CATEGORIES } from './defaultCatalog.js';
import { getKind } from './kinds/index.js';

const FIXES = [[/الضرف/g, 'الضلف'], [/ضرفة/g, 'ضلفة']];
const fixWord = (s) => (typeof s === 'string' ? FIXES.reduce((acc, [from, to]) => acc.replace(from, to), s) : s);

/** ترحيل الإعدادات المحفوظة قديماً: الانتريه كان «نصاً ثابتاً» وصار نوعاً مستقلاً. */
const migrate = (input) => {
  let cat = input;
  // المقاسات صارت حرة: نحذف الحدين القديمين المحفوظين في الإعداد
  if (cat.kind === 'size' && (cat.min !== undefined || cat.max !== undefined)) { const { min, max, ...rest } = cat; cat = rest; }
  // الركنية صارت بالمتر (1.50 = متر ونصف): نرحّل الإعداد القديم الذي لم يحدّد وحدة
  if (cat.id === 'corner' && cat.kind === 'size' && cat.sizeUnit === undefined) cat = { ...cat, sizeUnit: 'm', label: 'المقاس (متر)' };
  if (cat.id === 'entree' && cat.kind === 'fixed') return { id: cat.id, name: cat.name, kind: 'entree' };
  // الكراسي صارت تُكتب كتابةً: نرحّل الإعداد المحفوظ قديماً (أزرار) إلى الإدخال بالكتابة
  if (cat.id === 'dining' && cat.kind === 'count' && cat.input === undefined) return { ...cat, input: 'typed' };
  return cat;
};

/** نسخة منظّفة من الأقسام (تصحيح إملائي قديم + ترحيل). */
const cleanCategories = (list) =>
  list.map(migrate).map((c) => ({
    ...c,
    ...(c.label ? { label: fixWord(c.label) } : {}),
    ...(c.unit ? { unit: fixWord(c.unit) } : {}),
    ...(c.text ? { text: fixWord(c.text) } : {}),
  }));

let config = { styles: [...DEFAULT_STYLES], categories: cleanCategories(DEFAULT_CATEGORIES) };

export const getConfig = () => config;

export function setConfig(next) {
  const styles = Array.isArray(next?.styles) && next.styles.length ? next.styles.map(String) : [...DEFAULT_STYLES];
  const categories = Array.isArray(next?.categories) && next.categories.length ? cleanCategories(next.categories) : cleanCategories(DEFAULT_CATEGORIES);
  // قسم «استثنائي» محمي دائماً
  if (!categories.some((c) => c.kind === 'free' && c.locked)) {
    categories.push({ ...DEFAULT_CATEGORIES.find((c) => c.id === 'exceptional') });
  }
  config = { styles, categories };
}

const findCategory = (name) => config.categories.find((c) => c.name === name) || null;

/** هل القسم يحمل مقاسات لكل مشتمل بنفسه (فلا يُعرض المقاس العام للبند)؟ */
export const ownsSizes = (categoryName) => !!getKind(findCategory(categoryName)?.kind)?.ownsSizes;

/** يتحقق من مواصفات البند حسب تعريف القسم الحالي ويعيد { specs, description, sizeText, lines? }؛ يرمي خطأً مفهوماً عند المخالفة. */
export function normalize(categoryName, raw = {}) {
  const def = findCategory(categoryName);
  if (!def) throw new Error('قسم غير معروف');
  const kind = getKind(def.kind);
  if (!kind) throw new Error('نوع القسم غير مدعوم');
  return kind.normalize(def, raw, { styles: config.styles });
}

export { DEFAULT_STYLES, DEFAULT_CATEGORIES };
