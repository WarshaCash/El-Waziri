// عامل خدمة بسيط: الشبكة أولاً دائماً (فلا تبقى نسخة قديمة من النظام)، والنسخة المخزنة احتياط عند ضعف الاتصال.
// لا يلمس طلبات Google أبداً: البيانات تُقرأ وتُكتب عبر النظام نفسه لا عبر هذا الملف.
const CACHE = 'wz-shell-v2';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(fetch(request)
    .then((response) => {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
      return response;
    })
    .catch(() => caches.match(request)));
});
