// أدوات صغيرة مشتركة بين وحدات عرض الطباعة.
import { el } from '../../core/dom.js';

export const PX_PER_MM = 96 / 25.4;
export const col = (th, v) => (v && v[0] === '@' ? (th[v.slice(1)] || '#000') : (v || ''));
export const cell = (css, text, extra = {}) => el('td', { style: css, textContent: text, ...extra });
/** هل يظهر العنصر في الصفحة رقم pi (last = الأخيرة) حسب نطاقه؟ */
export const scopeOk = (e, pi, last) => e.page === 'all' || (e.page === 'first' && pi === 0) || (e.page === 'last' && last);
