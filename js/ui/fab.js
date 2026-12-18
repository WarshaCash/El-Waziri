// زر إضافة عائم أسفل الشاشة (يصل إليه الإبهام). watch = عنصر: يظهر الزر فقط ما دام هذا العنصر ظاهراً في الشاشة.
import { el } from '../core/dom.js';

export function mountFab(host, { watch = null } = {}) {
  const txt = el('span', { className: 'fab-txt' });
  const btn = el('button', { className: 'fab no-print', type: 'button' }, el('span', { className: 'fab-plus', textContent: '＋' }), txt);
  host.append(btn);
  let io = null;
  if (watch && 'IntersectionObserver' in window) {
    btn.hidden = true;
    io = new IntersectionObserver(([e]) => { btn.hidden = !e.isIntersecting; });
    io.observe(watch);
  }
  return {
    btn,
    set(label, onclick) { txt.textContent = label; btn.setAttribute('aria-label', label); btn.onclick = onclick; },
    remove() { io?.disconnect(); btn.remove(); },
  };
}

/** ينقل الشاشة إلى حقل داخل root ويفعّل الكتابة فيه. */
export function focusIn(root, selector) {
  const target = root.querySelector(selector);
  if (!target) return;
  target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  setTimeout(() => target.focus({ preventScroll: true }), 280);
}
