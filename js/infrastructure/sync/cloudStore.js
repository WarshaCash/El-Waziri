// محرك التخزين على Google Sheets: الشيت هو المرجع المشترك، وIndexedDB نسخة على كل جهاز تعمل بها الشاشات بلا إنترنت.
//  • القراءة: من النسخة المحلية فوراً. عند الفتح وكل 20 ثانية وعند العودة للتبويب تُسحب التغييرات فقط (قراءة تفاضلية).
//  • الكتابة (بإنترنت أو بدونه): تُحفظ فوراً على هذا الجهاز وتدخل طابوراً دائماً (يبقى بعد إغلاق الصفحة)، فيعود الحفظ للشاشة
//    في أجزاء من الثانية دون انتظار الشيت. ثم يُرسل الطابور في الخلفية (دفعة واحدة لما تراكم منه) بترتيبه.
//    إن كان جهاز آخر عدّل السجل نفسه في الأثناء تغلب آخر كتابة ويُنبَّه المستخدم.
//  • الكتابات المحلية لا تنتظر الشبكة أبداً: تمر في قفل محلي قصير، أما الإرسال والسحب فيمران في طابور شبكة منفصل.
//    ولا يُطبَّق سحب من الشيت على الجهاز ما دام فيه تغييرات لم تُرسل بعد (حتى لا تُمحى).
//  • على الخادم قفل واحد: لا تداخل بين جهازين ولا تلخبط في الأرقام والخزينة.
import { STORE_NAMES, KEYED } from '../db/schema.js';
import { openDB, finished } from '../db/connection.js';
import { count } from '../db/store.js';
import { readAllStores, writeAllStores } from '../repositories/backupRepository.js';
import { nowISO, uid } from '../../core/formatters.js';
import { cloudEnabled } from './cloudConfig.js';
import { installCloudHooks } from './changeFeed.js';
import { callRemote, login, RemoteError } from './remoteClient.js';
import { loadAuth, getUser, saveSession, clearSession } from './session.js';
import {
  getLastRev, setLastRev, getMeta, setMeta, getRevs, applyRevs, recordKey, enqueue, peekQueue, dequeue, queueLength,
  quarantine, listRejected, rejectedLength, discardRejected, requeueRejected,
} from './syncState.js';

const BOOT_PULL_TIMEOUT_MS = 2500;
const POLL_MS = 10000;
const FLUSH_DELAY_MS = 120;
const FLUSH_BATCH = 50;
const SNAPSHOT_BATCH = 150;

const state = { status: 'off', saving: false, error: '', lastSyncAt: null, pending: 0, rejected: 0 };
const stateListeners = [];
const remoteListeners = [];
const noticeListeners = [];

export const getCloudState = () => ({ ...state });
export const onCloudState = (listener) => { stateListeners.push(listener); };
export const onRemoteChange = (listener) => { remoteListeners.push(listener); };
export const onCloudNotice = (listener) => { noticeListeners.push(listener); };

function setState(patch) {
  Object.assign(state, patch);
  stateListeners.forEach((listener) => listener({ ...state }));
}

let chain = Promise.resolve();
const exclusive = (task) => {
  const run = chain.then(task);
  chain = run.catch(() => {});
  return run;
};

// قفل محلي قصير: الكتابات على هذا الجهاز وتطبيق ما يصل من الشيت (لا يشمل أبداً انتظار الشبكة).
let localChain = Promise.resolve();
const localLock = (task) => {
  const run = localChain.then(task);
  localChain = run.catch(() => {});
  return run;
};

const idFieldOf = (store) => (KEYED.includes(store) ? 'key' : 'id');
const chunksOf = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

// ===== تسجيل الدخول (واجهته تأتي من الإطار العام) =====
// ui = { askLogin(message) -> Promise<{username,password}>, forceChangePassword(oldPassword) -> Promise, loginDone() }
let askLogin = async () => { throw new Error('واجهة تسجيل الدخول غير جاهزة'); };
let forceChangePassword = async () => {};
let loginDone = () => {};
let reauth = null;
let identityChanged = false;

// أخطاء الدخول التي يُعاد معها عرض شاشة الدخول برسالتها (أي خطأ آخر يُعرض أيضاً كرسالة: لا يُفتح النظام أبداً دون دخول ناجح)
const SHOW_AND_RETRY = new Set(['AUTH', 'LOCKED', 'ALREADY_ACTIVE', 'DISABLED', 'NOT_SETUP', 'NETWORK', 'CLOCK_SKEW', 'DEVICE_OWNER', 'BAD_REQUEST', 'BAD_REPLY', 'ERROR', 'AUTH_UNAVAILABLE']);

/**
 * جهاز واحد = بيانات مستخدم واحد. إن دخل مستخدم آخر أو تغيّر دور المستخدم تُمحى النسخة المحلية وتُسحب من جديد بصلاحياته (حتى لا يبقى
 * على الجهاز ما لا يحق له). لا تُمحى أبداً تغييرات معلّقة: إن وُجدت لمستخدم آخر يُرفض الدخول حتى تُرسل.
 */
async function adoptIdentity(user) {
  const owner = await getMeta('dataUser');
  const role = await getMeta('dataRole');
  if (owner && owner !== user.userId && (await queueLength()) > 0) {
    throw new RemoteError('على هذا الجهاز تغييرات غير مُرسلة لمستخدم آخر. سجّل الدخول بحسابه أولاً ليرسلها، ثم بدّل المستخدم.', 'DEVICE_OWNER');
  }
  if (owner !== user.userId || role !== user.role) {
    if (owner) identityChanged = true;
    await setLastRev(null);
  }
  await setMeta('dataUser', user.userId);
  await setMeta('dataRole', user.role);
}

async function promptLogin(reason) {
  let message = reason || '';
  for (;;) {
    const creds = await askLogin(message);
    try {
      const reply = await login(creds.username, creds.password);
      await adoptIdentity(reply.user);
      saveSession(reply);
      if (reply.mustChangePassword) await forceChangePassword(creds.password);
      loginDone();
      return;
    } catch (error) {
      if (!SHOW_AND_RETRY.has(error.code)) throw error;
      message = error.message;
    }
  }
}

function reauthenticate(reason) {
  reauth ||= promptLogin(reason).finally(() => { reauth = null; });
  return reauth;
}

/** ينادي الخادم، وإن انتهت الجلسة أو أُلغيت يطلب الدخول من جديد ثم يكمل الطلب نفسه (بنفس مفتاح العملية فلا يتكرر). الطابور لا يُمسّ. */
async function remote(action, payload) {
  try {
    return await callRemote(action, payload);
  } catch (error) {
    if (error.code !== 'SESSION') throw error;
    clearSession();
    await reauthenticate(error.message);
    if (identityChanged) setTimeout(() => location.reload(), 0);   // القائمة والبيانات تُبنى من جديد بصلاحيات المستخدم الحالي
    if (identityChanged) throw new RemoteError('تغيّر المستخدم أو صلاحياته، جارٍ تحديث البيانات', 'IDENTITY_CHANGED');
    return callRemote(action, payload);
  }
}

// ===== السحب =====
const totalRecords = (stores) => STORE_NAMES.reduce((sum, name) => sum + (stores[name]?.length || 0), 0);

async function refuseEmptyOverwrite(entries) {
  if (totalRecords(entries) > 0) return;
  if ((await count('customers')) + (await count('invoices')) > 0) {
    throw new RemoteError('بيانات الخادم فارغة بينما بيانات هذا الجهاز موجودة، لم يُستبدل شيء. راجع المبرمج.', 'EMPTY_SHEET');
  }
}

async function applyFull(reply, initial) {
  const records = Object.fromEntries(STORE_NAMES.map((name) => [name, (reply.stores[name] || []).map((entry) => entry.record)]));
  if (!initial) await refuseEmptyOverwrite(records);
  await writeAllStores(records);
  const puts = {};
  for (const name of STORE_NAMES) {
    for (const entry of reply.stores[name] || []) puts[recordKey(name, entry.record[idFieldOf(name)])] = entry.rev;
  }
  await applyRevs({ puts, replaceAll: true });
  return true;
}

async function applyDelta(reply) {
  const known = await getRevs([
    ...STORE_NAMES.flatMap((name) => (reply.stores[name] || []).map((e) => recordKey(name, e.record[idFieldOf(name)]))),
    ...reply.deleted.map((d) => recordKey(d.store, d.id)),
  ]);
  const fresh = STORE_NAMES.map((name) => [name, (reply.stores[name] || [])
    .filter((e) => known[recordKey(name, e.record[idFieldOf(name)])] !== e.rev)]).filter(([, list]) => list.length);
  const removed = reply.deleted.filter((d) => known[recordKey(d.store, d.id)] > 0);
  const names = [...new Set([...fresh.map(([name]) => name), ...removed.map((d) => d.store)])];
  if (!names.length) return false;
  const tx = (await openDB()).transaction(names, 'readwrite');
  const done = finished(tx);
  const puts = {};
  for (const [name, list] of fresh) {
    for (const entry of list) {
      tx.objectStore(name).put(entry.record);
      puts[recordKey(name, entry.record[idFieldOf(name)])] = entry.rev;
    }
  }
  for (const gone of removed) tx.objectStore(gone.store).delete(gone.id);
  await done;
  await applyRevs({ puts, removed: removed.map((d) => recordKey(d.store, d.id)) });
  return true;
}

async function pullInternal({ initial = false } = {}) {
  const since = initial ? null : await getLastRev();
  const reply = await remote('pull', { sinceRev: since });
  if (reply.unchanged) return false;
  return localLock(async () => {
    // تغييرات محلية لم تُرسل بعد: لا نطبّق السحب فوقها (سيُعاد السحب بعد إرسالها)
    if (!initial && (await queueLength()) > 0) return false;
    const changed = reply.full ? await applyFull(reply, initial || since === null) : await applyDelta(reply);
    await setLastRev(reply.rev);
    return changed;
  });
}

function describe(error) {
  if (error.code === 'NETWORK') return { status: 'offline', error: '' };
  if (error.code === 'IDENTITY_CHANGED') { identityChanged = false; return { status: 'online', error: '' }; }
  return { status: 'error', error: error.message };
}

/** سحب التغييرات الجديدة من الشيت (يُنفَّذ بالتسلسل مع الكتابات). background: يُنبَّه الإطار إن وصلت بيانات جديدة. */
export function refreshNow({ background = false } = {}) {
  return exclusive(async () => {
    try {
      await flushQueue();
      const changed = await pullInternal();
      setState({ status: 'online', error: '', lastSyncAt: nowISO() });
      if (changed && background) remoteListeners.forEach((listener) => listener());
      return { ok: true, changed };
    } catch (error) {
      setState(describe(error));
      reportRejected(error);
      return { ok: false, changed: false, error: error.message };
    }
  });
}

let lastReported = '';
/** رفض الشيت لتغييرات في الخلفية (غير الانقطاع): تُنبَّه المستخدم مرة، وتبقى التغييرات محفوظة على الجهاز وتُعاد محاولتها. */
function reportRejected(error) {
  if (error.code === 'NETWORK' || error.code === 'IDENTITY_CHANGED' || state.pending === 0 || error.message === lastReported) return;
  lastReported = error.message;
  const text = `تعذّر إرسال بعض التغييرات إلى الشيت: ${error.message}. هي محفوظة على هذا الجهاز وسنعيد المحاولة.`;
  noticeListeners.forEach((listener) => listener(text));
}

// ===== الكتابة =====
/** يحوّل تغييرات المعاملة إلى عمليات للخادم (آخر تغيير لكل سجل) مع رقم نسخة كل سجل كما يعرفه هذا الجهاز. */
async function toOps(changes) {
  const latest = new Map();
  for (const change of changes) latest.set(recordKey(change.store, change.id), change);
  const keys = [...latest.keys()];
  const revs = await getRevs(keys);
  return keys.map((key) => {
    const { store, op, id, record } = latest.get(key);
    return { store, op, id, record, baseRev: revs[key] };
  });
}

// آخر رقم نسخة كتبناه نحن على الشيت لكل سجل (يتجنب تعارضاً وهمياً بين حفظين متتاليين لنفس السجل أثناء الإرسال)
const ownRevs = new Map();

/** بعد تأكيد الشيت لعمليات: يسجّل رقم نسخة كل سجل، ويتقدم رقم آخر سحب إن لم يتخلله تغيير من جهاز آخر. */
async function recordVersions(ops, reply) {
  const puts = {};
  const removed = [];
  for (const { store, op, id } of ops) {
    const key = recordKey(store, id);
    if (op === 'delete') { removed.push(key); ownRevs.delete(key); } else { puts[key] = reply.versions[key]; ownRevs.set(key, puts[key]); }
  }
  await applyRevs({ puts, removed });
  if (reply.prevRev === (await getLastRev())) await setLastRev(reply.rev);
}

// ===== الطابور (العمل بلا إنترنت) =====
const refreshPending = async () => setState({ pending: await queueLength(), rejected: await rejectedLength() });

async function queueChanges(changes) {
  await enqueue({ opKey: uid(), ops: await toOps(changes), at: nowISO(), userId: getUser()?.userId ?? null });
  await refreshPending();
}

/** يدمج عدة معاملات معلّقة في دفعة واحدة: آخر كتابة لكل سجل، ورقم النسخة الأساس كما عرفناه (أو كما كتبناه نحن). */
function mergeEntries(entries) {
  const merged = new Map();
  for (const entry of entries) {
    for (const op of entry.ops) {
      const key = recordKey(op.store, op.id);
      const baseRev = ownRevs.get(key) ?? merged.get(key)?.baseRev ?? op.baseRev;
      merged.set(key, { ...op, baseRev });
    }
  }
  return [...merged.values()];
}

/** يعزل المعاملات التي رفضها الخادم لأسباب الصلاحيات (لا تُحذف: تُحفظ للمراجعة) فلا تعلق بها بقية الطابور. */
async function refuse(entries, error) {
  const denied = new Set(error.ids || []);
  let bad = entries.filter((entry) => entry.ops.some((op) => denied.has(recordKey(op.store, op.id))));
  if (!bad.length) bad = entries;   // لا نترك الطابور عالقاً أبداً
  await quarantine(bad, error.message);
  await refreshPending();
  return bad.length;
}

/** يرسل المعاملات المتراكمة بترتيبها دفعة بعد دفعة. تعارض مع تعديل جهاز آخر: تُطبَّق كتابتنا (الأخيرة تغلب) ويُنبَّه المستخدم. */
async function flushQueue() {
  let overridden = 0;
  let refused = 0;
  for (let entries = await peekQueue(FLUSH_BATCH); entries.length; entries = await peekQueue(FLUSH_BATCH)) {
    const ops = mergeEntries(entries);
    const opKey = entries.length === 1 ? entries[0].opKey : `${entries[0].opKey}+${entries.length}`;
    let reply;
    try {
      reply = await remote('push', { ops, opKey });
    } catch (error) {
      if (error.code === 'FORBIDDEN') { refused += await refuse(entries, error); continue; }
      if (error.code !== 'CONFLICT') throw error;
      overridden += error.ids?.length || 1;
      try {
        reply = await remote('push', { ops, opKey: `${opKey}-force`, force: true });
      } catch (second) {
        if (second.code !== 'FORBIDDEN') throw second;
        refused += await refuse(entries, second);
        continue;
      }
    }
    await recordVersions(ops, reply);
    for (const entry of entries) await dequeue(entry.seq);
    await refreshPending();
  }
  if (refused) {
    await setLastRev(null);   // يُسحب الشيت كاملاً بعد الإرسال فتعود البيانات المحلية لما يقبله الخادم
    noticeListeners.forEach((listener) => listener(`رفض الخادم ${refused} عملية لأن صلاحيات حسابك لا تسمح بها. لم تُحذف: هي محفوظة في «العمليات المرفوضة» داخل حالة المزامنة.`));
  }
  if (!overridden) return;
  const text = `تم إرسال تعديلاتك، وتغلّبت على ${overridden} تعديل من جهاز آخر لنفس السجلات.`;
  noticeListeners.forEach((listener) => listener(text));
}

async function uploadSnapshot() {
  const stores = await readAllStores();
  let reply = await remote('reset', { confirm: 'RESET_ALL_DATA' });
  const puts = {};
  for (const name of STORE_NAMES) {
    for (const part of chunksOf(stores[name], SNAPSHOT_BATCH)) {
      const ops = part.map((record) => ({ store: name, op: 'put', id: record[idFieldOf(name)], record }));
      reply = await remote('push', { ops, opKey: uid() });
      Object.assign(puts, reply.versions);
    }
  }
  await applyRevs({ puts, replaceAll: true });
  await setLastRev(reply.rev);
}

let flushTimer = null;
const flushSoon = () => {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => refreshNow({ background: true }), FLUSH_DELAY_MS);
};

/** الحفظ: محلي فوري (يُسجَّل في الطابور الدائم) ثم يُرسل للشيت في الخلفية دون أن تنتظره الشاشة. */
async function commit(changes) {
  if (changes.some((change) => change.op === 'snapshot')) return commitSnapshot();
  await queueChanges(changes);
  flushSoon();
  return undefined;
}

async function commitSnapshot() {
  if (state.pending > 0) throw new Error('أرسل التغييرات المعلّقة أولاً (انتظر عودة الإنترنت) ثم أعد الاستعادة.');
  setState({ saving: true });
  try {
    await uploadSnapshot();
    setState({ status: 'online', error: '', lastSyncAt: nowISO() });
  } catch (error) {
    throw new Error(`لم تكتمل الاستعادة (${error.message}). تحتاج اتصالاً بالإنترنت، أعدها بعد التأكد منه.`);
  } finally {
    setState({ saving: false });
  }
}

// ===== البدء =====
function startPolling() {
  let tick = 0;
  const poll = () => {
    if (document.visibilityState !== 'visible' || state.saving) return;
    const urgent = state.pending > 0 || state.status === 'offline';
    if (urgent || tick++ % 2 === 0) refreshNow({ background: true });
  };
  setInterval(poll, POLL_MS);
  document.addEventListener('visibilitychange', poll);
  addEventListener('online', () => refreshNow({ background: true }));
}

const timeoutAfter = (ms) => new Promise((resolve) => setTimeout(() => resolve('timeout'), ms));

/**
 * عند فتح التطبيق: لا شيء يُعرض قبل دخول ناجح. جلسة محفوظة صالحة بساعة الجهاز تُتحقَّق من الخادم (وإن لم يتوفر اتصال يفتح النظام للعمل المحلي
 * بحسابها فقط، ولا يقبل الخادم أي مزامنة منها إن كانت منتهية أو ملغاة). ثم إما تحميل كامل (جهاز جديد أو تغيّر المستخدم/الدور: يلزم الاتصال) أو سحب تفاضلي.
 * ui = { askLogin, forceChangePassword, loginDone }. يرمي خطأً إن تعذّر التحميل الأول.
 */
export async function startCloud(ui) {
  if (!cloudEnabled()) throw new Error('لم يُضبط رابط الخادم: لا يعمل النظام بلا مصادقة على الخادم.');
  askLogin = ui.askLogin;
  forceChangePassword = ui.forceChangePassword || forceChangePassword;
  loginDone = ui.loginDone || loginDone;
  installCloudHooks({ runExclusive: localLock, commit });
  setState({ status: 'online', pending: await queueLength(), rejected: await rejectedLength() });
  if (!loadAuth()) {
    await reauthenticate('');
  } else {
    try {
      const me = await remote('whoami');
      await adoptIdentity(me.user);
      if (me.mustChangePassword) await forceChangePassword(null);
      saveSession({ session: loadAuth().session, expires: me.expires, user: me.user });
    } catch (error) {
      if (error.code !== 'NETWORK' && error.code !== 'IDENTITY_CHANGED') throw error;   // بلا اتصال: عمل محلي بالجلسة المحفوظة فقط
    }
  }
  identityChanged = false;
  const cached = (await getLastRev()) !== null;
  if (!cached) {
    await exclusive(async () => {
      if ((await queueLength()) > 0) await flushQueue();
      await pullInternal({ initial: true });
    });
    setState({ status: 'online', lastSyncAt: nowISO() });
  } else {
    await Promise.race([refreshNow(), timeoutAfter(BOOT_PULL_TIMEOUT_MS)]);
  }
  startPolling();
  return { enabled: true, cached };
}

// ===== واجهات للشاشات (الحساب، المزامنة، إدارة المستخدمين) =====
export const adminCall = (action, payload = {}) => remote(action, payload);

export async function changeMyPassword(oldPassword, newPassword) {
  await remote('changePassword', { oldPassword, newPassword });
}

const STORE_LABEL = {
  customers: 'عميل', invoices: 'فاتورة', invoiceItems: 'بند فاتورة', payments: 'دفعة', installments: 'قسط', treasuries: 'خزينة',
  cashTransactions: 'قيد خزينة', expenses: 'مصروف', otherIncome: 'إيراد آخر', settlements: 'تسوية', printSnapshots: 'لقطة طباعة',
  auditLogs: 'سجل تدقيق', settings: 'إعداد', files: 'ملف', metadata: 'بيانات وصفية',
};

const summarize = (entry) => {
  const counts = new Map();
  for (const op of entry.ops) {
    const label = `${op.op === 'delete' ? 'حذف' : 'حفظ'} ${STORE_LABEL[op.store] || op.store}`;
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return [...counts].map(([label, n]) => (n > 1 ? `${label} ×${n}` : label)).join('، ');
};

/** العمليات المنتظرة للإرسال والمرفوضة، بوصف عربي مختصر (للعرض فقط). */
export async function listSyncQueues() {
  const pending = (await peekQueue(1000)).map((entry) => ({ seq: entry.seq, at: entry.at, summary: summarize(entry) }));
  const rejected = (await listRejected()).map((entry) => ({ id: entry.id, at: entry.at, rejectedAt: entry.rejectedAt, reason: entry.reason, summary: summarize(entry) }));
  return { pending, rejected };
}

export async function retryRejected(id) { await requeueRejected(id); await refreshPending(); flushSoon(); }
export async function dropRejected(id) { await discardRejected(id); await refreshPending(); }

/**
 * تسجيل الخروج: يُنهي الجلسة على الخادم (إن أمكن). إن لم تكن هناك تغييرات معلّقة تُمسح بيانات العمل من هذا الجهاز؛ وإلا تبقى محفوظة
 * ولا تُرسل إلا بدخول المستخدم نفسه. يعيد { serverNotified, wiped }.
 */
export async function logout() {
  let serverNotified = true;
  try { await callRemote('logout'); } catch (error) { serverNotified = error.code === 'SESSION'; }
  clearSession();
  let wiped = false;
  if ((await queueLength()) === 0 && (await rejectedLength()) === 0) {
    await localLock(async () => {
      await writeAllStores(Object.fromEntries(STORE_NAMES.map((name) => [name, []])));
      await applyRevs({ replaceAll: true });
      await setLastRev(null);
      await setMeta('dataUser', null);
      await setMeta('dataRole', null);
    });
    wiped = true;
  }
  return { serverNotified, wiped };
}
