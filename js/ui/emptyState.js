// حالة فارغة مفيدة: أيقونة وعنوان وجملة وزر يقود للخطوة التالية (بدل جملة «لا توجد بيانات» وحدها).
import { el } from '../core/dom.js';
import { icon } from './ui.js';

const INBOX = 'M3 13l3-8h12l3 8M3 13v6h18v-6M3 13h5l1 3h6l1-3h5';

export function emptyState({ title, text = '', action = '', href = '', onAction = null }) {
  const root = el('div', { className: 'empty-state' }, icon(INBOX), el('b', { textContent: title }));
  if (text) root.append(el('p', { textContent: text }));
  if (action) root.append(href
    ? el('a', { className: 'btn', href, textContent: action })
    : el('button', { className: 'btn', type: 'button', textContent: action, onclick: onAction }));
  return root;
}
