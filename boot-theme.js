// يُحمَّل في <head> قبل الرسم: يطبّق الوضع المحفوظ (فاتح/ليلي) فلا يظهر وميض بالمظهر الخاطئ.
(function () {
  try {
    var theme = localStorage.getItem('wz-theme');
    if (theme === 'dark' || theme === 'light') document.documentElement.setAttribute('data-theme', theme);
  } catch (e) { /* التخزين غير متاح: يُتبع وضع النظام */ }
})();
