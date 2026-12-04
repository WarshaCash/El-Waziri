// اختبار منطق خادم Apps Script الحقيقي (Code.gs) على محاكي جداول: الدخول والجلسات، الكتابة الذرّية، التعارض، القراءة التفاضلية،
// منع تكرار العملية، المحذوفات، السجلات الضخمة. التشغيل:  node tests/appsScript.test.mjs   (لا يحتاج أي حزم)
import { createAppsScript } from './appsScriptHarness.mjs';

let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${ok ? '' : extra}`); };
const put = (store, record, id = record.id, baseRev) => ({ store, op: 'put', id, record, baseRev });
const del = (store, id, baseRev) => ({ store, op: 'delete', id, baseRev });

const gs = createAppsScript();
check('setup ينشئ 15 جدولاً + جدول المحذوفات', gs.sheets.size === 16, `${gs.sheets.size}`);
check('عناوين العملاء: المعرّف، النسخة، الاسم … json', gs.sheets.get('العملاء').cellAt(1, 2) === 'النسخة' && gs.sheets.get('العملاء').cellAt(1, 3) === 'الاسم');

// ===== الوضع المفتوح (REQUIRE_LOGIN = false): يفتح النظام مباشرة بلا كلمة مرور =====
{
  const open = createAppsScript({ requireLogin: false });
  check('الوضع المفتوح يعلن نفسه بلا جلسة', open.post({ action: 'mode' }).open === true);
  check('والوضع المغلق يعلن أنه مغلق', gs.post({ action: 'mode' }).open === false);
  const session = open.post({ action: 'login', password: '' }).session;
  check('الدخول بلا كلمة مرور يعطي جلسة صالحة في الوضع المفتوح', Boolean(session) && open.call('info', {}, session).ok === true);
  check('وكلمة مرور خاطئة لا تمنع الدخول ولا تُقفل (لا تُفحص أصلاً)', open.post({ action: 'login', password: 'أي شيء' }).ok === true);
  check('بلا جلسة يبقى الطلب مرفوضاً (الجلسة تُؤخذ تلقائياً من التطبيق)', open.post({ action: 'info' }).code === 'SESSION');
  open.call('push', { ops: [put('customers', { id: 'o1', name: 'وضع مفتوح' }, 'o1', 0)] }, session);
  check('والقراءة والكتابة تعملان بالجلسة', open.call('pull', { sinceRev: null }, session).stores.customers.length === 1);
}

// ===== الدخول والجلسات =====
check('كلمة مرور خاطئة تُرفض', gs.login('خطأ').code === 'AUTH');
check('طلب بلا جلسة يُرفض', gs.post({ action: 'info' }).code === 'SESSION');
check('جلسة معبث بها تُرفض', gs.call('info', {}, gs.session.replace(/.$/, (c) => (c === 'a' ? 'b' : 'a'))).code === 'SESSION');
check('طلب بنص غير JSON يُرفض', JSON.parse(gs.rawPost('not json')).ok === false);
for (let i = 0; i < 4; i++) gs.login('خطأ');
check('بعد 5 محاولات خاطئة يُقفل الدخول حتى بالكلمة الصحيحة', gs.login(gs.password).code === 'LOCKED');
gs.cache.delete('fails');
const goodSession = gs.login(gs.password).session;
check('بعد انتهاء القفل تدخل بالكلمة الصحيحة', Boolean(goodSession));
check('الجلسة المنتهية (بعد 31 يوماً) تُرفض', (gs.clock.offset = 31 * 86400000, gs.call('info').code === 'SESSION'));
gs.clock.offset = 0;
check('إجراء مجهول يُرفض', gs.call('hack').ok === false);

// ===== كتابة وقراءة =====
const customer = { id: 'c1', name: 'عميل 😀 أول', phone: '01012345678', openingBalancePiastres: 12345, createdAt: '2026-11-30T10:00:00Z' };
let reply = gs.call('push', { ops: [put('customers', customer, 'c1', 0)], opKey: 'k1' });
check('الدفع الأول: رقم النسخة 0 ← 1', reply.prevRev === 0 && reply.rev === 1 && reply.versions['customers|c1'] === 1, JSON.stringify(reply));
const row = gs.rowsOf('العملاء')[0];
check('الأعمدة: المعرّف، النسخة، الاسم، الهاتف، الرصيد بالجنيه', row[1] === 1 && row[2] === customer.name && row[3] === '01012345678' && row[4] === 123.45, JSON.stringify(row));
const full = gs.call('pull', { sinceRev: null });
check('pull كامل يعيد السجل كما كُتب مع رقم نسخته', full.full && JSON.stringify(full.stores.customers) === JSON.stringify([{ rev: 1, record: customer }]));
check('pull بنفس الرقم: لا تغيير', gs.call('pull', { sinceRev: 1 }).unchanged === true);

// ===== منع التكرار عند إعادة الإرسال =====
const again = gs.call('push', { ops: [put('customers', customer, 'c1', 0)], opKey: 'k1' });
check('إعادة إرسال نفس الطلب (نفس المفتاح) تعيد نفس النتيجة بلا تكرار ولا تعارض',
  again.rev === 1 && gs.call('info').rev === 1 && gs.rowsOf('العملاء').length === 1, JSON.stringify(again));

// ===== التعارض =====
gs.call('push', { ops: [put('customers', { ...customer, name: 'تعديل جهاز A' }, 'c1', 1)], opKey: 'k2' });
const stale = gs.call('push', { ops: [put('customers', { ...customer, name: 'تعديل جهاز B القديم' }, 'c1', 1), put('customers', { id: 'c9', name: 'يجب ألا يُكتب' }, 'c9', 0)], opKey: 'k3' });
check('تعديل مبني على نسخة قديمة يُرفض بكود CONFLICT', stale.ok === false && stale.code === 'CONFLICT' && stale.ids.includes('customers|c1'), JSON.stringify(stale));
check('الرفض ذرّي: لا يُكتب شيء من الدفعة ولا يتغير الرقم', gs.call('info').rev === 2 && gs.rowsOf('العملاء').length === 1
  && gs.call('pull', { sinceRev: null }).stores.customers[0].record.name === 'تعديل جهاز A');
check('إدخال معرّف موجود كأنه جديد (baseRev=0) يُرفض', gs.call('push', { ops: [put('customers', { id: 'c1', name: 'x' }, 'c1', 0)] }).code === 'CONFLICT');
check('تعديل مبني على النسخة الحالية ينجح', gs.call('push', { ops: [put('customers', { ...customer, name: 'تعديل ثان' }, 'c1', 2)] }).rev === 3);

// ===== القراءة التفاضلية والحذف =====
gs.call('push', { ops: [put('customers', { id: 'c2', name: 'ثان' }, 'c2', 0), put('expenses', { id: 'e1', amountPiastres: 5000 }, 'e1', 0)] });
const delta = gs.call('pull', { sinceRev: 3 });
check('delta: السجلات المتغيرة فقط بعد النسخة', !delta.full && delta.stores.customers.length === 1 && delta.stores.customers[0].record.id === 'c2'
  && delta.stores.expenses.length === 1 && delta.stores.invoices.length === 0, JSON.stringify(delta.stores.customers));
const rev4 = gs.call('info').rev;
gs.call('push', { ops: [del('customers', 'c2', rev4)] });
const afterDelete = gs.call('pull', { sinceRev: rev4 });
check('الحذف يصل للأجهزة الأخرى كمحذوف', afterDelete.deleted.length === 1 && afterDelete.deleted[0].id === 'c2' && afterDelete.deleted[0].store === 'customers');
check('وصف الصف محذوف من الجدول', gs.rowsOf('العملاء').every((r) => r[0] !== 'c2'));
check('حذف غير موجود لا يفشل ولا يسجّل محذوفاً', gs.call('push', { ops: [del('customers', 'nope')] }).ok && gs.call('pull', { sinceRev: rev4 }).deleted.length === 1);
check('pull من نسخة أحدث من الخادم (بعد استعادة مثلاً) يعيد كل شيء', gs.call('pull', { sinceRev: 9999 }).full === true);

// ===== سجل ضخم، الإعدادات، مسارات الكتابة الجماعية =====
const big = { id: 'f1', blob: 'ب'.repeat(120000) + '😀'.repeat(30000) };
gs.call('push', { ops: [put('auditLogs', big, 'f1')] });
check('سجل أطول من حد الخلية (>150 ألف حرف) يعود سليماً', gs.call('pull', { sinceRev: null }).stores.auditLogs[0].record.blob === big.blob);
gs.call('push', { ops: [put('auditLogs', { id: 'f1', blob: 'صغير' }, 'f1')] });
check('تقليص السجل الضخم لا يترك بقايا', gs.call('pull', { sinceRev: null }).stores.auditLogs[0].record.blob === 'صغير');
gs.call('push', { ops: [put('settings', { key: 'printBiz', value: { name: 'معرض' }, updatedAt: 'x' }, 'printBiz')] });
check('مخزن «مفتاح ← قيمة» يعمل', gs.call('pull', { sinceRev: null }).stores.settings[0].record.value.name === 'معرض');

const many = Array.from({ length: 300 }, (_, i) => put('payments', { id: `p${i}`, amountPiastres: 100 * i, paidAt: '2026-11-30', status: 'active' }));
const w0 = gs.sheets.get('الدفعات').writes;
gs.call('push', { ops: many });
check('300 سجل جديد تُكتب بعملية كتابة واحدة', gs.sheets.get('الدفعات').writes - w0 === 1);
const baseline = gs.call('info').rev;
const updates = Array.from({ length: 100 }, (_, i) => put('payments', { id: `p${i}`, amountPiastres: 1, status: 'reversed' }));
const w1 = gs.sheets.get('الدفعات').writes;
gs.call('push', { ops: updates });
check('100 تحديث تُكتب دفعة واحدة', gs.sheets.get('الدفعات').writes - w1 === 1);
const dpull = gs.call('pull', { sinceRev: baseline });
check('delta بعد 100 تحديث يعيد الـ100 فقط (مسار القراءة الجماعي)', dpull.stores.payments.length === 100);
gs.call('push', { ops: Array.from({ length: 60 }, (_, i) => del('payments', `p${i}`)) });
const left = gs.call('pull', { sinceRev: null }).stores.payments;
check('حذف 60 دفعة يُبقي 240 سليمة', left.length === 240 && !left.some((p) => p.record.id === 'p10') && left.some((p) => p.record.id === 'p60'));

// ===== تقليم المحذوفات =====
const reps = Array.from({ length: 5100 }, (_, i) => put('expenses', { id: `x${i}`, amountPiastres: 1 }, `x${i}`, 0));
for (let i = 0; i < reps.length; i += 1000) gs.call('push', { ops: reps.slice(i, i + 1000) });
const preDelete = gs.call('info').rev;
for (let i = 0; i < 5100; i += 1000) gs.call('push', { ops: reps.slice(i, i + 1000).map((o) => del('expenses', o.id)) });
check('بعد تجاوز حد المحذوفات: من تأخر كثيراً يسحب كل البيانات من جديد', gs.call('pull', { sinceRev: preDelete - 1 }).full === true);
check('ومن كان محدّثاً يظل يسحب تفاضلياً', gs.call('pull', { sinceRev: gs.call('info').rev - 1 }).full === false);

// ===== reset =====
const before = gs.call('info').rev;
const resetReply = gs.call('reset');
check('reset يفرّغ الجداول والمحذوفات ويرفع الرقم', Object.values(gs.call('info').counts).every((n) => n === 0) && resetReply.rev === before + 1);
check('بعد reset: أي جهاز قديم يسحب كل شيء', gs.call('pull', { sinceRev: before }).full === true);

// ===== تغيير كلمة المرور يفصل الأجهزة =====
const oldSession = gs.login(gs.password).session;
check('الجلسة صالحة قبل تغيير كلمة المرور', gs.call('info', {}, oldSession).ok === true);
gs.setPassword('كلمة-جديدة-123');
check('بعد تغيير كلمة المرور تُفصل الجلسات القديمة', gs.call('info', {}, oldSession).code === 'SESSION');
check('الكلمة القديمة لا تدخل والجديدة تدخل', gs.login(gs.password).code === 'AUTH' && gs.login('كلمة-جديدة-123').ok === true);
check('كلمة مرور أقصر من 6 أحرف تُرفض', (() => { try { gs.setPassword('123'); return false; } catch { return true; } })());


// ===== الصفوف الفارغة =====
{
  const g = createAppsScript();
  g.call('push', { ops: ['a', 'b', 'c', 'd', 'e'].map((n) => put('customers', { id: n, name: `عميل ${n}` }, n, 0)) });
  const sheet = g.sheets.get('العملاء');
  sheet.getRange(4, 1, 1, sheet.getLastColumn()).clearContent();   // مسح صف يدوياً (الصف الرابع = العميل c)
  check('صف ممسوح يدوياً لا يُحسب سجلاً ولا يكسر القراءة', g.call('pull', { sinceRev: null }).stores.customers.length === 4);
  g.call('push', { ops: [put('customers', { id: 'f', name: 'عميل f' }, 'f', 0)] });
  const ids = g.rowsOf('العملاء').map((r) => r[0]);
  check('الكتابة التالية ترتّب الصفوف بلا فراغات والجديد يلي آخر سجل مباشرة', ids.join() === 'a,b,d,e,f', ids.join());
  g.call('push', { ops: [del('customers', 'b')] });
  check('بعد الحذف لا يبقى صف فارغ (الصف يُزال لا يُمسح)', g.rowsOf('العملاء').map((r) => r[0]).join() === 'a,d,e,f' && sheet.getLastRow() === 5);
}

// ===== update(): تحديث آمن بلا فقد بيانات =====
{
  const g = createAppsScript();
  g.call('push', { ops: [put('customers', { id: 'c1', name: 'أول', phone: '010' }, 'c1', 0), put('expenses', { id: 'e1', amountPiastres: 700 }, 'e1', 0)] });
  const before = JSON.stringify(g.call('pull', { sinceRev: null }));
  const revBefore = g.call('info').rev;
  const msg = g.call && g.sandbox.update();
  check('update على جداول مطابقة لا يغيّر شيئاً ولا رقم النسخة ولا الجلسات', msg.includes('مطابقة') && g.call('info').rev === revBefore
    && JSON.stringify(g.call('pull', { sinceRev: null })) === before);
  check('وتبقى كلمة المرور والجلسة الحالية صالحة', g.call('info').ok === true && g.login(g.password).ok === true);

  // نسخة قديمة (v1): بلا عمود النسخة
  const sheet = g.sheets.get('العملاء');
  sheet.getRange(1, 1, 5, sheet.getMaxColumns()).clearContent();
  const old = [['المعرّف', 'الاسم', 'الهاتف', 'رصيد افتتاحي (ج)', 'تاريخ الإنشاء', 'json (لا تعدّله)'],
    ['k1', 'قديم 1', '011', '', '', JSON.stringify({ id: 'k1', name: 'قديم 1', phone: '011' })],
    ['k2', 'قديم 2', '012', '', '', JSON.stringify({ id: 'k2', name: 'قديم 2', phone: '012' })]];
  old.forEach((line, i) => line.forEach((v, j) => { sheet.getRange(i + 1, j + 1).setValues([[v]]); }));
  const msg2 = g.sandbox.update();
  check('update يعيد ترتيب جدول بتصميم قديم ويخبر بذلك', msg2.includes('أُعيد ترتيب أعمدة: العملاء'), msg2);
  const names = g.call('pull', { sinceRev: null }).stores.customers.map((e) => e.record.name).sort();
  check('كل سجلات التصميم القديم محفوظة كما هي', names.join() === 'قديم 1,قديم 2', names.join());
  check('العناوين صارت بالتصميم الجديد (النسخة بعد المعرّف)', sheet.cellAt(1, 2) === 'النسخة' && sheet.cellAt(2, 3) === 'قديم 1');
  check('وتُجبر الأجهزة على سحب كامل مرة واحدة بعد إعادة الترتيب', g.call('pull', { sinceRev: revBefore }).full === true);
  check('والتحديث الثاني لا يفعل شيئاً', g.sandbox.update().includes('مطابقة'));
  check('وأي كتابة بعده تعمل بالتصميم الجديد', g.call('push', { ops: [put('customers', { id: 'k3', name: 'جديد' }, 'k3', 0)] }).ok);
}

// ===== إعادة إرسال تغييرات بلا اتصال (force) =====
{
  const g = createAppsScript();
  g.call('push', { ops: [put('customers', { id: 'c1', name: 'v1' }, 'c1', 0)] });
  g.call('push', { ops: [put('customers', { id: 'c1', name: 'v2 من جهاز آخر' }, 'c1', 1)] });
  const normal = g.call('push', { ops: [put('customers', { id: 'c1', name: 'تعديل بلا اتصال' }, 'c1', 1)] });
  check('بلا force: التعارض يُرفض', normal.code === 'CONFLICT');
  const forced = g.call('push', { ops: [put('customers', { id: 'c1', name: 'تعديل بلا اتصال' }, 'c1', 1)], force: true });
  check('مع force (إعادة إرسال الطابور): آخر كتابة تغلب', forced.ok && g.call('pull', { sinceRev: null }).stores.customers[0].record.name === 'تعديل بلا اتصال');
}

console.log(bad ? `\n${bad} اختبار فشل` : '\nكل اختبارات خادم Apps Script نجحت');
process.exit(bad ? 1 : 0);
