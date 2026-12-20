// التوجيه بالـ hash وبناء القائمة الجانبية. لا يعرف أي ميزة بالاسم: الميزات تسجّل نفسها عبر registerFeatures().
//
// وصف الميزة (feature descriptor):
//   routes: [{ path, title, render(view, params), navPath? }]   navPath = العنصر الذي يُضاء في القائمة لهذا المسار
//   nav:    [{ id, label, path, icon, order, sub?: [{ label, path, order? }] }]   عناصر القائمة الرئيسية
//   navSub: [{ parent, label, path, order }]   روابط فرعية تضيفها الميزة داخل مجموعة تملكها ميزة أخرى
//   onStart(): خطاف اختياري يُستدعى مرة عند بدء التطبيق
import { canOpen, homePath } from './access.js';

const routes = new Map();
const navGroups = [];

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

/** تسجيل مسار واحد. */
const route = (path, title, render, navPath = path) => routes.set(path, { title, render, navPath });

/** تسجيل ميزات كاملة: مساراتها وعناصر قائمتها. يُستدعى مرة واحدة عند البدء. */
export function registerFeatures(features) {
  for (const feature of features) {
    (feature.routes || []).forEach((r) => route(r.path, r.title, r.render, r.navPath));
    (feature.nav || []).forEach((group) => navGroups.push({ ...group, sub: [...(group.sub || [])] }));
  }
  for (const feature of features) {
    for (const { parent, ...link } of feature.navSub || []) {
      const group = navGroups.find((g) => g.id === parent);
      if (!group) throw new Error(`مجموعة القائمة «${parent}» غير موجودة`);
      group.sub.push(link);
    }
  }
  navGroups.sort(byOrder);
}

const svg = (d) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'ic');
  const p = document.createElementNS(s.namespaceURI, 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
};

function link(href, text, icon) {
  const a = document.createElement('a');
  a.href = '#' + href;
  a.dataset.path = href;
  a.title = text;
  if (icon) a.append(svg(icon));
  const label = document.createElement('span');
  label.className = 'label';
  label.textContent = text;
  a.append(label);
  return a;
}

export function buildNav(container) {
  for (const group of navGroups) {
    if (!canOpen(group.path)) continue;
    const item = document.createElement('div');
    item.className = 'nav-item';
    item.append(link(group.path, group.label, group.icon));
    if (group.sub.length) {
      const sub = document.createElement('div');
      sub.className = 'sub';
      group.sub.sort(byOrder).filter((s) => canOpen(s.path)).forEach((s) => sub.append(link(s.path, s.label)));
      item.append(sub);
    }
    container.append(item);
  }
}

function markActive(navPath) {
  document.querySelectorAll('#nav a').forEach((a) => {
    const on = a.dataset.path === navPath;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('open', !!n.querySelector('a.active')));
}

const notFound = { title: 'غير موجود', render: (v) => { v.textContent = 'الصفحة غير موجودة.'; } };

async function renderCurrent() {
  const [path, query] = (location.hash.slice(1) || '/').split('?');
  if (!canOpen(path)) {
    if (path === '/') { location.replace('#' + homePath()); return; }
    document.getElementById('title').textContent = 'غير مصرّح';
    const view = document.getElementById('view');
    view.replaceChildren();
    const p = document.createElement('p');
    p.className = 'err';
    p.textContent = 'ليست لديك صلاحية لفتح هذه الشاشة.';
    view.append(p);
    return;
  }
  const found = routes.get(path) || notFound;
  markActive(found.navPath || path);
  document.getElementById('title').textContent = found.title;
  const view = document.getElementById('view');
  view.replaceChildren();
  view.classList.add('loading');
  view.setAttribute('aria-busy', 'true');
  try {
    await found.render(view, new URLSearchParams(query || ''));
  } catch (error) {
    const p = document.createElement('p');
    p.className = 'err';
    p.textContent = error.message;
    view.append(p);
  } finally {
    view.classList.remove('loading');
    view.removeAttribute('aria-busy');
  }
  document.body.classList.remove('open');
}

let running = Promise.resolve();
let latest = 0;

/** تنقّل بالتسلسل: لا يبدأ عرض جديد قبل انتهاء الحالي (فلا تختلط شاشتان)، وإن تلاحقت الطلبات يُعرض الأخير فقط. */
export function navigate() {
  const mine = ++latest;
  running = running.then(() => (mine === latest ? renderCurrent() : undefined));
  return running;
}
