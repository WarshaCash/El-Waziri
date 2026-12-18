// سلوك الإطار العام للصفحة: طي القائمة الجانبية، زر البحث السريع، وزر التحصيل.
import { initMoneyInputs } from '../ui/moneyInput.js';
import { alertDialog } from '../ui/dialog.js';
import { openPalette, initShortcuts } from '../features/quickAccess/quick.js';

const isMobile = () => matchMedia('(max-width:800px)').matches;

function rememberCollapsed(collapsed) {
  try { localStorage.setItem('elwaziri.sidebarCollapsed', collapsed ? '1' : '0'); } catch { /* التخزين غير متاح: لا يهم */ }
}

/** إخفاء الشعار إن تعذّر تحميله (بدل معالج مضمّن في الصفحة لا تسمح به سياسة الأمان). */
function hideBrokenLogo() {
  const logo = document.querySelector('.brand-logo');
  if (!logo) return;
  const hide = () => { logo.style.display = 'none'; };
  logo.addEventListener('error', hide);
  if (logo.complete && logo.naturalWidth === 0) hide();
}

/** تنبيهات الطبقات الدنيا (مثل قاعدة البيانات) تُعرض بحوار النظام بدل alert الأصلية. */
function listenForNotices() {
  addEventListener('app:notice', (e) => { e.preventDefault(); alertDialog({ message: e.detail.message }); });
}

const THEME_KEY = 'wz-theme';
const MOON = 'M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z';
const SUN = 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6L4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4'
  + 'M19.8 4.2l-1.4 1.4M12 7a5 5 0 100 10 5 5 0 000-10z';

/** زر الوضع الليلي: يتبع وضع النظام افتراضياً، وضغطه يثبّت اختياراً يدوياً يُحفظ على هذا الجهاز. */
function initTheme() {
  const button = document.getElementById('theme');
  if (!button) return;
  const media = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : media.matches);
  const paint = () => {
    const dark = isDark();
    const label = dark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الليلي';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(dark));
    button.querySelector('path').setAttribute('d', dark ? SUN : MOON);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#071F38' : '#0B2A4A');
  };
  button.addEventListener('click', () => {
    const next = isDark() ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch { /* التخزين غير متاح: يبقى الاختيار لهذه الجلسة فقط */ }
    paint();
  });
  media.addEventListener?.('change', paint);
  paint();
}

export function initChrome() {
  hideBrokenLogo();
  listenForNotices();
  initMoneyInputs();
  initTheme();
  const body = document.body;
  const saved = (() => { try { return localStorage.getItem('elwaziri.sidebarCollapsed'); } catch { return null; } })();
  const tablet = matchMedia('(min-width:801px) and (max-width:1100px)').matches;
  if (saved === '1' || (saved === null && tablet)) body.classList.add('collapsed');
  document.getElementById('toggle').onclick = () => {
    if (isMobile()) return body.classList.toggle('open');
    rememberCollapsed(body.classList.toggle('collapsed'));
  };
  document.getElementById('shade').onclick = () => body.classList.remove('open');
  document.getElementById('gsearch').onclick = () => openPalette();
  document.getElementById('qcollect').onclick = () => openPalette('collect');
  initShortcuts();
}
