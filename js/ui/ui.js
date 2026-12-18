import { el } from '../core/dom.js';
let layer = null, prevFocus = null;
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),'
  + '[tabindex]:not([tabindex="-1"])';
const onKey = e => {
  if (e.key === 'Escape') { closeModal(); return; }
  if (e.key !== 'Tab' || !layer) return;
  const nodes = [...layer.querySelectorAll(FOCUSABLE)].filter(n => !n.hidden && n.offsetParent !== null);
  if (!nodes.length) return;
  const first = nodes[0], last = nodes[nodes.length - 1];
  if (!layer.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
};
export const isModalOpen = () => !!layer;
export function closeModal() {
  if (!layer) return;
  layer.remove(); layer = null;
  document.removeEventListener('keydown', onKey);
  prevFocus?.focus?.();
}
/** نافذة منبثقة: Esc أو النقر خارجها يغلقها، والتركيز محصور داخلها ويعود لما كان عليه عند الإغلاق. */
export function openModal(title, content, { wide = false } = {}) {
  closeModal(); prevFocus = document.activeElement;
  const heading = el('h3', { textContent: title, id: 'modal-title' });
  const x = el('button', { className: 'x', type: 'button', textContent: '×', title: 'إغلاق (Esc)', onclick: closeModal });
  const box = el('div', { className: 'modal' + (wide ? ' wide' : '') }, el('div', { className: 'modal-head' }, heading, x), content);
  box.querySelector('.x').setAttribute('aria-label', 'إغلاق');
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'modal-title');
  layer = el('div', { className: 'modal-layer no-print', onmousedown: e => { if (e.target === layer) closeModal(); } }, box);
  document.body.append(layer); document.addEventListener('keydown', onKey);
  // التركيز على أول حقل إدخال إن وُجد (وإلا زر الإغلاق) ما لم تكن الشاشة قد ركّزت عنصراً بنفسها
  setTimeout(() => {
    if (layer && !layer.contains(document.activeElement)) (layer.querySelector('input,select,textarea') || x).focus();
  }, 0);
  return box;
}
let currentToast = null;
/** إشعار قصير أسفل الشاشة (يُقرأ لقارئ الشاشة). actionText/onAction يضيفان زراً داخل الإشعار (مثل «تراجع»). */
export function toast(msg, { actionText, onAction, ms } = {}) {
  currentToast?.close();
  const node = el('div', { className: 'toast no-print' }, el('span', { textContent: msg }));
  node.setAttribute('role', 'status');
  node.setAttribute('aria-live', 'polite');
  let closed = false, timer;
  const close = () => {
    if (closed) return;
    closed = true; clearTimeout(timer);
    node.classList.remove('show'); setTimeout(() => node.remove(), 300);
    if (currentToast?.node === node) currentToast = null;
  };
  const run = async () => { close(); await onAction?.(); };
  if (actionText) node.append(el('button', { type: 'button', className: 'toast-act', textContent: actionText, onclick: run }));
  document.body.append(node);
  setTimeout(() => node.classList.add('show'), 10);
  timer = setTimeout(close, ms ?? (actionText ? 9000 : 3800));
  currentToast = { node, close };
}
/** إشعار بنتيجة عملية مع زر «تراجع» يستدعي onUndo (بديل سؤال التأكيد قبل الحذف). */
export function toastUndo(message, onUndo) {
  toast(message, {
    actionText: 'تراجع',
    onAction: async () => { try { await onUndo(); toast('تم التراجع ✓'); } catch (e) { toast(`تعذّر التراجع: ${e.message}`); } },
  });
}
export function icon(d) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d); s.append(p); return s; }
