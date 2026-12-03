// إعداد الاتصال بالخادم (Google Apps Script ← Google Sheets). يضعه المبرمج هنا فقط: لا توجد أي شاشة في النظام تعرضه أو تغيّره.
//  • CLOUD_URL: رابط تطبيق الويب (ينتهي بـ /exec). اتركه فارغاً لتشغيل النظام محلياً فقط (للتطوير والاختبار).
//  • ACCESS_KEY: كلمة مرور الدخول التي ضبطتها في Google Sheets (دالة setup). إن وُضعت هنا دخل النظام تلقائياً بلا أي شاشة للمستخدم.
//    تنبيه أمان: الصفحة علنية على GitHub Pages، فأي مفتاح هنا يمكن لمن يفتح مصدر الصفحة قراءته. اتركه فارغاً إن أردت أن يكتب
//    المستخدم كلمة المرور بنفسه عند أول دخول على كل جهاز (تُحفظ جلسته 30 يوماً).
const DEPLOYMENT_ID = 'AKfycbx5DVlMPMmyJh2BKPuho6eIYHwiswMuEph02E8JjORO89nlObZrZ_fH6b4y9mXP4Uz08A';
export const CLOUD_URL = `https://script.google.com/macros/s/${DEPLOYMENT_ID}/exec`;
export const ACCESS_KEY = '';

export const cloudEnabled = () => CLOUD_URL.length > 0;
