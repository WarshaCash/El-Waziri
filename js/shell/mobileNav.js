// الملاحة السفلية للهاتف (شكل تطبيق): الرئيسية، الفواتير، زر + مركزي (فاتورة جديدة / تحصيل / عميل)، العملاء، المزيد (القائمة).
import { el } from '../core/dom.js';
import { openPalette } from '../features/quickAccess/quick.js';

const PLUS = 'M12 5v14M5 12h14';
const MORE = 'M4 6h16M4 12h16M4 18h16';

const icon = (path) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'ic');
  const p = document.createElementNS(svg.namespaceURI, 'path');
  p.setAttribute('d', path);
  svg.append(p);
  return svg;
};

const iconOfNav = (path, fallback) => {
  const d = document.querySelector(`#nav a[data-path="${path}"] path`)?.getAttribute('d');
  return icon(d || fallback);
};

function tab(path, label, fallbackIcon) {
  const link = el('a', { className: 'tab', href: '#' + path }, iconOfNav(path, fallbackIcon), el('span', { textContent: label }));
  link.dataset.path = path;
  return link;
}

function quickSheet() {
  const previous = document.activeElement;
  const close = () => { document.removeEventListener('keydown', onKey); layer.remove(); previous?.focus?.(); };
  const onKey = (event) => { if (event.key === 'Escape') close(); };
  const act = (text, run) => el('button', { className: 'qs-item', type: 'button', onclick: () => { close(); run(); } },
    el('b', { textContent: text }));
  const layer = el('div', { className: 'qsheet-layer no-print', onclick: (event) => { if (event.target === layer) close(); } },
    el('div', { className: 'qsheet', role: 'dialog', ariaModal: 'true', ariaLabel: 'إجراء سريع' },
      el('div', { className: 'qs-grip' }),
      act('فاتورة جديدة', () => { location.hash = '#/invoices/new'; }),
      act('تحصيل دفعة', () => openPalette('collect')),
      act('إضافة عميل', () => { location.hash = '#/customers'; }),
      el('button', { className: 'qs-cancel', type: 'button', textContent: 'إغلاق', onclick: close })));
  document.body.append(layer);
  document.addEventListener('keydown', onKey);
  layer.querySelector('.qs-item')?.focus();
}

/** يبني الشريط بعد بناء القائمة الجانبية (يأخذ أيقوناتها) ويضيء التبويب الموافق للصفحة الحالية. */
export function initMobileNav() {
  const bar = el('nav', { id: 'tabbar', className: 'no-print', ariaLabel: 'التنقل السريع' },
    tab('/', 'الرئيسية', 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10'),
    tab('/invoices', 'الفواتير', 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7'),
    el('button', { className: 'tab-fab', type: 'button', ariaLabel: 'إجراء سريع', onclick: quickSheet }, icon(PLUS)),
    tab('/customers', 'العملاء', 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6'),
    el('button', { className: 'tab', type: 'button', onclick: () => document.body.classList.toggle('open') },
      icon(MORE), el('span', { textContent: 'المزيد' })));
  document.body.append(bar);
  const paint = () => requestAnimationFrame(() => {
    const active = document.querySelector('#nav a.active')?.dataset.path;
    bar.querySelectorAll('a.tab').forEach((a) => {
      const on = a.dataset.path === active;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  });
  addEventListener('hashchange', paint);
  paint();
}
