// حقول إعداد كل نوع قسم داخل نموذج الإضافة/التعديل. نوع جديد قابل للإنشاء = عنصر جديد هنا.
// القسم: { kinds: [أنواع تعرضه], build(current) → { node, sync?(kind), apply(def, kind) } }
//   apply ترمي Error برسالة مفهومة إن كانت المدخلات غير صالحة، وإلا تكتب القيم داخل def.
import { el } from '../../core/dom.js';
import { lab } from '../../ui/controls.js';

const MAX_LIMIT = 100000;
const MAX_INCLUDES = 30;

const limitsSection = {
  kinds: ['count', 'size'],
  build(cur) {
    const label = el('input', { value: cur?.label || '', placeholder: 'مثل: عدد الضلف' });
    const min = el('input', { type: 'number', min: 1, value: cur?.min ?? 1 });
    const max = el('input', { type: 'number', min: 1, value: cur?.max ?? 10 });
    const unit = el('input', { value: cur?.unit || '', placeholder: 'مثل: ضلفة' });
    const typed = el('input', { type: 'checkbox', checked: cur ? cur.input === 'typed' : false });
    const unitField = lab('الوحدة', unit);
    const typedField = el('label', {}, typed, ' إدخال العدد بالكتابة (بدل أزرار الاختيار)');
    const sizeUnit = el('select', {},
      el('option', { value: 'cm', textContent: 'سنتيمتر (سم)' }), el('option', { value: 'm', textContent: 'متر (1.50 = متر ونصف)' }));
    sizeUnit.value = cur?.sizeUnit === 'm' ? 'm' : 'cm';
    const sizeUnitField = lab('وحدة المقاس', sizeUnit);
    const minField = lab('الحد الأدنى', min);
    const maxField = lab('الحد الأقصى', max);
    const node = el('div', { className: 'row' },
      lab('اسم الحقل', label), minField, maxField, sizeUnitField, unitField, typedField);
    return {
      node,
      sync(kind) {
        // المقاس بالسنتيمتر حر دائماً: لا حدّ أدنى ولا أقصى، فنخفي الحدين
        minField.hidden = kind === 'size'; maxField.hidden = kind === 'size';
        sizeUnitField.hidden = kind !== 'size';
        unitField.hidden = kind !== 'count'; typedField.hidden = kind !== 'count';
      },
      apply(def, kind) {
        if (!label.value.trim()) throw new Error('اسم الحقل مطلوب');
        if (kind === 'size') {
          delete def.min; delete def.max;
          Object.assign(def, { label: label.value.trim(), sizeUnit: sizeUnit.value });
          return;
        }
        const low = Number(min.value);
        const high = Number(max.value);
        if (!Number.isInteger(low) || !Number.isInteger(high) || low < 1 || high < low || high > MAX_LIMIT) {
          throw new Error('الحدان أعداد صحيحة: الأدنى 1 على الأقل، والأقصى لا يقل عن الأدنى');
        }
        Object.assign(def, { label: label.value.trim(), min: low, max: high });
        if (kind === 'count') Object.assign(def, { unit: unit.value.trim(), input: typed.checked ? 'typed' : 'chips' });
      },
    };
  },
};

const fixedSection = {
  kinds: ['fixed'],
  build(cur) {
    const text = el('input', { value: cur?.text || '', placeholder: 'النص الثابت الذي يُطبع في الفاتورة' });
    return {
      node: el('div', { className: 'row' }, lab('النص', text)),
      apply(def) {
        if (!text.value.trim()) throw new Error('النص الثابت مطلوب');
        def.text = text.value.trim();
      },
    };
  },
};

const includesSection = {
  kinds: ['includes'],
  build(cur) {
    const usesStyle = el('input', { type: 'checkbox', checked: !!cur?.usesStyle });
    const list = el('textarea', {
      rows: 5, className: 'wide', placeholder: 'اكتب كل مشتمل في سطر', value: (cur?.includes || []).join('\n'),
    });
    return {
      node: el('div', {}, el('label', {}, usesStyle, ' يطلب اختيار الاستايل'), lab('المشتملات (سطر لكل مشتمل)', list)),
      apply(def) {
        const names = [...new Set(list.value.split('\n').map((x) => x.trim()).filter(Boolean))];
        if (!names.length) throw new Error('اكتب مشتملاً واحداً على الأقل');
        if (names.length > MAX_INCLUDES) throw new Error(`الحد الأقصى ${MAX_INCLUDES} مشتملاً`);
        Object.assign(def, { includes: names, usesStyle: usesStyle.checked });
      },
    };
  },
};

export const KIND_FORM_SECTIONS = [limitsSection, fixedSection, includesSection];
