// عامل خدمة: الشبكة أولاً دائماً (فلا تبقى نسخة قديمة من النظام)، والنسخة المخزنة احتياط عند انقطاع الإنترنت.
// عند التثبيت تُخزَّن ملفات التطبيق كلها مسبقاً، فيفتح النظام على الهاتف بلا إنترنت حتى لو أُغلق وأُعيد فتحه.
// لا يلمس طلبات Google أبداً: البيانات تُقرأ وتُكتب عبر النظام نفسه (طابور المزامنة المحلي) لا عبر هذا الملف.
const CACHE = 'wz-shell-v8';
const SHELL = [
  './', 'index.html', 'boot-theme.js', 'manifest.webmanifest', 'css/app.css', 'css/mobile.css', 'css/print.css',
  'js/bundle.js', 'version.json', 'assets/logo.webp', 'assets/watermark.webp', 'assets/pwa/icon-192.png', 'assets/pwa/icon-512.png',
  'assets/pwa/apple-touch-icon.png', 'assets/icons/call.svg', 'assets/icons/whatsapp.svg', 'assets/icons/cash.svg', 'assets/icons/instapay.svg',
];

self.addEventListener('install', (event) => {
  // كل ملف على حدة: غياب ملف واحد لا يُسقط التثبيت كله
  event.waitUntil(caches.open(CACHE)
    .then((cache) => Promise.all(SHELL.map((url) => cache.add(url).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // no-cache: يتحقق من الخادم في كل مرة فلا يبقى ملف قديم من كاش المتصفح (GitHub Pages يخزّن الملفات 10 دقائق)
  event.respondWith(fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' })
    .then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
      }
      return response;
    })
    .catch(async () => (await caches.match(request))
      || (await caches.match(request, { ignoreSearch: true }))
      || (request.mode === 'navigate' ? caches.match('index.html') : undefined)));
});
