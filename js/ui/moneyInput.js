// تنسيق حقول المبالغ أثناء الكتابة: فواصل الآلاف (15000 → 15,000) مع الحفاظ على مكان المؤشر.
// يُطبَّق تلقائياً على كل حقل inputmode="decimal" نصي (حقول المقاسات type=number لا تتأثر).
// parsePiastres يتجاهل الفواصل أصلاً، فالقيمة المنسّقة تُقرأ كما هي.
const AR = '٠١٢٣٤٥٦٧٨٩';
const SELECTOR = 'input[inputmode="decimal"]:not([type="number"])';

/** يترك الأرقام ونقطة عشرية واحدة (حتى خانتين) ويضيف فواصل الآلاف. */
export function formatMoneyText(raw) {
  const text = String(raw).replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/[٫]/g, '.').replace(/[^\d.]/g, '');
  const dot = text.indexOf('.');
  const whole = (dot >= 0 ? text.slice(0, dot) : text).replace(/^0+(?=\d)/, '');
  const fraction = dot >= 0 ? text.slice(dot + 1).replace(/\./g, '').slice(0, 2) : null;
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction === null ? grouped : `${grouped || '0'}.${fraction}`;
}

function onInput(event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.matches(SELECTOR)) return;
  const before = input.value;
  const after = formatMoneyText(before);
  if (after === before) return;
  const caret = input.selectionStart ?? before.length;
  const significant = before.slice(0, caret).replace(/[^\d٠-٩.٫]/g, '').length;   // الأرقام والنقطة قبل المؤشر
  input.value = after;
  let seen = 0, position = 0;
  while (position < after.length && seen < significant) { if (/[\d.]/.test(after[position])) seen++; position++; }
  input.setSelectionRange(position, position);
}

/** تُستدعى مرة واحدة عند بدء التطبيق (مستمع على المستند في مرحلة الالتقاط ليسبق معالجات الحقول نفسها). */
export function initMoneyInputs() {
  document.addEventListener('input', onInput, true);
}
