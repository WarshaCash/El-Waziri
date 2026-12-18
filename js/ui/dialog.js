// حوارات التأكيد والإدخال والتنبيه بتصميم النظام (بديل confirm/prompt/alert الأصلية للمتصفح).
// كل دالة تعيد Promise: confirmDialog → true|false، promptDialog → نص|null، alertDialog → undefined.
// مفاتيح: Esc = إلغاء، Enter = تأكيد، Tab محصور داخل الحوار، والتركيز يعود لما كان عليه عند الإغلاق.
import { el } from '../core/dom.js';

const STAY = Symbol('stay');   // يعيدها run() ليبقى الحوار مفتوحاً (مثلاً عند فشل التحقق)
let seq = 0;
let chain = Promise.resolve();   // حوار واحد في كل مرة: الباقي ينتظر دوره

const FOCUSABLE = 'button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),'
  + '[href],[tabindex]:not([tabindex="-1"])';

/** نص متعدد الأسطر → فقرات (textContent فقط: لا يُفسَّر أي HTML). */
const paragraphs = (message) => String(message ?? '').split('\n')
  .filter((line) => line.trim()).map((line) => el('p', { textContent: line }));

function show({ title, message, danger = false, role = 'dialog', field = null, actions, focus }) {
  return new Promise((resolve) => {
    const id = `dlg${++seq}`;
    const previous = document.activeElement;
    let layer;
    const done = (value) => {
      document.removeEventListener('keydown', onKey, true);
      layer.remove();
      document.documentElement.classList.remove('dlg-open');
      if (previous?.isConnected) previous.focus?.();
      resolve(value);
    };
    const buttons = actions.map((action) => el('button', {
      type: 'button',
      className: `btn${action.primary ? (danger ? ' danger' : '') : ' light'}`,
      textContent: action.text,
      onclick: () => { const value = action.run(); if (value !== STAY) done(value); },
    }));
    const primary = buttons[actions.findIndex((a) => a.primary)];
    const box = el('div', { className: `dlg${danger ? ' danger' : ''}`, id },
      el('div', { className: 'dlg-head' }, el('h3', { id: `${id}-t`, textContent: title })),
      el('div', { className: 'dlg-body', id: `${id}-d` }, ...paragraphs(message), ...(field ? [field.node] : [])),
      el('div', { className: 'dlg-foot' }, ...buttons));
    box.setAttribute('role', role);
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', `${id}-t`);
    box.setAttribute('aria-describedby', `${id}-d`);
    layer = el('div', { className: 'dlg-layer no-print', onmousedown: (e) => { if (e.target === layer) cancelOut(); } }, box);

    const cancelOut = () => { const cancel = actions.find((a) => a.cancel); done(cancel ? cancel.run() : undefined); };

    function onKey(e) {
      if (e.key === 'Tab') e.stopPropagation();   // لا يلتقطه حابس التركيز الخاص بنافذة تحته
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelOut(); return; }
      const onControl = e.target.tagName === 'BUTTON' || e.target.tagName === 'TEXTAREA';
      if (e.key === 'Enter' && !onControl) { e.preventDefault(); e.stopPropagation(); primary.click(); return; }
      if (e.key !== 'Tab') return;
      const nodes = [...box.querySelectorAll(FOCUSABLE)];
      if (!nodes.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    document.addEventListener('keydown', onKey, true);
    document.documentElement.classList.add('dlg-open');
    document.body.append(layer);
    (focus === 'field' ? field.input : focus === 'cancel' ? buttons[actions.findIndex((a) => a.cancel)] : primary)?.focus();
  });
}

const queued = (task) => { const result = chain.then(task); chain = result.catch(() => {}); return result; };

/** تأكيد: true عند الموافقة، false عند الإلغاء/Esc/النقر خارج الحوار. التركيز الافتراضي على «إلغاء» في العمليات الخطرة. */
export function confirmDialog({ title = 'تأكيد', message, confirmText = 'تأكيد', cancelText = 'إلغاء', danger = false } = {}) {
  return queued(() => show({
    title, message, danger, role: danger ? 'alertdialog' : 'dialog', focus: danger ? 'cancel' : 'primary',
    actions: [{ text: confirmText, primary: true, run: () => true }, { text: cancelText, cancel: true, run: () => false }],
  }));
}

/** إدخال نص: يعيد النص المكتوب أو null عند الإلغاء. required يمنع الفراغ برسالة داخل الحوار. */
export function promptDialog({
  title = 'إدخال', message = '', label = '', value = '', placeholder = '', required = false,
  confirmText = 'موافق', cancelText = 'إلغاء', danger = false,
} = {}) {
  return queued(() => {
    const input = el('input', { value, placeholder, autocomplete: 'off', maxLength: 300 });
    const error = el('div', { className: 'err dlg-err', role: 'alert' });
    const node = el('label', { className: 'f dlg-field' }, label ? `${label} ` : '', input, error);
    return show({
      title, message, danger, field: { node, input }, focus: 'field',
      actions: [
        { text: confirmText, primary: true, run: () => {
          const text = input.value.trim();
          if (required && !text) { error.textContent = 'هذا الحقل مطلوب'; input.focus(); return STAY; }
          return text;
        } },
        { text: cancelText, cancel: true, run: () => null },
      ],
    });
  });
}

/** تنبيه بزر واحد. */
export function alertDialog({ title = 'تنبيه', message, buttonText = 'حسناً' } = {}) {
  return queued(() => show({
    title, message, role: 'alertdialog', focus: 'primary',
    actions: [{ text: buttonText, primary: true, cancel: true, run: () => undefined }],
  }));
}
