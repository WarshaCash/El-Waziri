// التحديث التلقائي: الصفحة المفتوحة تقارن رقم إصدارها بـ version.json على الخادم، فإذا نُشر تحديث تُعاد تحميلها وحدها
// دون أن يضغط أحد refresh. لا تُقاطع من يكتب فاتورة أو دفعة: إن كانت الشاشة فيها حقول إدخال أو نافذة مفتوحة تنتظر
// حتى ينتقل لشاشة أخرى (أو يعود للتطبيق)، وتظهر له شريط صغير يخبره.
import { BUILD_ID } from '../infrastructure/assets/buildInfo.js';
import { isModalOpen } from '../ui/ui.js';

const CHECK_MS = 60000;
let pending = false;
let bar = null;

async function latestVersion() {
  try {
    const response = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    return response.ok ? (await response.json()).v : null;
  } catch { return null; } // بلا إنترنت: لا شيء يتغير
}

/** هل الشاشة الحالية قد يكون فيها عمل غير محفوظ؟ (حقول إدخال أو نافذة مفتوحة). */
const isBusy = () => isModalOpen() || !!document.querySelector('#view input:not([type=search]), #view textarea, #view select');

function showBar() {
  if (bar) return;
  bar = Object.assign(document.createElement('div'), {
    className: 'update-bar no-print', textContent: 'يتوفر تحديث جديد للنظام — سيُطبَّق تلقائياً عند انتقالك لشاشة أخرى.',
  });
  document.body.append(bar);
}

function applyIfPossible({ force = false } = {}) {
  if (!pending) return;
  if (force || !isBusy()) location.reload();
  else showBar();
}

async function check() {
  if (pending) return applyIfPossible();
  const version = await latestVersion();
  if (!version || version === BUILD_ID) return;
  pending = true;
  navigator.serviceWorker?.getRegistration().then((reg) => reg?.update()).catch(() => {});
  applyIfPossible();
}

export function startAutoUpdate() {
  if (!location.protocol.startsWith('http')) return;
  setTimeout(check, 4000);
  setInterval(check, CHECK_MS);
  addEventListener('online', check);
  addEventListener('focus', check);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  // الانتقال لشاشة أخرى = لحظة آمنة للتحديث
  addEventListener('hashchange', () => applyIfPossible({ force: true }));
}
