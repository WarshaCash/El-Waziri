// يُحمَّل في <head> قبل الرسم: يطبّق الوضع المحفوظ (فاتح/ليلي) فلا يظهر وميض بالمظهر الخاطئ.
(function () {
  try {
    var theme = localStorage.getItem('wz-theme');
    if (theme === 'dark' || theme === 'light') document.documentElement.setAttribute('data-theme', theme);
  } catch (e) { /* التخزين غير متاح: يُتبع وضع النظام */ }
})();
// تثبيت العرض كالتطبيقات الأصلية: منع التكبير بالقرص (iOS يتجاهل user-scalable) ومنع التكبير بالنقر المزدوج
(function () {
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) { document.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false }); });
  document.addEventListener('touchmove', function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
})();
