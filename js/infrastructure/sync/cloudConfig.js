// إعداد الاتصال بالخادم (Google Apps Script ← Google Sheets). يضعه المبرمج هنا فقط: لا توجد أي شاشة في النظام تعرضه أو تغيّره.
//  • CLOUD_URL: رابط تطبيق الويب (ينتهي بـ /exec). اتركه فارغاً لتشغيل النظام محلياً فقط (للتطوير والاختبار).
//  • ACCESS_KEY: يلزم فقط إن فعّلت REQUIRE_LOGIN = true في Code.gs ثم أردت دخولاً تلقائياً. اتركه فارغاً: الخادم الحالي مفتوح
//    (REQUIRE_LOGIN = false) فيفتح النظام مباشرة بلا أي نافذة. إن فُعّلت كلمة المرور وتُرك المفتاح فارغاً ظهر مربع كلمة المرور.
const DEPLOYMENT_ID = 'AKfycbx5DVlMPMmyJh2BKPuho6eIYHwiswMuEph02E8JjORO89nlObZrZ_fH6b4y9mXP4Uz08A';
export const CLOUD_URL = `https://script.google.com/macros/s/${DEPLOYMENT_ID}/exec`;
export const ACCESS_KEY = '';

export const cloudEnabled = () => CLOUD_URL.length > 0;
