// سلوك الإطار العام للصفحة: طي القائمة الجانبية، زر البحث السريع، وزر التحصيل.
import { openPalette, initShortcuts } from '../features/quickAccess/quick.js';

const isMobile = () => matchMedia('(max-width:800px)').matches;

function rememberCollapsed(collapsed) {
  try { localStorage.setItem('elwaziri.sidebarCollapsed', collapsed ? '1' : '0'); } catch { /* التخزين غير متاح: لا يهم */ }
}

export function initChrome() {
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
