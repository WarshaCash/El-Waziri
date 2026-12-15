import { el } from '../../../core/dom.js';
import { grp } from '../../../ui/controls.js';

/** بند حر: اسم مطلوب + وصف ومقاس اختياريان. */
export function buildFreeFields(def, scope) {
  const name = el('input', { placeholder: 'مثال: مكتب مدير' });
  const description = el('input', { placeholder: 'اختياري' });
  const size = el('input', { placeholder: 'اختياري — مثال: 200 × 80 سم' });
  scope.root.append(
    scope.req(grp('اسم البند (مطلوب)', name), () => !name.value.trim()),
    grp('الوصف', description),
    grp('المقاس / الوحدة', size),
  );
  return () => ({ name: name.value, description: description.value, size: size.value });
}
