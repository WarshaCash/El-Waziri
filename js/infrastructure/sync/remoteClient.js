// الاتصال بتطبيق ويب Apps Script. الطلب نصّي (text/plain) حتى لا يحتاج المتصفح طلب CORS تمهيدي، والرد JSON دائماً.
// كل محاولة إرسال تحمل وقتاً ورقماً عشوائياً جديدين (يرفض الخادم أي طلب مكرر) ومعرّف الجهاز؛ أما طلبات الكتابة فلها مفتاح عملية (opKey)
// ثابت بين المحاولات فلا تتكرر العملية إن وصل الطلب الأول فعلاً. أي فشل في الشبكة يُعاد مرتين تلقائياً.
import { CLOUD_URL } from './cloudConfig.js';
import { loadSession, deviceId, deviceLabel, deviceClass } from './session.js';

const TIMEOUT_MS = 60000;
const RETRIES = 2;
const BACKOFF_MS = 700;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

// فرق ساعة هذا الجهاز عن ساعة الخادم (يُحدَّث من كل رد) كي لا يُرفض الطلب بسبب ساعة غير مضبوطة
let clockOffset = 0;
const serverNow = () => Date.now() + clockOffset;

export class RemoteError extends Error {
  constructor(message, code = 'ERROR', details = {}) {
    super(message);
    this.code = code;
    Object.assign(this, details);
  }
}

function friendly(error) {
  if (error?.name === 'AbortError') return new RemoteError('انتهت مهلة الاتصال بالخادم', 'NETWORK');
  if (error instanceof TypeError) return new RemoteError('لا يوجد اتصال بالإنترنت أو تعذّر الوصول إلى الخادم', 'NETWORK');
  return error;
}

async function readReply(response) {
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch {
    throw new RemoteError('رد غير متوقع من الخادم، حاول مرة أخرى أو راجع المبرمج', 'BAD_REPLY');
  }
  if (typeof data?.now === 'number') clockOffset = data.now - Date.now();
  if (!data.ok) {
    const { error, code, ids, reason, blockedDevice, retryAfter } = data;
    throw new RemoteError(error || 'رفض الخادم الطلب', code, { ids, reason, blockedDevice, retryAfter });
  }
  return data;
}

async function attempt(body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(CLOUD_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: controller.signal,
    });
    return await readReply(response);
  } catch (error) {
    throw friendly(error);
  } finally {
    clearTimeout(timer);
  }
}

const envelope = (action, payload, withSession) => ({
  ...payload, action, deviceId: deviceId(), ts: serverNow(), nonce: nonce(), ...(withSession ? { session: loadSession() } : {}),
});

/** ينفّذ إجراءً على الخادم بالجلسة الحالية. يرمي RemoteError برسالة عربية وكود: NETWORK | SESSION | CONFLICT | FORBIDDEN | AUTH | LOCKED ... */
export async function callRemote(action, payload = {}) {
  if (navigator.onLine === false) throw new RemoteError('لا يوجد اتصال بالإنترنت', 'NETWORK');
  let last;
  let skewRetried = false;
  for (let tries = 0; tries <= RETRIES; tries++) {
    try {
      return await attempt(envelope(action, payload, true));
    } catch (error) {
      last = error;
      if (error.code === 'CLOCK_SKEW' && !skewRetried) { skewRetried = true; tries--; continue; }   // الفرق صار معروفاً من رد الخادم: إعادة فورية
      if (error.code !== 'NETWORK' || tries === RETRIES) break;
      await wait(BACKOFF_MS * (tries + 1));
    }
  }
  throw last;
}

/** تسجيل الدخول: الإجراء العام الوحيد. كلمة المرور تُرسل مرة واحدة ولا تُحفظ. */
export async function login(username, password) {
  if (navigator.onLine === false) throw new RemoteError('لا يوجد اتصال بالإنترنت: تسجيل الدخول يحتاج اتصالاً', 'NETWORK');
  const send = () => attempt(envelope('login', { username, password, deviceLabel: deviceLabel(), deviceClass: deviceClass() }, false));
  try { return await send(); } catch (error) {
    if (error.code !== 'CLOCK_SKEW') throw error;
    return send();
  }
}
