// جلسة الدخول على هذا الجهاز. الرمز هنا نسخة للإرسال فقط: الخادم هو من يقرر صلاحيتها في كل طلب (انتهاء، إلغاء، تعطيل المستخدم، تغيير دوره).
// تنبيه صريح: التخزين المحلي في المتصفح لا يحمي من XSS أو من متصفح مخترق أو جهاز مسروق؛ لذلك الرمز قصير العمر وقابل للإلغاء من الخادم،
// وسياسة CSP في index.html تمنع تشغيل أي سكربت خارجي. كلمة المرور نفسها لا تُحفظ في أي مكان أبداً.
const KEY = 'elwaziri.workshop.session';
const DEVICE_KEY = 'elwaziri.workshop.device';

let memory = null;   // نسخة في الذاكرة (تعمل حتى لو منع المتصفح التخزين)

const randomHex = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');

/** معرّف عشوائي ثابت لهذا المتصفح (ليس بصمة جهاز): يربط الجلسة بالجهاز ويستعمله الخادم لقاعدة «حد أقصى 4 أجهزة لكل حساب». */
export function deviceId() {
  try {
    const saved = localStorage.getItem(DEVICE_KEY);
    if (saved && /^[A-Za-z0-9_-]{16,64}$/.test(saved)) return saved;
    const fresh = randomHex(16);
    localStorage.setItem(DEVICE_KEY, fresh);
    return fresh;
  } catch { return (deviceId.volatile ||= randomHex(16)); }
}

/** فئة الجهاز: هاتف أو كمبيوتر (للعرض فقط: لا يحدّد الخادم عدد الأجهزة بالفئة). معلومة يرسلها الجهاز نفسه، وليست حداً أمنياً بذاتها: الحماية الأساسية كلمة المرور. */
export const deviceClass = () => (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent || '')) ? 'mobile' : 'desktop');

/** وصف مقروء للجهاز يظهر للمالك عند مراجعة الجلسات (معلومة مساعدة فقط، لا تُستعمل في القرار). */
export function deviceLabel() {
  const ua = navigator.userAgent || '';
  const os = /Android/i.test(ua) ? 'أندرويد' : /iPhone|iPad|iPod/i.test(ua) ? 'آيفون/آيباد' : /Windows/i.test(ua) ? 'ويندوز' : /Mac OS/i.test(ua) ? 'ماك' : /Linux/i.test(ua) ? 'لينكس' : 'جهاز';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'متصفح';
  const standalone = matchMedia('(display-mode: standalone)').matches ? ' (تطبيق)' : '';
  return `${browser} على ${os}${standalone} · ${deviceId().slice(0, 4)}`.slice(0, 80);
}

function read() {
  if (memory) return memory;
  try { memory = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { memory = null; }
  return memory;
}

/** {session, expires, user} إن كانت الجلسة لم تنتهِ بساعة هذا الجهاز (والخادم هو الحكم النهائي)، وإلا null. */
export function loadAuth() {
  const saved = read();
  return saved && typeof saved.session === 'string' && saved.expires > Date.now() ? saved : null;
}

export const loadSession = () => loadAuth()?.session ?? null;
export const getUser = () => loadAuth()?.user ?? null;

export function saveSession(reply) {
  memory = { session: reply.session, expires: reply.expires, user: reply.user };
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* بلا ذاكرة دائمة: يُطلب الدخول عند كل فتح */ }
}

export function clearSession() {
  memory = null;
  try { localStorage.removeItem(KEY); } catch { /* لا يهم */ }
}
