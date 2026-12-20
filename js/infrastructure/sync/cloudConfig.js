// إعداد الاتصال بالخادم (Google Apps Script ← Google Sheets). يضعه المبرمج هنا فقط: لا توجد أي شاشة في النظام تعرضه أو تغيّره.
//  • CLOUD_URL: رابط تطبيق الويب (ينتهي بـ /exec). لا يعمل النظام بدونه: الدخول إجباري ويُفرض على الخادم نفسه.
//  • لا يوجد هنا أي مفتاح أو كلمة مرور: أي سر داخل ملف جافاسكربت منشور على GitHub Pages مكشوف لكل من يفتح الموقع،
//    فالمصادقة كلها (مستخدمون، كلمات مرور مُجزّأة، جلسات، صلاحيات) داخل Code.gs على الخادم.
const DEPLOYMENT_ID = 'AKfycbx5DVlMPMmyJh2BKPuho6eIYHwiswMuEph02E8JjORO89nlObZrZ_fH6b4y9mXP4Uz08A';
export const CLOUD_URL = `https://script.google.com/macros/s/${DEPLOYMENT_ID}/exec`;

export const cloudEnabled = () => CLOUD_URL.length > 0;
