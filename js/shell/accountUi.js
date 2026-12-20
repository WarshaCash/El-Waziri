// قوائم الحساب والمزامنة: بيانات المستخدم، تغيير كلمة المرور، تسجيل الخروج، والعمليات المنتظرة/المرفوضة.
import { el } from '../core/dom.js';
import { openModal, closeModal, toast } from '../ui/ui.js';
import { confirmDialog, alertDialog } from '../ui/dialog.js';
import { currentUser, ROLE_LABEL } from './access.js';
import { changeMyPassword, logout, getCloudState, refreshNow, listSyncQueues, retryRejected, dropRejected } from '../infrastructure/sync/cloudStore.js';

const fmtTime = (iso) => { try { return new Date(iso).toLocaleString('ar-EG', { hour12: true }); } catch { return ''; } };

/** نموذج تغيير كلمة المرور. oldPassword معروفة (بعد دخول بمؤقتة) فلا تُسأل ثانية. يعيد Promise يُحلّ بعد نجاح التغيير. */
export function passwordForm({ oldPassword = null, onDone, cancellable = true } = {}) {
  const old = el('input', { type: 'password', autocomplete: 'current-password', placeholder: 'كلمة المرور الحالية', required: true });
  const next = el('input', { type: 'password', autocomplete: 'new-password', placeholder: 'كلمة المرور الجديدة (10 أحرف على الأقل)', required: true });
  const again = el('input', { type: 'password', autocomplete: 'new-password', placeholder: 'أعد كتابة الجديدة', required: true });
  const problem = el('p', { className: 'err', role: 'alert' });
  const submit = el('button', { className: 'btn', type: 'submit', textContent: 'حفظ كلمة المرور' });
  const form = el('form', { className: 'gate-form' }, ...(oldPassword === null ? [old] : []), next, again, problem, submit);
  form.onsubmit = async (event) => {
    event.preventDefault();
    problem.textContent = '';
    if (next.value !== again.value) { problem.textContent = 'كلمتا المرور الجديدتان غير متطابقتين'; return; }
    submit.disabled = true;
    submit.textContent = 'جارٍ الحفظ…';
    try {
      await changeMyPassword(oldPassword ?? old.value, next.value);
      await onDone?.();
    } catch (error) {
      problem.textContent = error.message;
      submit.disabled = false;
      submit.textContent = 'حفظ كلمة المرور';
    }
  };
  return { form, focus: () => (oldPassword === null ? old : next).focus(), cancellable };
}

function openChangePassword() {
  const pf = passwordForm({ onDone: () => { closeModal(); toast('تم تغيير كلمة المرور. أُنهيت جلسات حسابك على الأجهزة الأخرى.'); } });
  openModal('تغيير كلمة المرور', el('div', { className: 'modal-body' }, pf.form));
  pf.focus();
}

async function doLogout() {
  const { pending, rejected } = getCloudState();
  const waiting = pending + rejected;
  const message = waiting
    ? `يوجد ${waiting} تغيير لم يُرسل بعد. ستبقى محفوظة على هذا الجهاز ولن تُرسل إلا بتسجيل الدخول بحسابك نفسه.\nتسجيل الخروج الآن؟`
    : 'تسجيل الخروج من هذا الجهاز؟ ستُمسح بيانات العمل المحلية منه ويلزم اتصال لتسجيل الدخول مرة أخرى.';
  if (!(await confirmDialog({ title: 'تسجيل الخروج', message, confirmText: 'تسجيل الخروج' }))) return;
  const result = await logout();
  if (!result.serverNotified) {
    await alertDialog({ title: 'تعذّر إبلاغ الخادم', message: 'لا يوجد اتصال، فجلسة هذا الجهاز ستبقى فعّالة على الخادم حتى تنتهي (خمول 24 ساعة) أو يُنهيها المالك. أُغلقت على هذا الجهاز.' });
  }
  location.reload();
}

export function openAccountMenu() {
  const user = currentUser();
  if (!user) return;
  const row = (text, onclick, light = true) => el('button', { className: light ? 'btn light' : 'btn', type: 'button', textContent: text, onclick });
  const body = el('div', { className: 'modal-body account-menu' },
    el('p', {}, el('strong', { textContent: user.displayName || user.username }), ' ', el('span', { className: 'role-badge', textContent: ROLE_LABEL[user.role] || user.role })),
    el('p', { className: 'gate-sub', textContent: `اسم المستخدم: ${user.username}` }),
    row('تغيير كلمة المرور', () => { closeModal(); openChangePassword(); }),
    row('حالة المزامنة والعمليات المعلّقة', () => { closeModal(); openSyncPanel(); }),
    row('تسجيل الخروج', () => { closeModal(); doLogout(); }, false));
  openModal('حسابي', body);
}

export async function openSyncPanel() {
  const body = el('div', { className: 'modal-body sync-panel' });
  const box = openModal('حالة المزامنة', body, { wide: true });
  const paint = async () => {
    const state = getCloudState();
    const { pending, rejected } = await listSyncQueues();
    const status = { online: 'متصل', offline: 'بلا اتصال', error: 'تعذّرت المزامنة' }[state.status] || '';
    body.replaceChildren(
      el('p', {}, `الحالة: ${status}`, state.lastSyncAt ? ` · آخر مزامنة ${fmtTime(state.lastSyncAt)}` : ''),
      ...(state.error ? [el('p', { className: 'err', textContent: state.error })] : []),
      el('h4', { textContent: `بانتظار الإرسال (${pending.length})` }),
      pending.length
        ? el('ul', { className: 'sync-list' }, ...pending.map((p) => el('li', {}, el('span', { textContent: p.summary }), el('small', { textContent: fmtTime(p.at) }))))
        : el('p', { className: 'gate-sub', textContent: 'لا توجد عمليات معلّقة.' }),
      el('h4', { textContent: `مرفوضة من الخادم (${rejected.length})` }),
      rejected.length
        ? el('ul', { className: 'sync-list' }, ...rejected.map((r) => el('li', {},
          el('span', { textContent: r.summary }), el('small', { className: 'err', textContent: r.reason || '' }), el('small', { textContent: fmtTime(r.rejectedAt) }),
          el('span', { className: 'acts' },
            el('button', { className: 'btn light', type: 'button', textContent: 'إعادة المحاولة', onclick: async () => { await retryRejected(r.id); await paint(); } }),
            el('button', { className: 'btn danger', type: 'button', textContent: 'حذف نهائي', onclick: async () => {
              if (await confirmDialog({ title: 'حذف عملية مرفوضة', message: 'ستُحذف هذه العملية من هذا الجهاز نهائياً ولا يمكن استرجاعها.', confirmText: 'حذف', danger: true })) { await dropRejected(r.id); await paint(); }
            } })))))
        : el('p', { className: 'gate-sub', textContent: 'لا توجد عمليات مرفوضة.' }),
      el('button', { className: 'btn', type: 'button', textContent: 'مزامنة الآن', onclick: async () => { await refreshNow({ background: true }); await paint(); } }));
  };
  await paint();
  return box;
}
