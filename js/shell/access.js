// صلاحيات العرض في الواجهة: إخفاء الشاشات التي لا يحتاجها الدور. هذه راحة للمستخدم فقط وليست حماية:
// الحماية الفعلية على الخادم (Code.gs) الذي يفحص دور المستخدم في كل طلب، ولا يتأثر بأي شيء يُعدَّل هنا أو في المتصفح.
import { getUser } from '../infrastructure/sync/session.js';

export const ROLE_LABEL = { owner: 'المالك', manager: 'مدير', accountant: 'محاسب', employee: 'موظف' };

const FINANCE = ['owner', 'manager', 'accountant'];
const ROUTE_ROLES = {
  '/': FINANCE, '/accounts': FINANCE, '/statement': FINANCE, '/treasury': FINANCE, '/reports': FINANCE,
  '/merchants': FINANCE, '/expenses': FINANCE, '/settings': ['owner', 'manager'], '/security': ['owner'],
};

export const currentUser = () => getUser();
export const currentRole = () => getUser()?.role ?? null;

export const canOpen = (path) => {
  const roles = ROUTE_ROLES[path];
  return !roles || roles.includes(currentRole());
};

/** الشاشة الأولى بعد الدخول: الموظف لا يملك لوحة مالية فيبدأ من الفواتير. */
export const homePath = () => (canOpen('/') ? '/' : '/invoices');
