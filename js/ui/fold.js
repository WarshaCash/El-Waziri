// طي/فرد البطاقات: العنوان زر يطوي المحتوى، ويُعرض ملخص قصير بجانب العنوان وهي مطويّة. الحالة تُحفظ على هذا الجهاز لكل بطاقة.
import { el } from '../core/dom.js';
import { icon } from './ui.js';

const PREFIX = 'elwaziri.fold.';
const CHEVRON = 'M6 9l6 6 6-6';

/** عنوان بطاقة قابل للطي (h3 بدور زر) فيه مكان للملخص وسهم. */
export function foldHead(title) {
  const head = el('h3', { className: 'fold-h', tabIndex: 0 },
    el('span', { className: 'fold-title', textContent: title }), el('small', { className: 'fold-sum' }), icon(CHEVRON));
  head.setAttribute('role', 'button');
  return head;
}

/** يربط العنوان بالبطاقة ويستعيد الحالة المحفوظة. يعيد { setSummary(text) }. */
export function bindFold(card, head, key) {
  let folded = false;
  try { folded = localStorage.getItem(PREFIX + key) === '1'; } catch { /* التخزين غير متاح: تبدأ مفرودة */ }
  card.classList.add('fold');
  const paint = () => {
    card.classList.toggle('folded', folded);
    head.setAttribute('aria-expanded', String(!folded));
    head.title = folded ? 'فرد' : 'طي';
  };
  const toggle = () => {
    folded = !folded;
    try { localStorage.setItem(PREFIX + key, folded ? '1' : '0'); } catch { /* لا يهم */ }
    paint();
  };
  head.onclick = toggle;
  head.onkeydown = (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); } };
  paint();
  return { setSummary: (text) => { head.querySelector('.fold-sum').textContent = text || ''; } };
}
