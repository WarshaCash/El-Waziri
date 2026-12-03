// تسجيل عامل الخدمة (يعمل فقط على https أو localhost): يجعل التطبيق يُثبَّت على الهاتف ويفتح بشاشة كاملة.
export function registerPwa() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
