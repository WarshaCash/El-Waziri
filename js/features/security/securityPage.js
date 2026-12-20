// شاشة المالك: المستخدمون (إنشاء، دور، تعطيل، إعادة ضبط كلمة المرور)، الجلسات الفعّالة (إنهاء)، وسجل الأمان.
// كلها تستدعي الخادم الذي يتحقق من أن المستدعي «مالك» في كل طلب؛ إخفاء الشاشة عن غير المالك راحة فقط.
import { el } from '../../core/dom.js';
import { toast } from '../../ui/ui.js';
import { confirmDialog, alertDialog, promptDialog } from '../../ui/dialog.js';
import { adminCall } from '../../infrastructure/sync/cloudStore.js';
import { ROLE_LABEL } from '../../shell/access.js';

const ROLES = ['owner', 'manager', 'accountant', 'employee'];
const STATE_LABEL = { active: 'فعّالة', revoked: 'مُنهاة', expired: 'منتهية' };
const REASON_LABEL = {
  logout: 'خروج', admin: 'أنهاها المالك', expired: 'انتهت', idle: 'خمول', password_changed: 'تغيير كلمة المرور', password_reset: 'إعادة ضبط كلمة المرور',
  role_changed: 'تغيير الدور', user_disabled: 'تعطيل الحساب', relogin_same_device: 'دخول جديد من الجهاز نفسه', emergency: 'طوارئ',
};
const OP_LABEL = {
  LOGIN_SUCCESS: 'دخول ناجح', LOGIN_FAILED: 'دخول فاشل', LOGIN_REJECTED: 'دخول مرفوض', LOGIN_BLOCKED_ACTIVE_DEVICE: 'دخول مرفوض: حساب نشط على جهاز آخر',
  LOGOUT: 'خروج', SESSION_EXPIRED: 'انتهاء جلسة', SESSION_REVOKED: 'إنهاء جلسة', SESSION_REJECTED: 'جلسة مرفوضة', PASSWORD_CHANGED: 'تغيير كلمة المرور',
  PASSWORD_CHANGE_FAILED: 'فشل تغيير كلمة المرور', PASSWORD_RESET: 'إعادة ضبط كلمة المرور', USER_CREATED: 'إنشاء مستخدم', USER_DISABLED: 'تعطيل مستخدم',
  USER_ENABLED: 'تفعيل مستخدم', USER_UPDATED: 'تعديل مستخدم', PERMISSION_CHANGED: 'تغيير صلاحية', UNAUTHORIZED_REQUEST: 'طلب غير مصرّح',
  UNAUTHORIZED_OPERATION: 'عملية بيانات غير مصرّحة', ACCOUNT_LOCKED: 'قفل حساب', REPLAY_REJECTED: 'طلب مكرر مرفوض', DATA_RESET: 'مسح البيانات (استعادة)',
  SCHEMA_UPDATE: 'تحديث المخطط', BAD_ACTION: 'إجراء غير معروف', BAD_REQUEST: 'طلب مشوّه', REQUEST_REJECTED: 'طلب مرفوض',
};
const fmt = (ms) => (ms ? new Date(Number(ms)).toLocaleString('ar-EG', { hour12: true }) : '—');
const fmtIso = (iso) => { try { return new Date(iso).toLocaleString('ar-EG', { hour12: true }); } catch { return iso; } };

const fail = (title) => (error) => alertDialog({ title, message: error.message });
const th = (...names) => el('thead', {}, el('tr', {}, ...names.map((n) => el('th', { textContent: n }))));
const small = (text, onclick, cls = 'btn light') => el('button', { className: cls, type: 'button', textContent: text, onclick });

function roleSelect(value, onchange) {
  const select = el('select', { onchange: () => onchange(select.value) });
  ROLES.forEach((r) => select.append(el('option', { value: r, textContent: ROLE_LABEL[r], selected: r === value })));
  return select;
}

function newUserCard(reload) {
  const username = el('input', { placeholder: 'اسم المستخدم (إنجليزي صغير أو بريد)', autocomplete: 'off', autocapitalize: 'none', maxLength: 64 });
  const display = el('input', { placeholder: 'الاسم الظاهر', autocomplete: 'off', maxLength: 60 });
  const role = roleSelect('employee', () => {});
  const password = el('input', { type: 'password', placeholder: 'كلمة مرور مؤقتة (10 أحرف+)', autocomplete: 'new-password' });
  const add = small('إضافة مستخدم', async () => {
    try {
      await adminCall('createUser', { username: username.value, displayName: display.value, role: role.value, password: password.value });
      toast('تم إنشاء المستخدم. سيُطلب منه تغيير كلمة المرور عند أول دخول.');
      await reload();
    } catch (error) { fail('تعذّر إنشاء المستخدم')(error); }
  }, 'btn');
  return el('div', { className: 'card' }, el('h3', { textContent: 'مستخدم جديد' }), el('div', { className: 'acts' }, username, display, role, password, add));
}

async function usersCard(reload) {
  const { users } = await adminCall('listUsers');
  const body = el('tbody', {});
  for (const u of users) {
    body.append(el('tr', {},
      el('td', { textContent: u.displayName }), el('td', { textContent: u.username, dir: 'ltr' }),
      el('td', {}, roleSelect(u.role, async (value) => {
        if (!(await confirmDialog({ title: 'تغيير الدور', message: `تغيير دور «${u.displayName}» إلى ${ROLE_LABEL[value]}؟ ستُنهى جلساته الحالية.`, confirmText: 'تغيير' }))) return reload();
        try { await adminCall('updateUser', { userId: u.userId, role: value }); toast('تم تغيير الدور'); } catch (error) { await fail('تعذّر التغيير')(error); }
        return reload();
      })),
      el('td', { textContent: u.status === 'active' ? (u.locked ? 'مقفول مؤقتاً' : 'فعّال') : 'معطّل' }),
      el('td', { textContent: fmt(u.lastLoginAt) }), el('td', { textContent: String(u.activeSessions) }),
      el('td', {}, el('div', { className: 'acts' },
        small(u.status === 'active' ? 'تعطيل' : 'تفعيل', async () => {
          try { await adminCall('updateUser', { userId: u.userId, status: u.status === 'active' ? 'disabled' : 'active' }); await reload(); } catch (error) { fail('تعذّر التغيير')(error); }
        }),
        small('إنهاء الجلسات', async () => { try { const r = await adminCall('revokeUserSessions', { userId: u.userId }); toast(`أُنهيت ${r.revoked} جلسة`); await reload(); } catch (error) { fail('تعذّر الإنهاء')(error); } }),
        small('إعادة ضبط كلمة المرور', async () => {
          const value = await promptDialog({ title: 'كلمة مرور مؤقتة جديدة', message: `للمستخدم «${u.displayName}». سيُجبر على تغييرها عند أول دخول.`, label: 'كلمة المرور', required: true });
          if (!value) return;
          try { await adminCall('resetUserPassword', { userId: u.userId, newPassword: value }); toast('تمت إعادة الضبط وأُنهيت جلساته'); await reload(); } catch (error) { fail('تعذّرت إعادة الضبط')(error); }
        })))));
  }
  return el('div', { className: 'card' }, el('h3', { textContent: 'المستخدمون' }),
    el('table', {}, th('الاسم', 'المستخدم', 'الدور', 'الحالة', 'آخر دخول', 'جلسات فعّالة', ''), body));
}

async function sessionsCard(reload) {
  const { sessions } = await adminCall('listSessions', { onlyActive: false });
  const body = el('tbody', {});
  sessions.slice(0, 40).forEach((s) => body.append(el('tr', {},
    el('td', { textContent: s.displayName || s.username }), el('td', { textContent: `${s.deviceClass === 'mobile' ? 'هاتف' : 'كمبيوتر'} · ${s.deviceLabel}` }),
    el('td', { textContent: fmt(s.createdAt) }), el('td', { textContent: fmt(s.lastSeenAt) }),
    el('td', { textContent: STATE_LABEL[s.state] + (s.revokeReason ? ` (${REASON_LABEL[s.revokeReason] || s.revokeReason})` : '') }),
    el('td', {}, s.state === 'active' ? small('إنهاء', async () => {
      if (!(await confirmDialog({ title: 'إنهاء الجلسة', message: `إنهاء جلسة «${s.displayName || s.username}» على «${s.deviceLabel}»؟`, confirmText: 'إنهاء', danger: true }))) return;
      try { await adminCall('revokeSession', { sessionId: s.sessionId }); await reload(); } catch (error) { fail('تعذّر الإنهاء')(error); }
    }, 'btn danger') : ''))));
  return el('div', { className: 'card' }, el('h3', { textContent: 'الجلسات والأجهزة' }),
    el('table', {}, th('المستخدم', 'الجهاز', 'بدأت', 'آخر نشاط', 'الحالة', ''), body));
}

async function logCard() {
  const { entries } = await adminCall('securityLog', { limit: 100 });
  const body = el('tbody', {});
  entries.forEach((e) => body.append(el('tr', {},
    el('td', { textContent: fmtIso(e.time) }), el('td', { textContent: e.username || '—' }),
    el('td', { textContent: OP_LABEL[e.operation] || e.operation }), el('td', { textContent: e.result === 'ok' ? 'نجح' : e.result === 'denied' ? 'رُفض' : e.result }),
    el('td', { className: 'log-details', dir: 'ltr', textContent: e.details === '{}' ? '' : e.details }))));
  return el('div', { className: 'card' }, el('h3', { textContent: 'سجل الأمان (آخر 100 حدث)' }),
    el('table', {}, th('الوقت', 'المستخدم', 'الحدث', 'النتيجة', 'تفاصيل'), body));
}

export async function renderSecurity(view) {
  const draw = async () => {
    const nodes = [newUserCard(draw), await usersCard(draw), await sessionsCard(draw), await logCard()];
    view.replaceChildren(...nodes);
  };
  await draw();
}
