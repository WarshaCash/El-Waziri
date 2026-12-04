// الاتصال بتطبيق ويب Apps Script. الطلب نصّي (text/plain) حتى لا يحتاج المتصفح طلب CORS تمهيدي، والرد JSON دائماً.
// أي فشل في الشبكة يُعاد مرتين تلقائياً؛ وطلبات الكتابة لها مفتاح فريد (opKey) فلا تتكرر العملية إن وصل الطلب الأول فعلاً.
import { CLOUD_URL } from './cloudConfig.js';
import { loadSession } from './session.js';

const TIMEOUT_MS = 60000;
const RETRIES = 2;
const BACKOFF_MS = 700;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
  if (!data.ok) throw new RemoteError(data.error || 'رفض الخادم الطلب', data.code, { ids: data.ids });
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

/** ينفّذ إجراءً على الخادم بالجلسة الحالية. يرمي RemoteError برسالة عربية وكود: NETWORK | SESSION | CONFLICT | AUTH | LOCKED. */
export async function callRemote(action, payload = {}) {
  const body = { session: loadSession(), action, ...payload };
  if (navigator.onLine === false) throw new RemoteError('لا يوجد اتصال بالإنترنت', 'NETWORK');
  let last;
  for (let tries = 0; tries <= RETRIES; tries++) {
    try {
      return await attempt(body);
    } catch (error) {
      last = error;
      if (error.code !== 'NETWORK' || tries === RETRIES) break;
      await wait(BACKOFF_MS * (tries + 1));
    }
  }
  throw last;
}

export const login = (password) => attempt({ action: 'login', password });

/** هل الخادم مفتوح بلا كلمة مرور؟ (خادم قديم لا يعرف الإجراء: يُعتبر مغلقاً). */
export async function serverIsOpen() {
  try { return (await attempt({ action: 'mode' })).open === true; } catch (error) {
    if (error.code === 'NETWORK') throw error;
    return false;
  }
}
