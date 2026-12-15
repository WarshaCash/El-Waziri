// اختبار «Google Sheets مصدر وحيد» بجهازين حقيقيين في Chrome مع خادم Apps Script حقيقي (Code.gs على محاكي جداول).
// يبني نسخة مؤقتة من المشروع فيها رابط Google في cloudConfig.js (كما سيفعل المبرمج) ويشغّلها.
// التشغيل:  node tests/cloudsync.e2e.mjs      (يحتاج playwright + Chromium + python3 للتطوير فقط)
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve, dirname, join } from 'node:path';
import { mkdtempSync, cpSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createAppsScript } from './appsScriptHarness.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT_URL = 'https://script.google.com/macros/s/TEST-DEPLOYMENT-ID/exec';

function buildApp(accessKey) {
  const work = mkdtempSync(join(tmpdir(), 'wz-cloud-'));
  cpSync(root, work, { recursive: true, filter: (p) => !/[\\/](tests|node_modules|\.git)([\\/]|$)/.test(p) && !p.endsWith('.zip') });
  writeFileSync(join(work, 'js/infrastructure/sync/cloudConfig.js'),
    `export const CLOUD_URL = '${SCRIPT_URL}';\nexport const ACCESS_KEY = '${accessKey}';\nexport const cloudEnabled = () => CLOUD_URL.length > 0;\n`);
  execFileSync('python3', ['build.py'], { cwd: work, stdio: 'ignore' });
  return pathToFileURL(join(work, 'index.html')).href;
}
const appUrl = buildApp('');

let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${ok ? '' : extra}`); };
const server = createAppsScript();
let serverDown = false;
let serverDelay = 0;
const serverCustomers = () => server.call('pull', { sinceRev: null }).stores.customers.map((e) => e.record.name).sort();
const waitUntil = async (condition, ms = 15000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await condition()) return true; await new Promise((r) => setTimeout(r, 120)); }
  return false;
};

const browser = await chromium.launch();
const errors = [];
async function openDevice(label, { login = true, url = appUrl, srv = server } = {}) {
  const context = await browser.newContext();
  await context.route(SCRIPT_URL, async (route) => {
    if (serverDown) return route.abort('failed');
    if (serverDelay) await new Promise((r) => setTimeout(r, serverDelay));
    const body = srv.rawPost(route.request().postData());
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  page.on('dialog', (dialog) => { page.lastDialog = dialog.message(); dialog.accept(); });
  await page.goto(url);
  if (login) await signIn(page);
  return page;
}
async function signIn(page, password = server.password) {
  await page.waitForSelector('.gate input[type=password]');
  await page.fill('.gate input[type=password]', password);
  await page.click('.gate button[type=submit]');
}
const ready = async (page) => {
  await page.waitForSelector('.gate', { state: 'detached', timeout: 15000 });
  await page.waitForSelector('#view > *', { timeout: 15000 });
};
const go = async (page, hash) => {
  await page.evaluate((h) => { if (location.hash === h) location.hash = '#/settings'; }, hash);
  await page.waitForTimeout(80);
  await page.evaluate((h) => { location.hash = h; }, hash);
  await page.waitForTimeout(250);
};
async function addCustomer(page, name, phone) {
  await go(page, '#/customers');
  await page.fill('input[placeholder="اسم العميل"]', name);
  await page.fill('input[placeholder^="رقم الهاتف"]', phone);
  await page.click('button:has-text("حفظ العميل")');
}
const customerNames = (page) => page.evaluate(() => [...document.querySelectorAll('table tbody tr td:first-child')].map((td) => td.textContent));
const chip = (page) => page.locator('.sync-chip');

// ===== الدخول =====
const A = await openDevice('A', { login: false });
check('أول فتح: تظهر شاشة الدخول بدل النظام', await A.locator('.gate input[type=password]').waitFor({ timeout: 8000 }).then(() => true, () => false));
check('لا بيانات ولا شاشات تُعرض قبل الدخول', (await A.locator('#view > *').count()) === 0);
await signIn(A, 'كلمة خاطئة');
check('كلمة مرور خاطئة ترجع برسالة', await A.locator('.gate .err:has-text("غير صحيحة")').waitFor({ timeout: 8000 }).then(() => true, () => false));
await signIn(A);
await ready(A);
check('بعد الدخول يعمل النظام ويظهر مؤشر «متصل»', await waitUntil(async () => (await chip(A).textContent()).includes('متصل')));
check('الجهاز لا يحوي أي إعداد للربط أو شاشة لتغييره', (await A.evaluate(() => document.body.innerText)).includes('الربط مع Google') === false);

// ===== الكتابة المؤكدة =====
await addCustomer(A, 'عميل أول', '01011111111');
await A.waitForSelector('table a:has-text("عميل أول")');
check('الحفظ لا يعود إلا بعد وصوله للشيت (موجود فوراً في الجدول)', (await serverCustomers()).join() === 'عميل أول');
const row = server.rowsOf('العملاء').find((r) => r[2] === 'عميل أول');
check('الجدول مقروء: النسخة والاسم والهاتف وعمود json', Boolean(row) && row[1] >= 1 && row[3] === '01011111111' && row[6].startsWith('{'));
check('سجل التدقيق كُتب في الشيت في نفس العملية', server.rowsOf('سجل التدقيق').some((r) => r[4] === 'إضافة عميل'));

// ===== الجهاز B: تحميل كامل ثم قراءة سريعة =====
const B = await openDevice('B');
await ready(B);
check('جهاز جديد يحمّل بيانات الشيت كاملة', (await customerNames(B)).length === 0 && (await (async () => { await go(B, '#/customers'); return customerNames(B); })()).join() === 'عميل أول');

// ===== تحديث حي بين الجهازين =====
await addCustomer(B, 'عميل ثان', '01022222222');
await B.waitForSelector('table a:has-text("عميل ثان")');
await go(A, '#/customers');
await chip(A).click();
check('A يستقبل تغيير B ويحدّث الشاشة تلقائياً بلا تدخل', await waitUntil(async () => (await customerNames(A)).includes('عميل ثان')));

// ===== حذف يصل للجهاز الآخر =====
await B.locator('table tbody tr', { hasText: 'عميل ثان' }).locator('button:has-text("حذف")').click();
check('الحذف من B يمسح الصف من الشيت', await waitUntil(async () => !(await serverCustomers()).includes('عميل ثان')));
await chip(A).click();
check('ويختفي من A بعد التحديث', await waitUntil(async () => !(await customerNames(A)).includes('عميل ثان')));

// ===== تعارض: جهاز ثالث عدّل السجل بعد أن فتحه A =====
await go(A, '#/customers');
await A.locator('table tbody tr', { hasText: 'عميل أول' }).locator('button:has-text("تعديل")').click();
const current = server.call('pull', { sinceRev: null }).stores.customers.find((e) => e.record.name === 'عميل أول');
server.call('push', { ops: [{ store: 'customers', op: 'put', id: current.record.id, record: { ...current.record, name: 'عميل أول (عدّله جهاز ثالث)' } }] });
await A.fill('input[placeholder="اسم العميل"]', 'تعديل من A');
await A.click('button:has-text("حفظ التعديلات")');
check('تعديل سجل غيّره جهاز آخر: يُحفظ فوراً على A دون انتظار الشيت', await A.waitForSelector('table a:has-text("تعديل من A")', { timeout: 5000 }).then(() => true, () => false));
check('ثم تغلب آخر كتابة على الشيت في الخلفية', await waitUntil(async () => (await serverCustomers()).includes('تعديل من A')));
check('ويُنبَّه المستخدم بذلك', await A.locator('.toast:has-text("تغلّبت")').waitFor({ timeout: 10000 }).then(() => true, () => false));

// ===== العمل بلا إنترنت ثم المزامنة عند عودته =====
await go(A, '#/customers');
serverDown = true;
await A.fill('input[placeholder="اسم العميل"]', 'عميل بلا نت');
await A.fill('input[placeholder^="رقم الهاتف"]', '01044444444');
await A.click('button:has-text("حفظ العميل")');
check('بلا إنترنت: الحفظ ينجح محلياً ويظهر العميل فوراً', await A.waitForSelector('table a:has-text("عميل بلا نت")', { timeout: 20000 }).then(() => true, () => false));
check('ولم يصل للشيت بعد', !(await serverCustomers()).includes('عميل بلا نت'));
check('الشريط والمؤشر يعرضان وضع عدم الاتصال وعدد المعلّق', await waitUntil(async () => /بلا اتصال \(1/.test(await chip(A).textContent())) && (await A.locator('.offline-banner').count()) === 1, await chip(A).textContent());
await A.fill('input[placeholder="اسم العميل"]', 'عميل ثاني بلا نت');
await A.fill('input[placeholder^="رقم الهاتف"]', '01044444445');
await A.click('button:has-text("حفظ العميل")');
await A.waitForSelector('table a:has-text("عميل ثاني بلا نت")');
check('العمليات التالية تتراكم في الطابور بالترتيب', await waitUntil(async () => /بلا اتصال \(2/.test(await chip(A).textContent())), await chip(A).textContent());
await A.reload();
await ready(A);
check('الصفحة تفتح بلا إنترنت بالبيانات المحلية والطابور باقٍ بعد إعادة التحميل', (await customerNames(A)).includes('عميل ثاني بلا نت') && /\(2/.test(await chip(A).textContent()), await chip(A).textContent());
serverDown = false;
await chip(A).click();
check('فور عودة الاتصال تصل كل التغييرات المتراكمة إلى الشيت', await waitUntil(async () => { const n = await serverCustomers(); return n.includes('عميل بلا نت') && n.includes('عميل ثاني بلا نت'); }));
check('ويزول الشريط ويصفّر العدّاد', await waitUntil(async () => (await A.locator('.offline-banner').count()) === 0 && !/\(\d/.test(await chip(A).textContent())));
check('وبلا تكرار في الشيت', server.rowsOf('العملاء').filter((r) => String(r[2]).includes('بلا نت')).length === 2);

// ===== تعديل بلا اتصال يتعارض مع تعديل جهاز آخر: آخر كتابة تغلب مع تنبيه =====
await go(A, '#/customers');
await A.locator('table tbody tr', { hasText: 'عميل بلا نت' }).first().locator('button:has-text("تعديل")').click();
serverDown = true;
await A.fill('input[placeholder="اسم العميل"]', 'عميل عدّلته بلا نت');
await A.click('button:has-text("حفظ التعديلات")');
await A.waitForSelector('table a:has-text("عميل عدّلته بلا نت")');
const target = server.call('pull', { sinceRev: null }).stores.customers.find((e) => e.record.name === 'عميل بلا نت');
server.call('push', { ops: [{ store: 'customers', op: 'put', id: target.record.id, record: { ...target.record, name: 'عدّله جهاز آخر' } }] });
serverDown = false;
await chip(A).click();
check('عند عودة الاتصال تغلب آخر كتابة (تعديل الجهاز غير المتصل)', await waitUntil(async () => (await serverCustomers()).includes('عميل عدّلته بلا نت') && !(await serverCustomers()).includes('عدّله جهاز آخر')));
check('ويظهر تنبيه بذلك', await A.locator('.toast:has-text("تغلّبت")').waitFor({ timeout: 8000 }).then(() => true, () => false));

// ===== الحفظ فوري حتى لو كان الشيت بطيئاً (يُرسل في الخلفية) =====
serverDelay = 1200;
await A.fill('input[placeholder="اسم العميل"]', 'عميل بطيء');
await A.fill('input[placeholder^="رقم الهاتف"]', '01055555555');
const savedAt = Date.now();
await A.click('button:has-text("حفظ العميل")');
await A.waitForSelector('table a:has-text("عميل بطيء")');
check('الحفظ لا ينتظر الشيت البطيء ولا تظهر «جارٍ الحفظ…»', Date.now() - savedAt < 1000 && await A.locator('.save-shield').isHidden());
check('ثم يصل العميل للشيت في الخلفية', await waitUntil(async () => (await serverCustomers()).includes('عميل بطيء')));
serverDelay = 0;

// ===== انتهاء الجلسة: يطلب الدخول ثم يكمل العملية نفسها =====
server.clock.offset = 31 * 86400000;
await A.fill('input[placeholder="اسم العميل"]', 'بعد انتهاء الجلسة');
await A.fill('input[placeholder^="رقم الهاتف"]', '01066666666');
await A.click('button:has-text("حفظ العميل")');
check('جلسة منتهية: تظهر شاشة الدخول وسط العملية', await A.locator('.gate input[type=password]').waitFor({ timeout: 10000 }).then(() => true, () => false));
server.clock.offset = 0;
await signIn(A);
check('بعد الدخول تكتمل العملية نفسها تلقائياً', await waitUntil(async () => (await serverCustomers()).includes('بعد انتهاء الجلسة')));
check('وتُكرَّر مرة واحدة فقط', server.rowsOf('العملاء').filter((r) => r[2] === 'بعد انتهاء الجلسة').length === 1);

// ===== الحذف النهائي: يُمحى كل أثر من النظام ومن الشيت ولا تبقى صفوف فارغة =====
async function createInvoice(page, name, phone, price, deposit) {
  await go(page, '#/invoices/new');
  await page.waitForSelector('.cat-grid');
  await page.evaluate(() => {
    const select = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.text.includes('عميل جديد')));
    const option = [...select.options].find((o) => o.text.includes('عميل جديد'));
    select.value = option.value; select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.fill('input[placeholder="اسم العميل"]', name);
  await page.fill('input[placeholder="11 رقماً"]', phone);
  await page.click('.cat-tile[data-v="انتريه"]');
  await page.click('.fields2 .opt:has-text("كنبتان")');
  await page.evaluate((v) => {
    const input = [...document.querySelectorAll('input')].find((x) => x.placeholder.startsWith('اتركه'));
    input.value = v; input.dispatchEvent(new Event('input', { bubbles: true }));
  }, price);
  if (deposit) await page.fill('input[placeholder="العربون بالجنيه"]', deposit);
  await page.click('.add-btn');
  await page.click('button:has-text("حفظ الفاتورة")');
  await page.waitForFunction(() => location.hash.startsWith('#/invoice?id='));
}
const sheetHas = (sheet, text) => server.rowsOf(sheet).some((r) => r.some((cell) => String(cell).includes(text)));
const noBlankRows = () => [...server.sheets.values()].every((sh) => {
  const last = sh.getLastRow();
  for (let r = 2; r <= last; r++) if (sh.cellAt(r, 1) === '') return false;
  return true;
});

await createInvoice(A, 'عميل فاتورة أولى', '01077777771', '15000', '5000');
await createInvoice(A, 'عميل فاتورة ثانية', '01077777772', '32000', '');
check('الفاتورتان وبنودهما ودفعة العربون وقيد الخزينة وصلت للشيت', server.rowsOf('الفواتير').length === 2 && server.rowsOf('بنود الفواتير').length >= 2
  && server.rowsOf('الدفعات').length === 1 && server.rowsOf('الخزينة').length >= 1);
const firstInvoice = server.call('pull', { sinceRev: null }).stores.invoices.map((e) => e.record).find((i) => i.netContractPiastres === 1500000);
const payId = server.call('pull', { sinceRev: null }).stores.payments[0].record.id;

await go(A, '#/invoices');
await A.locator('table tbody tr', { hasText: 'عميل فاتورة أولى' }).locator('button:has-text("حذف")').click();
check('حذف الفاتورة بتأكيد واحد (بدون سبب ولا كتابة كلمة)', await waitUntil(async () => server.rowsOf('الفواتير').length === 1));
const ids = [firstInvoice.id, payId];
check('وتمحى بنودها ودفعتها وقيدها في الخزينة من الشيت', server.rowsOf('بنود الفواتير').every((r) => r[3] !== firstInvoice.id) && server.rowsOf('الدفعات').length === 0
  && !sheetHas('الخزينة', payId) && !sheetHas('سجل التدقيق', firstInvoice.id) && !sheetHas('سجل التدقيق', payId), JSON.stringify(ids));
check('ولا تبقى صفوف فارغة في أي جدول', noBlankRows());
check('وتختفي من شاشة الفواتير عند الجهاز نفسه', await waitUntil(async () => (await A.locator('table tbody tr', { hasText: 'عميل فاتورة أولى' }).count()) === 0));

// حذف عميل له فاتورة: تُمحى فواتيره وكل شيء كأنه لم يكن
await go(A, '#/customers');
await A.locator('table tbody tr', { hasText: 'عميل فاتورة ثانية' }).locator('button:has-text("حذف")').click();
check('رسالة التأكيد تذكر الفواتير المرتبطة ولا تطلب كتابة كلمة', await waitUntil(async () => (A.lastDialog || '').includes('1 فاتورة') && !A.lastDialog.includes('اكتب')), A.lastDialog);
check('حذف العميل يمحو فاتورته وبنودها وتدقيقه من الشيت', await waitUntil(async () => !(await serverCustomers()).includes('عميل فاتورة ثانية') && server.rowsOf('الفواتير').length === 0
  && server.rowsOf('بنود الفواتير').length === 0));
check('ولا يبقى أي أثر لاسمه في أي جدول ولا صفوف فارغة', !['العملاء', 'الفواتير', 'سجل التدقيق', 'الخزينة', 'الدفعات'].some((n) => sheetHas(n, 'عميل فاتورة ثانية')) && noBlankRows());
check('والكتابة بعد الحذف تستمر في الصف التالي مباشرة بلا فجوة', (await (async () => { await addCustomer(A, 'بعد الحذف', '01088888888'); return waitUntil(async () => (await serverCustomers()).includes('بعد الحذف')); })()) && noBlankRows());

// ===== فتح سريع من النسخة المخزنة حتى لو الشيت بطيء =====
serverDelay = 6000;
const started = Date.now();
await A.reload();
await ready(A);
const elapsed = Date.now() - started;
check(`الفتح بالنسخة المخزنة لا ينتظر الشيت البطيء (${elapsed}ms)`, elapsed < 4500, `${elapsed}`);
check('والبيانات ظاهرة فوراً', (await (async () => { await go(A, '#/customers'); return customerNames(A); })()).includes('عميل ثاني بلا نت'));
serverDelay = 0;


// ===== مفتاح الدخول داخل الكود: يعمل النظام عادياً بلا أي شاشة دخول =====
const silentUrl = buildApp(server.password);
const C = await openDevice('C', { login: false, url: silentUrl });
let sawGate = false;
C.on('framenavigated', () => {});
const watcher = setInterval(async () => { if (await C.locator('.gate input[type=password]').count().catch(() => 0)) sawGate = true; }, 40);
await ready(C);
clearInterval(watcher);
check('بوجود المفتاح في الكود: لا تظهر شاشة دخول ويفتح النظام عادياً', !sawGate && (await C.locator('#nav a').count()) > 0);
check('وتُحمَّل بياناته كاملة', (await (async () => { await go(C, '#/customers'); return customerNames(C); })()).includes('بعد الحذف'));
await addCustomer(C, 'من جهاز بلا دخول', '01099999999');
check('ويحفظ ويصل للشيت كالمعتاد', await waitUntil(async () => (await serverCustomers()).includes('من جهاز بلا دخول')));
check('ولا يظهر في الواجهة أي ذكر لـ Google أو الشيت أو Apps Script', !/google|sheets|apps script|الشيت/i.test(await C.evaluate(() => document.body.innerText)));
const D = await openDevice('D', { login: false, url: buildApp('مفتاح-خاطئ') });
check('مفتاح خاطئ في الكود: تظهر شاشة الدخول كاحتياط', await D.locator('.gate input[type=password]').waitFor({ timeout: 8000 }).then(() => true, () => false));


// ===== خادم مفتوح بلا كلمة مرور والإعداد فارغ: يفتح النظام مباشرة بلا أي نافذة =====
const openServer = createAppsScript({ requireLogin: false });
const E = await openDevice('E', { login: false, url: appUrl, srv: openServer });
let gateSeen = false;
const gateWatcher = setInterval(async () => { if (await E.locator('.gate input[type=password]').count().catch(() => 0)) gateSeen = true; }, 30);
await ready(E);
clearInterval(gateWatcher);
check('بلا كلمة مرور وبلا مفتاح: يفتح النظام مباشرة ولا تظهر أي نافذة دخول', !gateSeen && (await E.locator('#nav a').count()) > 0);
await addCustomer(E, 'دخول مباشر', '01011223344');
check('ويحفظ في الشيت كالمعتاد', await waitUntil(async () => openServer.call('pull', { sinceRev: null }).stores.customers.some((e) => e.record.name === 'دخول مباشر')));
await E.reload();
await ready(E);
check('وإعادة الفتح تعمل مباشرة بالبيانات المحفوظة', (await customerNames(E)).includes('دخول مباشر') && (await E.locator('.gate input[type=password]').count()) === 0);

check('لا أخطاء جافاسكربت في أي جهاز', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(bad ? `\n${bad} اختبار فشل` : '\nكل اختبارات التخزين على Google Sheets نجحت');
process.exit(bad ? 1 : 0);
