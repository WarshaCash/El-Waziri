// اختبار تكامل: كود الواجهة الحقيقي (js/infrastructure/sync/*) فوق Code.gs الحقيقي (محاكاة Google) و IndexedDB وهمية.
// التشغيل:  bash tests/run-client.sh
import 'fake-indexeddb/auto';
import assert from 'node:assert';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createEnv } = require(process.env.MOCKS);

const env = createEnv();
env.sandbox.UPDATE();
// مستخدم «owner» بكلمة مؤقتة (يُجبر على تغييرها) كما تنشئه شاشة المستخدمين
env.sandbox.appendObj_(env.sandbox.sysTable_(env.sandbox.SYS.users), env.sandbox.buildUser_('owner', 'المالك', 'owner', 'Temp-Owner-Pass-1', true, 'test'));

// ---- بيئة المتصفح ----
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.matchMedia = () => ({ matches: false });
globalThis.document = { visibilityState: 'hidden', addEventListener() {}, createElement: () => ({}) };
globalThis.addEventListener = () => {};
globalThis.location = { reload() { globalThis.__reloaded = true; }, hash: '' };
globalThis.fetch = async (url, init) => ({ text: async () => JSON.stringify(env.rawCallText(init.body)) });
env.rawCallText = (text) => env.rawCall(text);
Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });

const cloud = await import(process.env.JS + '/infrastructure/sync/cloudStore.js');
const syncState = await import(process.env.JS + '/infrastructure/sync/syncState.js');
const session = await import(process.env.JS + '/infrastructure/sync/session.js');
const db = await import(process.env.JS + '/infrastructure/db/store.js');
const tx = await import(process.env.JS + '/infrastructure/db/transaction.js');
const getState = () => cloud.getCloudState();
const results = [];
const T = async (name, fn) => { try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name + ' ← ' + e.message.split('\n')[0]]); } };

// ---- واجهة دخول وهمية يتحكم بها الاختبار ----
let creds = [{ username: 'owner', password: 'Temp-Owner-Pass-1' }];
const messages = [];
let changeTo = 'Owner-Strong-Pass-2';
const ui = {
  askLogin: async (message) => { messages.push(message); const next = creds.shift(); if (!next) throw new Error('الاختبار لم يجهّز بيانات دخول'); return next; },
  forceChangePassword: async (old) => { await cloud.changeMyPassword(old, changeTo); },
  loginDone: () => { messages.push('DONE'); },
};

await T('الإقلاع بلا جلسة يعرض الدخول، وكلمة مؤقتة تُجبر على التغيير، ثم تُسحب البيانات', async () => {
  await cloud.startCloud(ui);
  assert.ok(session.loadSession()); assert.strictEqual(session.getUser().role, 'owner');
  assert.strictEqual(await syncState.getMeta('dataUser'), session.getUser().userId);
});

await T('الإقلاع بكلمة خاطئة يعيد السؤال برسالة عربية ولا يفتح النظام', async () => {
  session.clearSession();
  creds = [{ username: 'owner', password: 'wrong-wrong-wrong' }, { username: 'owner', password: 'Owner-Strong-Pass-2' }];
  messages.length = 0;
  await cloud.startCloud(ui);
  assert.ok(messages.some((m) => /غير صحيحة/.test(m)));
  assert.ok(session.loadSession());
});

await T('كتابة محلية ثم مزامنة: تظهر على الخادم', async () => {
  await tx.inTransaction(['customers'], (t) => { t.objectStore('customers').put({ id: 'cl1', name: 'عميل واجهة', phone: '1', openingBalancePiastres: 0, createdAt: 'x' }); });
  await cloud.refreshNow();
  assert.ok(JSON.stringify(env.ss.getSheetByName('العملاء').data).includes('cl1'));
  assert.strictEqual((await cloud.listSyncQueues()).pending.length, 0);
});

await T('انتهاء الجلسة أثناء العمل: الطابور يبقى، تظهر شاشة الدخول، وبعدها تُرسل العملية بلا فقد', async () => {
  const t0 = env.clock.t;
  await tx.inTransaction(['customers'], (t) => { t.objectStore('customers').put({ id: 'cl2', name: 'بعد الانتهاء', phone: '1', openingBalancePiastres: 0, createdAt: 'x' }); });
  env.clock.t += 25 * 3600000;                         // خمول: الجلسة تنتهي على الخادم
  creds = [{ username: 'owner', password: 'Owner-Strong-Pass-2' }];
  messages.length = 0;
  const r = await cloud.refreshNow();
  env.clock.t = t0 + 1000;
  assert.ok(r.ok, JSON.stringify(r));
  assert.ok(messages.some((m) => /انتهت/.test(m)), 'لم تظهر رسالة انتهاء الجلسة: ' + messages.join('|'));
  assert.ok(JSON.stringify(env.ss.getSheetByName('العملاء').data).includes('cl2'));
  assert.strictEqual((await cloud.listSyncQueues()).pending.length, 0);
});

await T('جلسة ملغاة من المالك: الرسالة العربية للمستخدم والطابور محفوظ', async () => {
  const id = (await cloud.adminCall('listSessions', { onlyActive: true })).sessions[0].sessionId;
  await cloud.adminCall('revokeSession', { sessionId: id });
  await tx.inTransaction(['customers'], (t) => { t.objectStore('customers').put({ id: 'cl3', name: 'بعد الإلغاء', phone: '1', openingBalancePiastres: 0, createdAt: 'x' }); });
  creds = [{ username: 'owner', password: 'Owner-Strong-Pass-2' }];
  messages.length = 0;
  await cloud.refreshNow();
  assert.ok(messages.some((m) => /أنهى المالك/.test(m)), messages.join('|'));
  assert.ok(JSON.stringify(env.ss.getSheetByName('العملاء').data).includes('cl3'));
});

await T('مستخدم موظف: القراءة مرشّحة، والكتابة المالية تُعزل في «المرفوضة» ولا تُحذف، وتعود البيانات المحلية لما يقبله الخادم', async () => {
  await cloud.adminCall('createUser', { username: 'emp1', displayName: 'موظف', role: 'employee', password: 'Initial-Pass-9876' });
  await cloud.adminCall('push', { opKey: 'seedpay', ops: [{ store: 'payments', op: 'put', id: 'pp1', record: { id: 'pp1', paidAt: 'x', customerId: 'cl1', invoiceId: 'i', amountPiastres: 1, method: 'cash', receiptNo: '1', status: 'ok', notes: '' } }] });
  await cloud.logout();                                                  // المالك يخرج (يُمسح المحلي لأن الطابور فارغ)
  assert.strictEqual(session.loadSession(), null);
  assert.strictEqual((await db.getAll('customers')).length, 0);
  creds = [{ username: 'emp1', password: 'Initial-Pass-9876' }];
  changeTo = 'Employee-Pass-12345';
  await cloud.startCloud(ui);
  assert.strictEqual(session.getUser().role, 'employee');
  assert.strictEqual((await db.getAll('payments')).length, 0);          // لا يستلم الدفعات
  assert.ok((await db.getAll('customers')).length >= 3);
  await tx.inTransaction(['payments'], (t) => { t.objectStore('payments').put({ id: 'bad1', paidAt: 'x', customerId: 'cl1', invoiceId: 'i', amountPiastres: 99, method: 'cash', receiptNo: '9', status: 'ok', notes: '' }); });
  await cloud.refreshNow();
  const q = await cloud.listSyncQueues();
  assert.strictEqual(q.pending.length, 0); assert.strictEqual(q.rejected.length, 1);
  assert.ok(/صلاحيات/.test(q.rejected[0].reason));
  assert.ok(!JSON.stringify(env.ss.getSheetByName('الدفعات').data).includes('bad1'));
  await cloud.refreshNow();
  assert.ok(!(await db.getAll('payments')).some((p) => p.id === 'bad1'), 'بقيت الدفعة المرفوضة محلياً');
  assert.strictEqual(getState().rejected, 1);
});

await T('تبديل المستخدم على الجهاز مع طابور معلّق يُرفض (لا يُفقد شيء)، وبدونه يُمسح المحلي ويُسحب بصلاحيات الجديد', async () => {
  await tx.inTransaction(['customers'], (t) => { t.objectStore('customers').put({ id: 'cl9', name: 'معلّق للموظف', phone: '1', openingBalancePiastres: 0, createdAt: 'x' }); });
  env.ss.failReads = false;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new TypeError('offline'); };      // بلا اتصال: العملية تبقى في الطابور
  Object.defineProperty(globalThis.navigator, 'onLine', { value: false, configurable: true });
  await cloud.refreshNow();
  assert.strictEqual((await cloud.listSyncQueues()).pending.length, 1);
  Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });
  globalThis.fetch = realFetch;
  session.clearSession();
  creds = [{ username: 'owner', password: 'Owner-Strong-Pass-2' }, { username: 'emp1', password: 'Employee-Pass-12345' }];
  messages.length = 0;
  await cloud.startCloud({ ...ui });
  assert.ok(messages.some((m) => /تغييرات غير مُرسلة لمستخدم آخر/.test(m)), messages.join('|'));
  assert.strictEqual(session.getUser().role, 'employee');
  assert.ok(JSON.stringify(env.ss.getSheetByName('العملاء').data).includes('cl9'));   // أُرسل بعد عودته
});

await T('الخروج بطابور معلّق/مرفوض لا يمسح البيانات المحلية', async () => {
  const r = await cloud.logout();
  assert.strictEqual(r.wiped, false);
  assert.ok((await db.getAll('customers')).length > 0);
});

console.log(results.map(([s, n]) => `${s}  ${n}`).join('\n'));
const failed = results.filter(([s]) => s === 'FAIL').length;
console.log(`\nالمجموع: ${results.length} | فشل: ${failed}`);
process.exit(failed ? 1 : 0);
