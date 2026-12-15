import { freeSize, rawNumber } from '../validation.js';

/** وحدات المقاس الحر: سنتيمتر (الافتراضي) أو متر (مثل الركنية: 1.50 = متر ونصف). */
export const SIZE_UNITS = {
  cm: { word: 'سم', field: 'sizeCm' },
  m: { word: 'متر', field: 'sizeM' },
};
export const sizeUnitOf = (def) => SIZE_UNITS[def.sizeUnit] || SIZE_UNITS.cm;

/** يعرض الرقم كما يُكتب عادة: صحيح كما هو، وكسوره بخانتين على الأقل (1.5 ← 1.50). */
const show = (n) => (Number.isInteger(n) || String(n).split('.')[1]?.length > 2 ? String(n) : n.toFixed(2));

/** قسم بمقاس واحد حر تماماً بلا حد أدنى أو أقصى (أي حدود قديمة محفوظة في الإعداد تُتجاهل). */
export const sizeKind = {
  id: 'size',
  label: 'مقاس واحد حر (سم أو متر)',
  createOrder: 2,
  summary: (c) => `${c.label || 'المقاس'}: حر بلا حد أدنى أو أقصى (${sizeUnitOf(c).word})`,
  normalize(def, raw) {
    const unit = sizeUnitOf(def);
    const size = freeSize(rawNumber(raw), def.label || 'المقاس');
    return { specs: { [unit.field]: size }, description: '', sizeText: `${show(size)} ${unit.word}` };
  },
};
