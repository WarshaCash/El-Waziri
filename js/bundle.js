/* © XERNEL0x58 — جميع الحقوق محفوظة. ملف مولَّد من build.py — لا تعدّله يدوياً */
(() => { 'use strict'; const __m = {};
__m["core/dom"] = (() => {
function el(t, props = {}, ...kids) { const e = Object.assign(document.createElement(t), props); e.append(...kids); return e; }

return {el};
})();
__m["ui/dialog"] = (() => {
// حوارات التأكيد والإدخال والتنبيه بتصميم النظام (بديل confirm/prompt/alert الأصلية للمتصفح).
// كل دالة تعيد Promise: confirmDialog → true|false، promptDialog → نص|null، alertDialog → undefined.
// مفاتيح: Esc = إلغاء، Enter = تأكيد، Tab محصور داخل الحوار، والتركيز يعود لما كان عليه عند الإغلاق.
const {el} = __m["core/dom"];

const STAY = Symbol('stay');   // يعيدها run() ليبقى الحوار مفتوحاً (مثلاً عند فشل التحقق)
let seq = 0;
let chain = Promise.resolve();   // حوار واحد في كل مرة: الباقي ينتظر دوره

const FOCUSABLE = 'button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),'
  + '[href],[tabindex]:not([tabindex="-1"])';

/** نص متعدد الأسطر → فقرات (textContent فقط: لا يُفسَّر أي HTML). */
const paragraphs = (message) => String(message ?? '').split('\n')
  .filter((line) => line.trim()).map((line) => el('p', { textContent: line }));

function show({ title, message, danger = false, role = 'dialog', field = null, actions, focus }) {
  return new Promise((resolve) => {
    const id = `dlg${++seq}`;
    const previous = document.activeElement;
    let layer;
    const done = (value) => {
      document.removeEventListener('keydown', onKey, true);
      layer.remove();
      document.documentElement.classList.remove('dlg-open');
      if (previous?.isConnected) previous.focus?.();
      resolve(value);
    };
    const buttons = actions.map((action) => el('button', {
      type: 'button',
      className: `btn${action.primary ? (danger ? ' danger' : '') : ' light'}`,
      textContent: action.text,
      onclick: () => { const value = action.run(); if (value !== STAY) done(value); },
    }));
    const primary = buttons[actions.findIndex((a) => a.primary)];
    const box = el('div', { className: `dlg${danger ? ' danger' : ''}`, id },
      el('div', { className: 'dlg-head' }, el('h3', { id: `${id}-t`, textContent: title })),
      el('div', { className: 'dlg-body', id: `${id}-d` }, ...paragraphs(message), ...(field ? [field.node] : [])),
      el('div', { className: 'dlg-foot' }, ...buttons));
    box.setAttribute('role', role);
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', `${id}-t`);
    box.setAttribute('aria-describedby', `${id}-d`);
    layer = el('div', { className: 'dlg-layer no-print', onmousedown: (e) => { if (e.target === layer) cancelOut(); } }, box);

    const cancelOut = () => { const cancel = actions.find((a) => a.cancel); done(cancel ? cancel.run() : undefined); };

    function onKey(e) {
      if (e.key === 'Tab') e.stopPropagation();   // لا يلتقطه حابس التركيز الخاص بنافذة تحته
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelOut(); return; }
      const onControl = e.target.tagName === 'BUTTON' || e.target.tagName === 'TEXTAREA';
      if (e.key === 'Enter' && !onControl) { e.preventDefault(); e.stopPropagation(); primary.click(); return; }
      if (e.key !== 'Tab') return;
      const nodes = [...box.querySelectorAll(FOCUSABLE)];
      if (!nodes.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    document.addEventListener('keydown', onKey, true);
    document.documentElement.classList.add('dlg-open');
    document.body.append(layer);
    (focus === 'field' ? field.input : focus === 'cancel' ? buttons[actions.findIndex((a) => a.cancel)] : primary)?.focus();
  });
}

const queued = (task) => { const result = chain.then(task); chain = result.catch(() => {}); return result; };

/** تأكيد: true عند الموافقة، false عند الإلغاء/Esc/النقر خارج الحوار. التركيز الافتراضي على «إلغاء» في العمليات الخطرة. */
function confirmDialog({ title = 'تأكيد', message, confirmText = 'تأكيد', cancelText = 'إلغاء', danger = false } = {}) {
  return queued(() => show({
    title, message, danger, role: danger ? 'alertdialog' : 'dialog', focus: danger ? 'cancel' : 'primary',
    actions: [{ text: confirmText, primary: true, run: () => true }, { text: cancelText, cancel: true, run: () => false }],
  }));
}

/** إدخال نص: يعيد النص المكتوب أو null عند الإلغاء. required يمنع الفراغ برسالة داخل الحوار. */
function promptDialog({
  title = 'إدخال', message = '', label = '', value = '', placeholder = '', required = false,
  confirmText = 'موافق', cancelText = 'إلغاء', danger = false,
} = {}) {
  return queued(() => {
    const input = el('input', { value, placeholder, autocomplete: 'off', maxLength: 300 });
    const error = el('div', { className: 'err dlg-err', role: 'alert' });
    const node = el('label', { className: 'f dlg-field' }, label ? `${label} ` : '', input, error);
    return show({
      title, message, danger, field: { node, input }, focus: 'field',
      actions: [
        { text: confirmText, primary: true, run: () => {
          const text = input.value.trim();
          if (required && !text) { error.textContent = 'هذا الحقل مطلوب'; input.focus(); return STAY; }
          return text;
        } },
        { text: cancelText, cancel: true, run: () => null },
      ],
    });
  });
}

/** تنبيه بزر واحد. */
function alertDialog({ title = 'تنبيه', message, buttonText = 'حسناً' } = {}) {
  return queued(() => show({
    title, message, role: 'alertdialog', focus: 'primary',
    actions: [{ text: buttonText, primary: true, cancel: true, run: () => undefined }],
  }));
}

return {confirmDialog, promptDialog, alertDialog};
})();
__m["core/formatters"] = (() => {
const AR = '٠١٢٣٤٥٦٧٨٩';
/** يحوّل نص مبلغ بالجنيه إلى قروش (عدد صحيح) دون أخطاء الفاصلة العائمة. */
function parsePiastres(input) {
  const s = String(input).trim().replace(/[٠-٩]/g, d => AR.indexOf(d)).replace(/[,٬]/g, '').replace('٫', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new Error('مبلغ غير صالح');
  const [a, b = ''] = s.split('.');
  return parseInt(a, 10) * 100 + parseInt((b + '00').slice(0, 2), 10);
}
/** نص مبلغ للعرض داخل حقل إدخال: بفواصل آلاف وبلا كسور صفرية (150000 قرش → 1,500). */
const moneyInputText = p => (p / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
/** مبلغ بأرقام لاتينية موحّدة بلا كسور صفرية: 3,000 ج.م — 3,000.50 ج.م */
const formatEGP = p => { const a = Math.abs(p), fr = a % 100; return (p < 0 ? '−' : '') + Math.floor(a / 100).toLocaleString('en-US') + (fr ? '.' + String(fr).padStart(2, '0') : '') + ' ج.م'; };
/** 2026-11-14 → 14 / 11 / 2026 */
const formatDate = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]} / ${m[2]} / ${m[1]}` : (iso || '—'); };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));
const nowISO = () => new Date().toISOString();
/** تاريخ اليوم بالتوقيت المحلي YYYY-MM-DD (toISOString يعطي توقيت UTC فيتأخر يوماً بعد منتصف الليل في مصر). */
const localToday = () => {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

return {parsePiastres, moneyInputText, formatEGP, formatDate, uid, nowISO, localToday};
})();
__m["infrastructure/db/schema"] = (() => {
// مخطط قاعدة البيانات: أسماء المخازن وفهارسها والترحيلات المرقمة. لا يعرف شيئاً عن الاتصال.
// اسم فريد للنظام: على github.io كل المستودعات تشترك في نفس الـ origin وبالتالي في نفس قواعد IndexedDB،
// فاسم عام مثل workshopDB قد يكون محجوزاً بإصدار أعلى من مشروع آخر ويُسقط النظام عند الفتح (VersionError).
const DATABASE_NAME = 'elwaziri-workshop-db';
const DATABASE_VERSION = 1;

/** مخازن السجلات: اسم المخزن ← الحقول المفهرسة. */
const INDEXED_STORES = {
  customers: ['name', 'phone'],
  invoices: ['customerId', 'invoiceDate', 'status'],
  invoiceItems: ['invoiceId'],
  payments: ['invoiceId', 'customerId', 'paidAt'],
  installments: ['invoiceId', 'dueDate'],
  treasuries: [],
  cashTransactions: ['treasuryId', 'date', 'refId'],
  expenses: ['date'],
  otherIncome: ['date'],
  settlements: ['customerId'],
  auditLogs: ['at'],
  printSnapshots: ['invoiceId', 'printedAt'],
};

/** مخازن «مفتاح ← قيمة» (الإعدادات والملفات والبيانات الوصفية). */
const KEYED = ['settings', 'files', 'metadata'];
const STORE_NAMES = [...Object.keys(INDEXED_STORES), ...KEYED];

/** ترحيلات مرقمة: تضيف فقط ولا تمسح بيانات المستخدم. أضف رقماً جديداً عند أي تغيير في المخطط. */
const migrations = {
  1(db) {
    for (const [name, indexes] of Object.entries(INDEXED_STORES)) {
      const store = db.createObjectStore(name, { keyPath: 'id' });
      indexes.forEach((index) => store.createIndex(index, index));
      if (name === 'payments') store.createIndex('opId', 'opId', { unique: true });
    }
    for (const name of KEYED) db.createObjectStore(name, { keyPath: 'key' });
  },
};

return {DATABASE_NAME, DATABASE_VERSION, KEYED, STORE_NAMES, migrations};
})();
__m["core/notify"] = (() => {
// تنبيه من طبقات لا تعرف الواجهة (مثل قاعدة البيانات): يُرسَل حدثاً تلتقطه الواجهة وتعرضه بحوارها.
// إن لم يلتقطه أحد (أو لا توجد نافذة أصلاً) يُستعمل alert إن وُجدت كحل أخير حتى لا يضيع التنبيه.
function notify(message) {
  const host = globalThis;
  if (typeof host.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    const handled = !host.dispatchEvent(new CustomEvent('app:notice', { cancelable: true, detail: { message } }));
    if (handled) return;
  }
  host.alert?.(message);
}

return {notify};
})();
__m["infrastructure/db/connection"] = (() => {
// الاتصال بقاعدة IndexedDB وتحويل طلباتها إلى Promise. لا منطق عمل هنا.
const {DATABASE_NAME, DATABASE_VERSION, migrations} = __m["infrastructure/db/schema"];
const {notify} = __m["core/notify"];

let opening = null;

function upgrade(event, db) {
  for (let version = event.oldVersion + 1; version <= event.newVersion; version++) migrations[version](db);
}

function openDB() {
  if (opening) return opening;
  const attempt = new Promise((resolve, reject) => {
    const req = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    req.onupgradeneeded = (event) => upgrade(event, req.result);
    // التحديث معلّق لأن نافذة أخرى للنظام ما زالت تفتح الإصدار القديم: يكتمل الفتح تلقائياً حين تُغلق
    req.onblocked = () => notify('أغلق بقية نوافذ النظام المفتوحة في المتصفح ليكتمل تحديث قاعدة البيانات.');
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        opening = null;
        notify('تم تحديث النظام في تبويب آخر، أعد تحميل الصفحة.');
      };
      db.onclose = () => { opening = null; }; // أغلقها المتصفح من نفسه (نفاد التخزين أو مسح البيانات): يُعاد الفتح عند أول طلب
      resolve(db);
    };
    req.onerror = () => reject(new Error('تعذّر فتح قاعدة البيانات: ' + (req.error?.message || '')));
  });
  opening = attempt;
  // فشل الفتح لا يُحفظ: الطلب التالي يحاول من جديد بدل أن يبقى الوعد المرفوض إلى أن تُعاد الصفحة
  attempt.catch(() => { if (opening === attempt) opening = null; });
  return attempt;
}

/** ينتظر نتيجة طلب IndexedDB واحد. */
const request = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

/** ينتظر اكتمال المعاملة، ويرفض إن أُلغيت. */
const finished = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = resolve;
  tx.onabort = () => reject(tx.error || new Error('أُلغيت المعاملة'));
});

return {openDB, request, finished};
})();
__m["infrastructure/sync/journal"] = (() => {
// يلتقط كل ما تكتبه المعاملة (add/put/delete) مع الصورة السابقة للسجل (للتراجع إن فشل التأكيد على الشيت)، دون تغيير سلوكها.
const bindIfFunction = (target, prop) => {
  const value = target[prop];
  return typeof value === 'function' ? value.bind(target) : value;
};

function journalStore(store, name, ops) {
  const idField = store.keyPath;
  const record = (value, req) => ops.push({ store: name, op: 'put', id: value[idField], record: structuredClone(value), prior: req });
  const write = (method) => (value, ...rest) => {
    const prior = store.get(value[idField]);
    const req = store[method](value, ...rest);
    record(value, prior);
    return req;
  };
  const wrapped = {
    add: write('add'),
    put: write('put'),
    delete: (id) => {
      const prior = store.get(id);
      const req = store.delete(id);
      ops.push({ store: name, op: 'delete', id, prior });
      return req;
    },
    clear: () => { const req = store.clear(); ops.push({ store: name, op: 'snapshot' }); return req; },
  };
  return new Proxy(store, {
    get: (target, prop) => (Object.hasOwn(wrapped, prop) ? wrapped[prop] : bindIfFunction(target, prop)),
  });
}

/** يعيد معاملة بديلة تسجّل كتاباتها في ops، وبقية وظائفها كما هي. */
function journalTransaction(tx, ops) {
  return new Proxy(tx, {
    get: (target, prop) => (prop === 'objectStore'
      ? (name) => journalStore(target.objectStore(name), name, ops)
      : bindIfFunction(target, prop)),
  });
}

/** بعد اكتمال المعاملة: يحوّل طلبات القراءة السابقة إلى قيم (before = السجل قبل الكتابة، أو null إن كان جديداً). */
function settleJournal(ops) {
  return ops.map(({ prior, ...op }) => (prior ? { ...op, before: prior.result ?? null } : op));
}

return {journalTransaction, settleJournal};
})();
__m["infrastructure/sync/changeFeed"] = (() => {
// نقطة الربط الوحيدة بين طبقة قاعدة البيانات ومحرك Google Sheets، دون أن تعرف القاعدة شيئاً عن المحرك.
//  • runExclusive: تنفيذ أي كتابة بالتسلسل مع السحب من الشيت (حتى لا يتداخلا).
//  • commitChanges: بعد نجاح الكتابة محلياً تُسجَّل في الطابور الدائم ويُرسَل للشيت في الخلفية (الحفظ لا ينتظر الشبكة).
let hooks = null;

const installCloudHooks = (installed) => { hooks = installed; };

/** يمرّر العمل عبر طابور الكتابة المشترك إن كان الشيت مفعّلاً، وإلا ينفّذه مباشرة. */
const runExclusive = (task) => (hooks ? hooks.runExclusive(task) : task());

/** changes: [{ store, op: 'put' | 'delete' | 'snapshot', id, record, before }]. */
async function commitChanges(changes) {
  if (hooks && changes.length) await hooks.commit(changes);
}

return {installCloudHooks, runExclusive, commitChanges};
})();
__m["infrastructure/db/transaction"] = (() => {
const {openDB, finished} = __m["infrastructure/db/connection"];
const {journalTransaction, settleJournal} = __m["infrastructure/sync/journal"];
const {runExclusive, commitChanges} = __m["infrastructure/sync/changeFeed"];

async function runWrite(storeNames, work) {
  const db = await openDB();
  const tx = db.transaction(storeNames, 'readwrite');
  const completion = finished(tx);
  const journal = [];
  try {
    const result = await work(journalTransaction(tx, journal));
    await completion;
    await commitChanges(settleJournal(journal));
    return result;
  } catch (error) {
    try { tx.abort(); } catch { /* المعاملة انتهت بالفعل */ }
    await completion.catch(() => {});
    throw error;
  }
}

/**
 * ينفّذ عملاً داخل معاملة كتابة واحدة: إن نجح اكتملت المعاملة كلها، وإن فشل أي شيء أُلغيت كلها
 * ولا يبقى منها أثر (هذه هي الذرّية التي تعتمد عليها الحسابات والخزينة).
 * مع Google Sheets: يعود الحفظ فور اكتماله على هذا الجهاز (دون انتظار الشيت)، ويُرسل للشيت في الخلفية عبر طابور دائم.
 * work(tx) تعيد نتيجة العملية.
 */
const inTransaction = (storeNames, work) => runExclusive(() => runWrite(storeNames, work));

return {inTransaction};
})();
__m["infrastructure/db/store"] = (() => {
// قراءات عامة بسيطة على أي مخزن، وقيم الإعدادات «مفتاح ← قيمة».
const {nowISO} = __m["core/formatters"];
const {openDB, request} = __m["infrastructure/db/connection"];
const {inTransaction} = __m["infrastructure/db/transaction"];

const readStore = async (name) => (await openDB()).transaction(name).objectStore(name);

const getAll = async (store) => request((await readStore(store)).getAll());
const count = async (store) => request((await readStore(store)).count());
const get = async (store, id) => request((await readStore(store)).get(id));
const getByIndex = async (store, index, key) => request((await readStore(store)).index(index).getAll(key));

async function getKV(store, key, fallback) {
  const record = await get(store, key);
  return record ? record.value : fallback;
}

/** كتابة قيمة إعداد: تمر عبر inTransaction فتُسجَّل للمزامنة مثل أي كتابة أخرى. */
const setKV = (store, key, value) => inTransaction([store], (tx) => {
  tx.objectStore(store).put({ key, value, updatedAt: nowISO() });
});

return {getAll, count, get, getByIndex, getKV, setKV};
})();
__m["infrastructure/db/records"] = (() => {
// بناء السجلات المشتركة: ختم الإنشاء، وسجل التدقيق، وحركة الخزينة، والقيد العكسي.
const {uid, nowISO} = __m["core/formatters"];
const {request} = __m["infrastructure/db/connection"];

const LOCAL_USER = 'محلي';

/** يضيف المعرّف وتواريخ الإنشاء والتعديل والمستخدم لأي سجل جديد. */
const stamp = (record) => ({ id: uid(), createdAt: nowISO(), updatedAt: nowISO(), createdBy: LOCAL_USER, ...record });

/** يسجّل حدثاً في سجل التدقيق ضمن المعاملة الجارية. */
function audit(tx, action, refType, refId, details) {
  tx.objectStore('auditLogs').put({ id: uid(), at: nowISO(), user: LOCAL_USER, action, refType, refId, details });
}

/** يكتب دفعة وحركة خزينة «قبض» مقابلة لها (ضمن معاملة جارية تشمل المخزنين). */
function insertPayment(tx, payment) {
  tx.objectStore('payments').add(payment);
  tx.objectStore('cashTransactions').add(stamp({
    type: 'receipt', sign: 1, label: 'دفعة عميل', refType: 'payment', refId: payment.id,
    treasuryId: payment.treasuryId, amountPiastres: payment.amountPiastres, date: payment.paidAt,
  }));
}

/** عميل جديد يُنشأ أثناء حفظ/تعديل فاتورة: يتحقق من بياناته أولاً. يعيد null إن لم يُطلب عميل جديد. */
function cleanNewCustomer(input, normalizePhone) {
  if (!input) return null;
  const customer = { name: String(input.name || '').trim(), phone: input.phone ? normalizePhone(input.phone) : '' };
  if (customer.name.length < 2) throw new Error('اسم العميل مطلوب');
  return customer;
}

function insertCustomerViaInvoice(tx, fields) {
  const customer = stamp({ ...fields });
  tx.objectStore('customers').add(customer);
  audit(tx, 'إضافة عميل', 'customer', customer.id, { name: customer.name, viaInvoice: true });
  return customer;
}

/** إشارة القيد العكسي لحركة: عكس إشارة حركتها الأصلية في الخزينة. */
async function reversalSign(tx, refType, refId) {
  const entries = await request(tx.objectStore('cashTransactions').index('refId').getAll(refId));
  const original = entries.find((entry) => entry.type !== 'reversal');
  if (!original) return refType === 'expense' ? -1 : 1;
  return -(original.sign ?? (original.type === 'expense' ? -1 : 1));
}

const reversalEntry = (fields) => stamp({ type: 'reversal', ...fields });

return {stamp, audit, insertPayment, cleanNewCustomer, insertCustomerViaInvoice, reversalSign, reversalEntry};
})();
__m["domain/expenses"] = (() => {
// المصروفات: الورشة المصروف عليها، التحقق من المدخلات، والتجميع الشهري. دوال نقية (بلا واجهة ولا قاعدة بيانات).
const DEFAULT_BUSINESS_NAME = 'معرض و ورشة أولاد الحاج حمادة نافع وزيري';

/** جهات الصرف: كل مصروف جديد يخصّ ورشة واحدة منهما. */
const WORKSHOPS = [
  { id: 'carpentry', name: 'ورشة النجارة' },
  { id: 'paint', name: 'ورشة الدهانات' },
];
const UNASSIGNED = 'غير محدد'; // مصروفات سُجّلت قبل إضافة خانة الورشة
const MONTH_NAMES = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

const workshopName = (id) => WORKSHOPS.find((w) => w.id === id)?.name || UNASSIGNED;
const businessNameFrom = (printBiz) => String(printBiz?.name || '').trim() || DEFAULT_BUSINESS_NAME;

const isMonth = (ym) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(ym));
/** الشهر YYYY-MM من تاريخ YYYY-MM-DD. */
const monthOf = (date) => String(date || '').slice(0, 7);

function parts(ym) {
  if (!isMonth(ym)) throw new Error('شهر غير صالح');
  const [year, month] = ym.split('-').map(Number);
  return { year, month };
}
/** نوفمبر 2026 */
const monthLabel = (ym) => { const { year, month } = parts(ym); return `${MONTH_NAMES[month - 1]} ${year}`; };
const monthName = (ym) => MONTH_NAMES[parts(ym).month - 1];
/** من أول الشهر إلى آخر يوم فيه (28 أو 29 أو 30 أو 31). */
function monthBounds(ym) {
  const { year, month } = parts(ym);
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(days).padStart(2, '0')}`, days };
}
/** الشهر السابق (-1) أو التالي (+1). */
function shiftMonth(ym, by) {
  const { year, month } = parts(ym);
  const d = new Date(Date.UTC(year, month - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function isRealDate(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return false;
  const [y, mo, d] = [+m[1], +m[2], +m[3]], date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** يتحقق من مصروف جديد ويعيده منظَّفاً؛ يرمي رسالة عربية مفهومة عند أي نقص. */
function validateExpense(input) {
  const date = String(input?.date || '').trim(), category = String(input?.category || '').trim();
  const workshop = String(input?.workshop || ''), amount = input?.amountPiastres;
  if (!isRealDate(date)) throw new Error('التاريخ مطلوب وبصيغة صحيحة');
  if (!category) throw new Error('البند مطلوب');
  if (category.length > 100) throw new Error('اسم البند طويل جداً');
  if (!WORKSHOPS.some((w) => w.id === workshop)) throw new Error('حدد الورشة: النجارة أو الدهانات');
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('المبلغ يجب أن يكون أكبر من صفر');
  return { date, category, workshop, amountPiastres: amount, notes: String(input?.notes || '').trim() };
}

const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
/** المصروفات الفعّالة لشهر واحد مرتبة بالتاريخ (الملغاة بقيد عكسي لا تُحسب). */
const monthExpenses = (expenses, ym) => expenses.filter((e) => e.status === 'active' && monthOf(e.date) === ym).sort(byDate);

/** إجمالي وعدد لكل ورشة؛ «غير محدد» يظهر فقط إن وُجدت مصروفات قديمة بلا ورشة. */
function summarizeExpenses(list) {
  const groups = WORKSHOPS.map((w) => ({ id: w.id, name: w.name, count: 0, total: 0 }));
  const other = { id: '', name: UNASSIGNED, count: 0, total: 0 };
  for (const e of list) {
    const group = groups.find((g) => g.id === e.workshop) || other;
    group.count += 1;
    group.total += e.amountPiastres;
  }
  if (other.count) groups.push(other);
  return { count: list.length, total: groups.reduce((sum, g) => sum + g.total, 0), byWorkshop: groups };
}

/** الشهور التي فيها مصروفات فعّالة، الأحدث أولاً، مع ملخص كل شهر. */
function expenseMonths(expenses) {
  const months = [...new Set(expenses.filter((e) => e.status === 'active').map((e) => monthOf(e.date)).filter(isMonth))];
  return months.sort().reverse().map((ym) => ({ ym, ...summarizeExpenses(monthExpenses(expenses, ym)) }));
}

return {WORKSHOPS, workshopName, businessNameFrom, isMonth, monthOf, monthLabel, monthName, monthBounds, shiftMonth, validateExpense, monthExpenses, summarizeExpenses, expenseMonths};
})();
__m["infrastructure/repositories/ledgerRepository"] = (() => {
// الدفعات والمصروفات والإيرادات وقيود الإلغاء: كل عملية ذرّية مع حركة الخزينة والتدقيق.
const {nowISO} = __m["core/formatters"];
const {request} = __m["infrastructure/db/connection"];
const {inTransaction} = __m["infrastructure/db/transaction"];
const {stamp, audit, insertPayment, reversalSign, reversalEntry} = __m["infrastructure/db/records"];
const {validateExpense, workshopName} = __m["domain/expenses"];

/** دفعة ذرية: الدفعة + حركة الخزينة + التدقيق في معاملة واحدة؛ opId فريد يمنع التكرار. */
async function addPayment(input) {
  try {
    const payment = await inTransaction(['payments', 'cashTransactions', 'auditLogs'], (tx) => {
      const record = stamp({ status: 'active', ...input });
      insertPayment(tx, record);
      audit(tx, 'تسجيل دفعة', 'payment', record.id, { amount: record.amountPiastres });
      return record;
    });
    return { ok: true, payment };
  } catch (error) {
    if (error?.name === 'ConstraintError') return { ok: false, duplicate: true };
    throw error;
  }
}

const MONEY_KINDS = {
  expense: { store: 'expenses', sign: -1, auditAction: 'تسجيل مصروف' },
  income: { store: 'otherIncome', sign: 1, auditAction: 'تسجيل إيراد' },
};

/** مصروف أو إيراد آخر: السجل + حركة الخزينة + التدقيق في معاملة واحدة. المصروف يُشترط له تحديد الورشة. */
async function addMoney(kind, input) {
  const { store, sign, auditAction } = MONEY_KINDS[kind === 'expense' ? 'expense' : 'income'];
  const clean = kind === 'expense' ? validateExpense(input) : null;
  const label = clean ? `${clean.category} — ${workshopName(clean.workshop)}` : input.category || '';
  return inTransaction([store, 'cashTransactions', 'auditLogs'], (tx) => {
    const record = stamp({ status: 'active', ...input, ...clean });
    tx.objectStore(store).add(record);
    tx.objectStore('cashTransactions').add(stamp({
      type: kind, sign, label, refType: kind, refId: record.id,
      treasuryId: 'main', amountPiastres: record.amountPiastres, date: record.date,
    }));
    audit(tx, auditAction, kind, record.id, { amount: record.amountPiastres, ...(clean && { workshop: clean.workshop }) });
    return record;
  });
}

/** تعديل مصروف فعّال: السجل + قيد الخزينة المرتبط به + التدقيق في معاملة واحدة. */
async function updateExpense(id, input) {
  const clean = validateExpense(input);
  const label = `${clean.category} — ${workshopName(clean.workshop)}`;
  return inTransaction(['expenses', 'cashTransactions', 'auditLogs'], async (tx) => {
    const record = await request(tx.objectStore('expenses').get(id));
    if (!record || record.status !== 'active') throw new Error('لا يمكن تعديل مصروف غير فعّال');
    const updated = { ...record, ...clean, updatedAt: nowISO() };
    tx.objectStore('expenses').put(updated);
    const entries = await request(tx.objectStore('cashTransactions').index('refId').getAll(id));
    for (const entry of entries.filter((c) => c.type === 'expense')) {
      const { amountPiastres, date } = clean;
      tx.objectStore('cashTransactions').put({ ...entry, label, amountPiastres, date, updatedAt: nowISO() });
    }
    audit(tx, 'تعديل مصروف', 'expense', id, { amount: clean.amountPiastres, workshop: clean.workshop });
    return updated;
  });
}

const STORE_OF = { payment: 'payments', expense: 'expenses', income: 'otherIncome' };

/** إلغاء حركة مرحّلة بقيد عكسي مع سبب وتاريخ؛ لا حذف ولا تعديل للأصل سوى حالته. */
async function reverseRecord(refType, id, reason) {
  const why = String(reason || '').trim();
  if (!why) throw new Error('سبب الإلغاء مطلوب');
  const store = STORE_OF[refType];
  return inTransaction([store, 'cashTransactions', 'auditLogs'], async (tx) => {
    const record = await request(tx.objectStore(store).get(id));
    if (!record || record.status !== 'active') throw new Error('الحركة غير فعّالة أو غير موجودة');
    const sign = await reversalSign(tx, refType, id);
    tx.objectStore(store).put({ ...record, status: 'reversed', reversedAt: nowISO(), reverseReason: why, updatedAt: nowISO() });
    tx.objectStore('cashTransactions').add(reversalEntry({
      sign, label: 'قيد عكسي: ' + why, refType, refId: id, treasuryId: 'main',
      amountPiastres: record.amountPiastres, date: nowISO().slice(0, 10),
    }));
    audit(tx, 'إلغاء بقيد عكسي', refType, id, { reason: why });
  });
}


return {addPayment, addMoney, updateExpense, reverseRecord};
})();
__m["domain/accounting"] = (() => {
// المصدر الوحيد لكل المعادلات المالية. كل المبالغ بالقروش (أعداد صحيحة).
const sum = a => a.reduce((s, x) => s + x, 0);
const lineTotal = i => i.qty * i.unitPricePiastres;

function invoiceTotals(items, payments, inv) {
  const net = Number.isInteger(inv?.netContractPiastres) ? inv.netContractPiastres : sum(items.map(lineTotal));
  const paid = sum(payments.filter(p => p.status === 'active').map(p => p.amountPiastres));
  return { net, paid, remaining: Math.max(net - paid, 0), credit: Math.max(paid - net, 0) };
}

function validatePayment(p) {
  const e = [];
  if (!Number.isInteger(p.amountPiastres) || p.amountPiastres <= 0) e.push('مبلغ الدفعة يجب أن يكون أكبر من صفر');
  if (!p.paidAt || isNaN(Date.parse(p.paidAt))) e.push('تاريخ الدفعة غير صالح');
  if (!p.method) e.push('طريقة الدفع مطلوبة');
  if (!p.customerId) e.push('العميل مطلوب');
  if (!p.opId) e.push('معرّف العملية مطلوب');
  return e;
}

/** يوم الحركة YYYY-MM-DD فقط: بعض التواريخ تحمل وقتاً كاملاً (مثل createdAt) وبعضها يوماً فقط، ولا يصح ترتيبهما معاً كنصوص مختلفة الطول. */
const dayOf = d => String(d ?? '').slice(0, 10);
/** أولوية الحركات في اليوم الواحد: الفاتورة ثم الدفعة. */
const RANK = { invoice: 1, payment: 2 };

/** كشف حساب زمني: مدين/دائن/رصيد بعد كل حركة (الرصيد الموجب = مستحق على العميل). */
function customerStatement(customer, invoices, itemsByInvoice, payments) {
  const rows = [];
  for (const inv of invoices.filter(i => i.status === 'active'))
    rows.push({ rank: RANK.invoice, date: dayOf(inv.invoiceDate), type: 'فاتورة', ref: inv.id, debit: Number.isInteger(inv.netContractPiastres) ? inv.netContractPiastres : sum((itemsByInvoice[inv.id] || []).map(lineTotal)), credit: 0 });
  for (const p of payments.filter(p => p.status === 'active'))
    rows.push({ rank: RANK.payment, date: dayOf(p.paidAt), type: 'دفعة', ref: p.receiptNo || p.id, debit: 0, credit: p.amountPiastres });
  // التاريخ ثم الأولوية؛ ترتيب Array.sort ثابت فتبقى الحركات المتماثلة بترتيب إدخالها
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.rank - b.rank));
  let bal = 0;
  return rows.map(({ rank, ...r }) => ({ ...r, balance: (bal += r.debit - r.credit) }));
}

const cashSign = t => t.sign ?? (t.type === 'expense' ? -1 : 1);
const treasuryBalance = txs => sum(txs.map(t => cashSign(t) * t.amountPiastres));
function customerBalance(customer, invoices, itemsByInvoice, payments) {
  const s = customerStatement(customer, invoices, itemsByInvoice, payments); return s.length ? s[s.length - 1].balance : 0;
}

return {lineTotal, invoiceTotals, validatePayment, customerStatement, cashSign, treasuryBalance, customerBalance};
})();
__m["core/validators"] = (() => {
const AR = '٠١٢٣٤٥٦٧٨٩';
const toLatinDigits = s => String(s ?? '').replace(/[٠-٩]/g, d => AR.indexOf(d));
/** رقم الهاتف: 11 رقماً بالضبط، أرقام فقط (يقبل الأرقام العربية ويحوّلها). */
function normalizePhone(input) {
  const s = toLatinDigits(input).trim();
  if (!/^\d{11}$/.test(s)) throw new Error('رقم الهاتف يجب أن يكون 11 رقماً بالضبط (أرقام فقط)');
  return s;
}
/** هاتف عند تعديل عميل: الفارغ مقبول فقط لعميل لا هاتف له أصلاً (أُنشئ من فاتورة استثنائية)، وغير ذلك 11 رقماً بالضبط. */
function phoneForUpdate(input, currentPhone) {
  const blank = !String(input ?? '').trim();
  return blank && !currentPhone ? '' : normalizePhone(input);
}
/** توحيد النص العربي للبحث السريع: يتجاهل التشكيل والهمزات والتاء المربوطة والأرقام العربية. */
const normText = s => toLatinDigits(s).toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

return {toLatinDigits, normalizePhone, phoneForUpdate, normText};
})();
__m["ui/ui"] = (() => {
const {el} = __m["core/dom"];
let layer = null, prevFocus = null;
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),'
  + '[tabindex]:not([tabindex="-1"])';
const onKey = e => {
  if (e.key === 'Escape') { closeModal(); return; }
  if (e.key !== 'Tab' || !layer) return;
  const nodes = [...layer.querySelectorAll(FOCUSABLE)].filter(n => !n.hidden && n.offsetParent !== null);
  if (!nodes.length) return;
  const first = nodes[0], last = nodes[nodes.length - 1];
  if (!layer.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
};
const isModalOpen = () => !!layer;
function closeModal() {
  if (!layer) return;
  layer.remove(); layer = null;
  document.removeEventListener('keydown', onKey);
  prevFocus?.focus?.();
}
/** نافذة منبثقة: Esc أو النقر خارجها يغلقها، والتركيز محصور داخلها ويعود لما كان عليه عند الإغلاق. */
function openModal(title, content, { wide = false } = {}) {
  closeModal(); prevFocus = document.activeElement;
  const heading = el('h3', { textContent: title, id: 'modal-title' });
  const x = el('button', { className: 'x', type: 'button', textContent: '×', title: 'إغلاق (Esc)', onclick: closeModal });
  const box = el('div', { className: 'modal' + (wide ? ' wide' : '') }, el('div', { className: 'modal-head' }, heading, x), content);
  box.querySelector('.x').setAttribute('aria-label', 'إغلاق');
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'modal-title');
  layer = el('div', { className: 'modal-layer no-print', onmousedown: e => { if (e.target === layer) closeModal(); } }, box);
  document.body.append(layer); document.addEventListener('keydown', onKey);
  // التركيز على أول حقل إدخال إن وُجد (وإلا زر الإغلاق) ما لم تكن الشاشة قد ركّزت عنصراً بنفسها
  setTimeout(() => {
    if (layer && !layer.contains(document.activeElement)) (layer.querySelector('input,select,textarea') || x).focus();
  }, 0);
  return box;
}
let currentToast = null;
/** إشعار قصير أسفل الشاشة (يُقرأ لقارئ الشاشة). actionText/onAction يضيفان زراً داخل الإشعار (مثل «تراجع»). */
function toast(msg, { actionText, onAction, ms } = {}) {
  currentToast?.close();
  const node = el('div', { className: 'toast no-print' }, el('span', { textContent: msg }));
  node.setAttribute('role', 'status');
  node.setAttribute('aria-live', 'polite');
  let closed = false, timer;
  const close = () => {
    if (closed) return;
    closed = true; clearTimeout(timer);
    node.classList.remove('show'); setTimeout(() => node.remove(), 300);
    if (currentToast?.node === node) currentToast = null;
  };
  const run = async () => { close(); await onAction?.(); };
  if (actionText) node.append(el('button', { type: 'button', className: 'toast-act', textContent: actionText, onclick: run }));
  document.body.append(node);
  setTimeout(() => node.classList.add('show'), 10);
  timer = setTimeout(close, ms ?? (actionText ? 9000 : 3800));
  currentToast = { node, close };
}
/** إشعار بنتيجة عملية مع زر «تراجع» يستدعي onUndo (بديل سؤال التأكيد قبل الحذف). */
function toastUndo(message, onUndo) {
  toast(message, {
    actionText: 'تراجع',
    onAction: async () => { try { await onUndo(); toast('تم التراجع ✓'); } catch (e) { toast(`تعذّر التراجع: ${e.message}`); } },
  });
}
function icon(d) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d); s.append(p); return s; }

return {isModalOpen, closeModal, openModal, toast, toastUndo, icon};
})();
__m["shell/router"] = (() => {
// التوجيه بالـ hash وبناء القائمة الجانبية. لا يعرف أي ميزة بالاسم: الميزات تسجّل نفسها عبر registerFeatures().
//
// وصف الميزة (feature descriptor):
//   routes: [{ path, title, render(view, params), navPath? }]   navPath = العنصر الذي يُضاء في القائمة لهذا المسار
//   nav:    [{ id, label, path, icon, order, sub?: [{ label, path, order? }] }]   عناصر القائمة الرئيسية
//   navSub: [{ parent, label, path, order }]   روابط فرعية تضيفها الميزة داخل مجموعة تملكها ميزة أخرى
//   onStart(): خطاف اختياري يُستدعى مرة عند بدء التطبيق
const routes = new Map();
const navGroups = [];

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

/** تسجيل مسار واحد. */
const route = (path, title, render, navPath = path) => routes.set(path, { title, render, navPath });

/** تسجيل ميزات كاملة: مساراتها وعناصر قائمتها. يُستدعى مرة واحدة عند البدء. */
function registerFeatures(features) {
  for (const feature of features) {
    (feature.routes || []).forEach((r) => route(r.path, r.title, r.render, r.navPath));
    (feature.nav || []).forEach((group) => navGroups.push({ ...group, sub: [...(group.sub || [])] }));
  }
  for (const feature of features) {
    for (const { parent, ...link } of feature.navSub || []) {
      const group = navGroups.find((g) => g.id === parent);
      if (!group) throw new Error(`مجموعة القائمة «${parent}» غير موجودة`);
      group.sub.push(link);
    }
  }
  navGroups.sort(byOrder);
}

const svg = (d) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'ic');
  const p = document.createElementNS(s.namespaceURI, 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
};

function link(href, text, icon) {
  const a = document.createElement('a');
  a.href = '#' + href;
  a.dataset.path = href;
  a.title = text;
  if (icon) a.append(svg(icon));
  const label = document.createElement('span');
  label.className = 'label';
  label.textContent = text;
  a.append(label);
  return a;
}

function buildNav(container) {
  for (const group of navGroups) {
    const item = document.createElement('div');
    item.className = 'nav-item';
    item.append(link(group.path, group.label, group.icon));
    if (group.sub.length) {
      const sub = document.createElement('div');
      sub.className = 'sub';
      group.sub.sort(byOrder).forEach((s) => sub.append(link(s.path, s.label)));
      item.append(sub);
    }
    container.append(item);
  }
}

function markActive(navPath) {
  document.querySelectorAll('#nav a').forEach((a) => {
    const on = a.dataset.path === navPath;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('open', !!n.querySelector('a.active')));
}

const notFound = { title: 'غير موجود', render: (v) => { v.textContent = 'الصفحة غير موجودة.'; } };

async function renderCurrent() {
  const [path, query] = (location.hash.slice(1) || '/').split('?');
  const found = routes.get(path) || notFound;
  markActive(found.navPath || path);
  document.getElementById('title').textContent = found.title;
  const view = document.getElementById('view');
  view.replaceChildren();
  try {
    await found.render(view, new URLSearchParams(query || ''));
  } catch (error) {
    const p = document.createElement('p');
    p.className = 'err';
    p.textContent = error.message;
    view.append(p);
  }
  document.body.classList.remove('open');
}

let running = Promise.resolve();
let latest = 0;

/** تنقّل بالتسلسل: لا يبدأ عرض جديد قبل انتهاء الحالي (فلا تختلط شاشتان)، وإن تلاحقت الطلبات يُعرض الأخير فقط. */
function navigate() {
  const mine = ++latest;
  running = running.then(() => (mine === latest ? renderCurrent() : undefined));
  return running;
}

return {registerFeatures, buildNav, navigate};
})();
__m["features/quickAccess/quick"] = (() => {
const {confirmDialog} = __m["ui/dialog"];
const {el} = __m["core/dom"];
const {getAll} = __m["infrastructure/db/store"];
const {addPayment} = __m["infrastructure/repositories/ledgerRepository"];
const {invoiceTotals, customerBalance, validatePayment} = __m["domain/accounting"];
const {parsePiastres, formatEGP, formatDate, uid} = __m["core/formatters"];
const {normText, toLatinDigits} = __m["core/validators"];
const {openModal, closeModal, isModalOpen, toast} = __m["ui/ui"];
const {navigate} = __m["shell/router"];

async function loadAll() {
  const [c, i, it, p] = await Promise.all([getAll('customers'), getAll('invoices'), getAll('invoiceItems'), getAll('payments')]);
  const by = {}; it.forEach(x => (by[x.invoiceId] ??= []).push(x)); return { c, i, it, p, by };
}
function custData(d, c) {
  const inv = d.i.filter(x => x.customerId === c.id), pay = d.p.filter(x => x.customerId === c.id);
  return { inv, pay, balance: customerBalance(c, inv, d.by, pay) };
}
/** عميل مسدَّد بالكامل = له فاتورة فعّالة على الأقل ورصيده صفر أو دائن. القاعدة محسوبة دائماً (لا علم مخزَّن) فيعود العميل تلقائياً لقائمة الفواتير بمجرد وجود مستحقات عليه من جديد. */
const isSettled = (d, c) => { const { inv, balance } = custData(d, c); return inv.some(i => i.status === 'active') && balance <= 0; };
const balText = b => b > 0 ? `مستحق ${formatEGP(b)}` : b < 0 ? `رصيد دائن ${formatEGP(-b)}` : 'لا مستحقات';
const today = () => new Date().toISOString().slice(0, 10);
const lab = (t, i) => el('label', { className: 'f' }, t + ' ', i);
const PAGES = [['إنشاء فاتورة جديدة', '/invoices/new'], ['فاتورة استثنائية', '/invoices/exceptional'], ['جميع الفواتير', '/invoices'], ['العملاء', '/customers'], ['الأرشيف', '/archive'], ['الحسابات', '/accounts'], ['الخزينة والمصروفات', '/treasury'], ['التقارير', '/reports'], ['الأقسام والاستايلات', '/catalog'], ['الإعدادات والنسخ الاحتياطي', '/settings']];

/** بحث سريع: عميل بالاسم/الهاتف أو شاشة. mode=collect يجعل Enter يفتح التحصيل مباشرة. */
async function openPalette(mode = 'search') {
  const d = await loadAll();
  const input = el('input', { className: 'pal-input', autocomplete: 'off', placeholder: mode === 'collect' ? 'اكتب اسم العميل أو هاتفه للتحصيل…' : 'ابحث عن عميل بالاسم أو الهاتف، أو اكتب اسم شاشة…' });
  const list = el('div', { className: 'pal-list' }); let sel = 0, shown = [];
  const go = p => { closeModal(); location.hash = '#' + p; };
  const collect = r => { closeModal(); openCollect(r.c.id); };
  const act = r => { if (!r) return; if (r.type === 'page') go(r.p); else if (mode === 'collect') collect(r); else go(`/customer?id=${r.c.id}`); };
  const small = (t, f) => el('button', { className: 'btn sm light', type: 'button', textContent: t, onclick: e => { e.stopPropagation(); f(); } });
  const row = (r, i) => r.type === 'page'
    ? el('div', { className: 'pal-row' + (i === sel ? ' sel' : ''), onclick: () => act(r) }, el('div', { className: 'pal-main' }, el('b', { textContent: r.t }), el('span', { className: 'pal-sub', textContent: 'فتح الشاشة' })))
    : el('div', { className: 'pal-row' + (i === sel ? ' sel' : ''), onclick: () => act(r) }, el('div', { className: 'pal-main' }, el('b', { textContent: r.c.name }), el('span', { className: 'pal-sub', textContent: r.c.phone || '' })),
        el('span', { className: 'chip ' + (r.balance > 0 ? 'due' : 'ok'), textContent: balText(r.balance) }),
        el('div', { className: 'acts' }, small('تحصيل', () => collect(r)), small('فاتورة', () => go(`/invoices/new?customer=${r.c.id}`)), small('الملف', () => go(`/customer?id=${r.c.id}`))));
  const draw = () => {
    const q = normText(input.value), digits = toLatinDigits(input.value).replace(/\D/g, '');
    const pages = mode === 'collect' || !q ? [] : PAGES.filter(([t]) => normText(t).includes(q)).map(([t, p]) => ({ type: 'page', t, p }));
    const cs = d.c.map(c => ({ type: 'cust', c, ...custData(d, c) })).filter(x => !q || normText(x.c.name).includes(q) || (digits && (x.c.phone || '').includes(digits)))
      .sort((a, b) => (b.balance > 0) - (a.balance > 0) || a.c.name.localeCompare(b.c.name, 'ar')).slice(0, 8);
    shown = [...pages, ...cs]; sel = Math.max(0, Math.min(sel, shown.length - 1));
    list.replaceChildren(...(shown.length ? shown.map(row) : [el('div', { className: 'empty', textContent: 'لا توجد نتائج.' })]));
    list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  };
  input.oninput = () => { sel = 0; draw(); };
  input.onkeydown = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, shown.length - 1); draw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); act(shown[sel]); }
  };
  openModal(mode === 'collect' ? 'تحصيل دفعة — اختر العميل' : 'بحث سريع', el('div', {}, input, list), { wide: true }); input.focus(); draw();
}

/** تحصيل سريع: اكتب المبلغ واضغط Enter. الافتراضي: أقدم فاتورة بها متبقي. */
async function openCollect(customerId, invoiceId = null) {
  const d = await loadAll(), c = d.c.find(x => x.id === customerId); if (!c) return;
  const { inv, pay, balance } = custData(d, c);
  const open = inv.filter(i => i.status === 'active').map(i => ({ i, t: invoiceTotals(d.by[i.id] || [], pay.filter(p => p.invoiceId === i.id), i) })).sort((a, b) => a.i.invoiceDate.localeCompare(b.i.invoiceDate));
  const remOf = id => id ? (open.find(x => x.i.id === id)?.t.remaining ?? 0) : Math.max(balance, 0);
  const amt = el('input', { className: 'big', placeholder: '0', inputMode: 'decimal', autocomplete: 'off' });
  const target = el('select', {}, el('option', { value: '', textContent: 'على حساب العميل' }), ...open.map(({ i, t }) => el('option', { value: i.id, textContent: `فاتورة ${formatDate(i.invoiceDate)} — متبقي ${formatEGP(t.remaining)}` })));
  target.value = invoiceId || open.find(x => x.t.remaining > 0)?.i.id || '';
  let method = 'نقدي';
  const segs = ['نقدي', 'تحويل', 'أخرى'].map(m => { const b = el('button', { className: 'seg' + (m === method ? ' on' : ''), type: 'button', textContent: m }); b.onclick = () => { method = m; segs.forEach(s => s.classList.toggle('on', s === b)); amt.focus(); }; return b; });
  const fill = el('button', { className: 'btn sm light', type: 'button', textContent: 'سدّد المتبقي', onclick: () => { const r = remOf(target.value); if (r > 0) amt.value = String(r / 100); amt.focus(); } });
  const date = el('input', { type: 'date', value: today() }), rc = el('input', { placeholder: 'رقم سند القبض (اختياري)' }), nt = el('input', { placeholder: 'ملاحظات (اختياري)' });
  const err = el('div', { className: 'err' }), btn = el('button', { className: 'btn', type: 'submit', textContent: 'تحصيل' }); let opId = uid();
  const form = el('form', {}, el('div', { className: 'segs' }, ...segs), lab('المبلغ بالجنيه', amt), el('div', { className: 'row' }, lab('على', target), fill),
    el('details', {}, el('summary', { textContent: 'تفاصيل إضافية' }), el('div', { className: 'row' }, lab('التاريخ', date), rc, nt)), err, btn);
  form.onsubmit = async e => {
    e.preventDefault(); err.textContent = ''; btn.disabled = true;
    try {
      const p = { opId, invoiceId: target.value || null, customerId: c.id, amountPiastres: parsePiastres(amt.value), paidAt: date.value, method, treasuryId: 'main', receiptNo: rc.value.trim() || null, notes: nt.value.trim() || null };
      const errs = validatePayment(p); if (errs.length) throw new Error(errs.join('، '));
      const rem = p.invoiceId ? remOf(p.invoiceId) : null;
      if (rem !== null && p.amountPiastres > rem && !(await confirmDialog({ title: 'مبلغ أكبر من المتبقي', message: `المبلغ أكبر من المتبقي على الفاتورة (${formatEGP(rem)}).\nسيتحول الفرق إلى رصيد دائن للعميل.`, confirmText: 'متابعة التحصيل' }))) { btn.disabled = false; return; }
      const r = await addPayment(p); if (r.duplicate) throw new Error('هذه الدفعة سُجّلت من قبل');
      closeModal(); toast(`تم تحصيل ${formatEGP(p.amountPiastres)} من ${c.name}`); navigate();
    } catch (x) { err.textContent = x.message; btn.disabled = false; }
  };
  openModal(`تحصيل دفعة — ${c.name}`, el('div', { className: 'modal-body' }, el('div', { className: 'modal-info' }, el('span', { className: 'pal-sub', textContent: c.phone || '' }), el('span', { className: 'chip ' + (balance > 0 ? 'due' : 'ok'), textContent: balText(balance) })), form));
  amt.focus();
}

function initShortcuts() {
  document.addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase(), typing = ['input', 'textarea', 'select'].includes(tag) || e.target.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); openPalette(); }
    else if (e.code === 'F2') { e.preventDefault(); openPalette('collect'); }
    else if (e.altKey && e.code === 'KeyN') { e.preventDefault(); location.hash = '#/invoices/new'; }
    else if (e.code === 'Slash' && !e.shiftKey && !typing && !isModalOpen()) { e.preventDefault(); openPalette(); }
  });
}

return {loadAll, custData, isSettled, balText, openPalette, openCollect, initShortcuts};
})();
__m["domain/catalog/roomParts"] = (() => {
// قطع غرف النوم والأطفال وأنواع الأسرّة (بيانات ثابتة يستخدمها منطق التحقق والواجهة).
const BED = ['ميكانيزم', 'سحارة', 'ملل'];
const ROOM_INCLUDES = [
  ['wardrobe', 'دولاب'], ['bed', 'سرير'], ['dresser', 'تسريحة'], ['commode', 'كومودينو'],
  ['bench', 'بانكيت'], ['chair', 'كرسي تسريحة'], ['hanger', 'شماعة'], ['chaise', 'شزلونج'],
];
const KID_INCLUDES = [
  ['wardrobe', 'دولاب'], ['bed', 'سرير'], ['commode', 'كومودينو'],
  ['dresser', 'تسريحة'], ['chair', 'كرسي تسريحة'],
];
const WARDROBE_TYPES = ['ضلفة', 'جرار'];
/** خيارات الشماعة (اختيارية، ويمكن تحديد الاثنين معاً). */
const HANGER_TYPES = ['شماعة', 'شماعة ستاند'];

return {BED, ROOM_INCLUDES, KID_INCLUDES, WARDROBE_TYPES, HANGER_TYPES};
})();
__m["domain/carpenters"] = (() => {
// حسابات النجارين: ما صمّمه كل نجار (بالعدد والأجر) وإجمالي حسابه والمدفوع له والمتبقي. دوال نقية.
// سجل النجار يُحفظ في الإعدادات بمفتاح carpenter:<id>، ودفعاته مصروفات عادية تحمل carpenterId (فتظهر في الخزينة وكشف المصروفات).

/** أنواع العفش التي يُحسب للنجار عدد ما صمّمه منها. */
const CARPENTER_PIECES = ['نوم', 'أطفال', 'مطبخ', 'ركنية', 'مكتبة شاشة', 'جزامة', 'انتريه', 'سفرة', 'دنسوار', 'نيش'];

const {ROOM_INCLUDES, KID_INCLUDES} = __m["domain/catalog/roomParts"];

/** بنود كل عفش التي يصمّمها النجار (مثل مشتملات الغرفة في الفاتورة). المدير يضيف بنوداً أخرى من الشاشة وتُحفظ له. */
const WHOLE = 'قطعة كاملة';
const DEFAULT_PARTS = {
  'نوم': [...ROOM_INCLUDES.map(([, name]) => name), 'غرفة كاملة'],
  'أطفال': [...KID_INCLUDES.map(([, name]) => name), 'غرفة كاملة'],
  'مطبخ': ['ضلفة', 'وحدة أرضية', 'وحدة علوية', 'مطبخ كامل'],
  'انتريه': ['كنبة', 'كرسي', 'ترابيزة', 'انتريه كامل'],
  'سفرة': ['ترابيزة', 'كرسي', 'نيش', 'سفرة كاملة'],
};
/** بنود عفش: الافتراضية ثم ما أضافه المدير (custom = { 'نوم': ['...'] }). */
const partsFor = (piece, custom = {}) => [...new Set([...(DEFAULT_PARTS[piece] || [WHOLE]), ...(custom[piece] || [])])];
const CARPENTER_PARTS_KEY = 'carpenterParts';

const KEY_PREFIX = 'carpenter:';
const carpenterKey = (id) => KEY_PREFIX + id;

/** النجارون من صفوف مخزن الإعدادات، مرتبون بالاسم. */
const carpentersFrom = (settingsRows) => settingsRows
  .filter((row) => String(row.key).startsWith(KEY_PREFIX) && row.value)
  .map((row) => ({ ...row.value, work: row.value.work || [] }))
  .sort((a, b) => a.name.localeCompare(b.name, 'ar'));

const normName = (s) => String(s || '').trim().replace(/\s+/g, ' ');

/** اسم نجار جديد: مطلوب وغير مكرر. */
function validateCarpenterName(name, existing) {
  const clean = normName(name);
  if (clean.length < 2) throw new Error('اكتب اسم النجار');
  if (clean.length > 60) throw new Error('اسم النجار طويل جداً');
  if (existing.some((c) => normName(c.name) === clean)) throw new Error('يوجد نجار بنفس الاسم');
  return clean;
}

/** تسجيل تصميم: النوع من القائمة، العدد صحيح موجب، وأجر القطعة بالقروش أكبر من صفر. */
function validateWork({ date, piece, part, count, unitPiastres, notes }) {
  const partName = String(part || '').trim().replace(/\s+/g, ' ');
  const n = Number(count);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new Error('التاريخ مطلوب');
  if (!CARPENTER_PIECES.includes(piece)) throw new Error('اختر نوع العفش');
  if (!partName) throw new Error('اختر البند الذي صمّمه النجار أو اكتبه');
  if (partName.length > 40) throw new Error('اسم البند طويل جداً');
  if (String(count ?? '').trim() === '' || !Number.isInteger(n) || n < 1) throw new Error('العدد يجب أن يكون عدداً صحيحاً من 1 فأكثر');
  if (!Number.isInteger(unitPiastres) || unitPiastres <= 0) throw new Error('أجر القطعة يجب أن يكون أكبر من صفر');
  return { date, piece, part: partName, count: n, unitPiastres, notes: String(notes || '').trim() };
}

/** عدة بنود لعفش واحد دفعة واحدة: السطور التي بلا عدد تُتجاهل، ولكل سطر فيه عدد يلزم أجر أكبر من صفر. */
function validateWorkLines({ date, piece, lines, notes }) {
  const filled = lines.filter((l) => String(l.count ?? '').trim() !== '' && Number(l.count) !== 0);
  if (!filled.length) throw new Error('اكتب عدد القطع في بند واحد على الأقل');
  const seen = new Set();
  return filled.map((l) => {
    const name = String(l.part || '').trim().replace(/\s+/g, ' ');
    if (!name) throw new Error('اكتب اسم البند الذي أضفته');
    if (seen.has(name)) throw new Error(`البند «${name}» مكرر`);
    seen.add(name);
    if (!Number.isInteger(l.unitPiastres) || l.unitPiastres <= 0) throw new Error(`اكتب أجر القطعة للبند «${name}»`);
    return validateWork({ date, piece, part: name, count: l.count, unitPiastres: l.unitPiastres, notes });
  });
}

const workTotal = (w) => w.count * w.unitPiastres;
const sum = (list) => list.reduce((s, x) => s + x, 0);

/** دفعات النجار الفعّالة (المصروفات غير الملغاة المرتبطة به) بترتيب التاريخ. */
const carpenterPayments = (carpenter, expenses) => expenses
  .filter((e) => e.status === 'active' && e.carpenterId === carpenter.id)
  .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

/** حساب النجار: ما صمّمه لكل نوع، الإجمالي، المدفوع، المتبقي له (لا يقل عن صفر)، وما دُفع مقدماً قبل تنفيذه (overpaid). */
function carpenterAccount(carpenter, expenses) {
  const work = carpenter.work || [];
  const byPiece = CARPENTER_PIECES.map((piece) => {
    const rows = work.filter((w) => w.piece === piece);
    const parts = [...new Set(rows.map((w) => w.part || ''))].map((part) => ({
      part, count: sum(rows.filter((w) => (w.part || '') === part).map((w) => w.count)),
    }));
    return { piece, count: sum(rows.map((w) => w.count)), total: sum(rows.map(workTotal)), parts };
  }).filter((g) => g.count > 0);
  const total = sum(work.map(workTotal));
  const paid = sum(carpenterPayments(carpenter, expenses).map((e) => e.amountPiastres));
  return { byPiece, total, paid, remaining: Math.max(total - paid, 0), overpaid: Math.max(paid - total, 0) };
}

/** آخر أجر سُجّل لهذا البند بالذات عند هذا النجار، أو null إن لم يُسجَّل من قبل (لا يُستعار أجر بند آخر). */
function lastPartRate(carpenter, piece, part) {
  const rows = (carpenter.work || []).filter((w) => w.piece === piece && w.part === part);
  return rows.length ? rows[rows.length - 1].unitPiastres : null;
}

/** عنوان تصميم للعرض: «نوم — دولاب» (أو العفش فقط للسجلات القديمة بلا بند). */
const workTitle = (w) => (w.part ? `${w.piece} — ${w.part}` : w.piece);

return {CARPENTER_PIECES, partsFor, CARPENTER_PARTS_KEY, carpenterKey, carpentersFrom, validateCarpenterName, validateWorkLines, workTotal, carpenterPayments, carpenterAccount, lastPartRate, workTitle};
})();
__m["domain/merchants"] = (() => {
// التجار الذين يشترون عفشاً جاهزاً ويبيعونه لعملائهم: السجلات تُحفظ في الإعدادات (merchant:<id> و merchantInvoice:<id>).
// دوال نقية: التحقق والحسابات.
const {normalizePhone} = __m["core/validators"];

const MERCHANT = 'merchant:';
const INVOICE = 'merchantInvoice:';

const merchantKey = (id) => MERCHANT + id;
const merchantInvoiceKey = (id) => INVOICE + id;

const valuesOf = (rows, prefix) => rows.filter((r) => String(r.key).startsWith(prefix) && r.value).map((r) => r.value);

const merchantsFrom = (rows) => valuesOf(rows, MERCHANT).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
const merchantInvoicesFrom = (rows) => valuesOf(rows, INVOICE)
  .map((inv) => ({ ...inv, items: inv.items || [], payments: inv.payments || [] }))
  .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : String(b.createdAt).localeCompare(String(a.createdAt))));

const clean = (s) => String(s || '').trim().replace(/\s+/g, ' ');

/** بيانات تاجر (جديد أو معدَّل): الاسم مطلوب وغير مكرر، والهاتف 11 رقماً بالضبط، والتاريخ صحيح. existing = بقية التجار. */
function validateMerchant({ name, phone, date }, existing) {
  const n = clean(name);
  if (n.length < 2) throw new Error('اكتب اسم التاجر');
  if (existing.some((m) => clean(m.name) === n)) throw new Error('يوجد تاجر بنفس الاسم');
  const p = normalizePhone(phone);
  if (date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new Error('التاريخ مطلوب');
  return { name: n, phone: p };
}

const sum = (list) => list.reduce((s, x) => s + x, 0);
const itemsSum = (items) => sum(items.map((i) => i.qty * i.unitPricePiastres));

/** الإجمالي والمدفوع والمتبقي لفاتورة تاجر. */
function merchantInvoiceTotals(inv) {
  const paid = sum(inv.payments.filter((p) => p.status === 'active').map((p) => p.amountPiastres));
  return { total: inv.totalPiastres, paid, remaining: Math.max(inv.totalPiastres - paid, 0) };
}

/** مجموع فواتير تاجر واحد. */
function merchantAccount(invoices) {
  const rows = invoices.map(merchantInvoiceTotals);
  return {
    count: rows.length, total: sum(rows.map((r) => r.total)),
    paid: sum(rows.map((r) => r.paid)), remaining: sum(rows.map((r) => r.remaining)),
  };
}

/** يتحقق من فاتورة تاجر قبل الحفظ. */
function validateMerchantInvoice({ date, items, totalPiastres, paidPiastres }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new Error('تاريخ الفاتورة مطلوب');
  if (!items.length) throw new Error('أضف بنداً واحداً على الأقل');
  if (!Number.isInteger(totalPiastres) || totalPiastres <= 0) throw new Error('الإجمالي يجب أن يكون أكبر من صفر');
  if (paidPiastres < 0 || paidPiastres > totalPiastres) throw new Error('المدفوع لا يزيد عن الإجمالي');
  return true;
}

/** يوزّع تحصيلاً من التاجر على فواتيره الأقدم فالأحدث: [{ id, amount }]. يرمي خطأ إن زاد عن المتبقي. */
function allocatePayment(invoices, amountPiastres) {
  if (!Number.isInteger(amountPiastres) || amountPiastres <= 0) throw new Error('اكتب مبلغ التحصيل');
  const open = [...invoices].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((inv) => ({ id: inv.id, left: merchantInvoiceTotals(inv).remaining })).filter((x) => x.left > 0);
  const owed = open.reduce((s, x) => s + x.left, 0);
  if (amountPiastres > owed) throw new Error('المبلغ أكبر من المتبقي على التاجر');
  const out = [];
  let rest = amountPiastres;
  for (const inv of open) {
    if (rest <= 0) break;
    const take = Math.min(inv.left, rest);
    out.push({ id: inv.id, amount: take });
    rest -= take;
  }
  return out;
}

return {merchantKey, merchantInvoiceKey, merchantsFrom, merchantInvoicesFrom, validateMerchant, itemsSum, merchantInvoiceTotals, merchantAccount, validateMerchantInvoice, allocatePayment};
})();
__m["infrastructure/repositories/purgeRepository"] = (() => {
// الحذف النهائي: يمسح الفاتورة (أو العميل بكل فواتيره) مع كل ما يتبعها كأنها لم تكن: البنود والدفعات وقيود الخزينة والأقساط
// ولقطات الطباعة والتسويات وسجل التدقيق الخاص بها، في معاملة واحدة تذهب كلها إلى Google Sheets (فتُزال صفوفها من الجداول).
const {request} = __m["infrastructure/db/connection"];
const {inTransaction} = __m["infrastructure/db/transaction"];
const {carpenterKey} = __m["domain/carpenters"];
const {merchantKey, merchantInvoiceKey} = __m["domain/merchants"];

const STORES = ['customers', 'invoices', 'invoiceItems', 'payments', 'installments', 'cashTransactions',
  'settlements', 'printSnapshots', 'auditLogs'];

const byIndex = (tx, store, index, key) => request(tx.objectStore(store).index(index).getAll(key));
const flat = (lists) => lists.flat();

/** كل سجلات الفواتير المعطاة وما يتبعها، مجمّعة بحسب المخزن. */
async function gatherInvoices(tx, invoiceIds) {
  const per = (store) => Promise.all(invoiceIds.map((id) => byIndex(tx, store, 'invoiceId', id)));
  const [invoiceItems, payments, installments, printSnapshots] = await Promise.all(
    ['invoiceItems', 'payments', 'installments', 'printSnapshots'].map(async (store) => flat(await per(store))),
  );
  return { invoices: invoiceIds, invoiceItems, payments, installments, printSnapshots };
}

/** قيود الخزينة وسجلات التدقيق التي تشير إلى أي معرّف من المعرّفات المحذوفة. */
async function gatherTrail(tx, ids) {
  const wanted = new Set(ids);
  const cash = flat(await Promise.all(ids.map((id) => byIndex(tx, 'cashTransactions', 'refId', id))));
  const logs = (await request(tx.objectStore('auditLogs').getAll()))
    .filter((log) => wanted.has(log.refId) || wanted.has(log.details?.invoiceId) || wanted.has(log.details?.customerId));
  return { cashTransactions: cash, auditLogs: logs };
}

function removeAll(tx, found) {
  for (const [store, list] of Object.entries(found)) {
    for (const entry of list) tx.objectStore(store).delete(typeof entry === 'string' ? entry : entry.id);
  }
}

/** يحذف فاتورة نهائياً مع كل حساباتها: لا أثر لها في النظام ولا في الشيت، ولا يُسجَّل حذفها في أي مكان. */
function deleteInvoiceForever(id) {
  return inTransaction(STORES, async (tx) => {
    const invoice = await request(tx.objectStore('invoices').get(id));
    if (!invoice) throw new Error('الفاتورة غير موجودة');
    const own = await gatherInvoices(tx, [id]);
    const trail = await gatherTrail(tx, [id, ...own.payments.map((p) => p.id), ...own.installments.map((i) => i.id),
      ...own.printSnapshots.map((s) => s.id), ...own.invoiceItems.map((i) => i.id)]);
    removeAll(tx, { ...own, ...trail });
    return { invoiceId: id, payments: own.payments.length, items: own.invoiceItems.length };
  });
}

/** يحذف عميلاً نهائياً مع كل فواتيره ودفعاته وتسوياته وقيودها كأنه لم يكن. */
function deleteCustomerForever(id) {
  return inTransaction(STORES, async (tx) => {
    const customer = await request(tx.objectStore('customers').get(id));
    if (!customer) throw new Error('العميل غير موجود');
    const invoices = await byIndex(tx, 'invoices', 'customerId', id);
    const own = await gatherInvoices(tx, invoices.map((invoice) => invoice.id));
    const credit = await byIndex(tx, 'payments', 'customerId', id);
    const payments = [...new Map([...own.payments, ...credit].map((p) => [p.id, p])).values()];
    const settlements = await byIndex(tx, 'settlements', 'customerId', id);
    const trail = await gatherTrail(tx, [id, ...invoices.map((i) => i.id), ...payments.map((p) => p.id),
      ...settlements.map((s) => s.id), ...own.installments.map((i) => i.id), ...own.printSnapshots.map((s) => s.id),
      ...own.invoiceItems.map((i) => i.id)]);
    removeAll(tx, { ...own, invoices, payments, settlements, customers: [customer], ...trail });
    return { customerId: id, invoices: invoices.length, payments: payments.length };
  });
}

/** يحذف مصروفاً نهائياً مع قيد الخزينة (وأي قيد عكسي) وسجل التدقيق الخاص به كأنه لم يكن. */
function deleteExpenseForever(id) {
  return inTransaction(['expenses', 'cashTransactions', 'auditLogs'], async (tx) => {
    const expense = await request(tx.objectStore('expenses').get(id));
    if (!expense) throw new Error('المصروف غير موجود');
    removeAll(tx, { expenses: [id], ...(await gatherTrail(tx, [id])) });
  });
}

/** يحذف نجاراً نهائياً مع سجل تصميماته وكل دفعاته (مصروفات وقيودها في الخزينة) كأنه لم يكن. */
function deleteCarpenterForever(id) {
  return inTransaction(['settings', 'expenses', 'cashTransactions', 'auditLogs'], async (tx) => {
    const payments = (await request(tx.objectStore('expenses').getAll())).filter((e) => e.carpenterId === id);
    const trail = await gatherTrail(tx, payments.map((e) => e.id));
    removeAll(tx, { expenses: payments, ...trail });
    tx.objectStore('settings').delete(carpenterKey(id));
    return { payments: payments.length };
  });
}

/** يحذف تاجراً نهائياً مع كل فواتيره. */
function deleteMerchantForever(id) {
  return inTransaction(['settings'], async (tx) => {
    const rows = await request(tx.objectStore('settings').getAll());
    const invoices = rows.filter((r) => String(r.key).startsWith(merchantInvoiceKey('')) && r.value?.merchantId === id);
    invoices.forEach((r) => tx.objectStore('settings').delete(r.key));
    tx.objectStore('settings').delete(merchantKey(id));
    return { invoices: invoices.length };
  });
}

/** يحذف فاتورة تاجر نهائياً. */
function deleteMerchantInvoiceForever(id) {
  return inTransaction(['settings'], (tx) => { tx.objectStore('settings').delete(merchantInvoiceKey(id)); });
}

return {deleteInvoiceForever, deleteCustomerForever, deleteExpenseForever, deleteCarpenterForever, deleteMerchantForever, deleteMerchantInvoiceForever};
})();
__m["features/invoices/invoiceDelete"] = (() => {
const {confirmDialog, alertDialog} = __m["ui/dialog"];
const {deleteInvoiceForever} = __m["infrastructure/repositories/purgeRepository"];
const {formatEGP, formatDate} = __m["core/formatters"];
const {toast} = __m["ui/ui"];

/** حذف فاتورة نهائياً (مشترك بين قائمة الفواتير وملف العميل والرئيسية): رسالة تأكيد واحدة ثم يُمحى كل أثرها. */
async function openDeleteInvoice(inv, customerName, t, onDone) {
  const paid = t.paid > 0 ? ` ودفعاتها (${formatEGP(t.paid)}) وقيودها في الخزينة` : '';
  const message = `حذف فاتورة «${customerName || '—'}» بتاريخ ${formatDate(inv.invoiceDate)} وإجماليها ${formatEGP(t.net)} نهائياً؟\n`
    + `ستُمحى مع بنودها${paid} وكل سجلاتها من النظام كأنها لم تكن، ولا يمكن التراجع.`;
  if (!(await confirmDialog({ title: 'حذف فاتورة', message, confirmText: 'حذف نهائياً', danger: true }))) return;
  try {
    await deleteInvoiceForever(inv.id);
    toast('تم حذف الفاتورة نهائياً');
    onDone?.();
  } catch (error) {
    await alertDialog({ title: 'تعذّر الحذف', message: error.message });
  }
}

return {openDeleteInvoice};
})();
__m["ui/fab"] = (() => {
// زر إضافة عائم أسفل الشاشة (يصل إليه الإبهام). watch = عنصر: يظهر الزر فقط ما دام هذا العنصر ظاهراً في الشاشة.
const {el} = __m["core/dom"];

function mountFab(host, { watch = null } = {}) {
  const txt = el('span', { className: 'fab-txt' });
  const btn = el('button', { className: 'fab no-print', type: 'button' }, el('span', { className: 'fab-plus', textContent: '＋' }), txt);
  host.append(btn);
  let io = null;
  if (watch && 'IntersectionObserver' in window) {
    btn.hidden = true;
    io = new IntersectionObserver(([e]) => { btn.hidden = !e.isIntersecting; });
    io.observe(watch);
  }
  return {
    btn,
    set(label, onclick) { txt.textContent = label; btn.setAttribute('aria-label', label); btn.onclick = onclick; },
    remove() { io?.disconnect(); btn.remove(); },
  };
}

/** ينقل الشاشة إلى حقل داخل root ويفعّل الكتابة فيه. */
function focusIn(root, selector) {
  const target = root.querySelector(selector);
  if (!target) return;
  target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  setTimeout(() => target.focus({ preventScroll: true }), 280);
}

return {mountFab, focusIn};
})();
__m["features/expenses/carpentersPanel"] = (() => {
// حسابات النجارين: قائمة بكل النجارين مع تسديد سريع من السطر نفسه، وفتح الحساب الكامل عند الحاجة.
// الدفع مقدماً هو الأصل: يُسدَّد للنجار قبل التنفيذ، ثم تُسجَّل البنود التي صمّمها فتُخصم من رصيده المقدَّم.
const {confirmDialog} = __m["ui/dialog"];
const {el} = __m["core/dom"];
const {getAll, getKV, setKV} = __m["infrastructure/db/store"];
const {addMoney} = __m["infrastructure/repositories/ledgerRepository"];
const {deleteCarpenterForever, deleteExpenseForever} = __m["infrastructure/repositories/purgeRepository"];
const {formatEGP, formatDate, parsePiastres, localToday, uid, moneyInputText} = __m["core/formatters"];
const {CARPENTER_PARTS_KEY, CARPENTER_PIECES, carpenterAccount, carpenterKey, carpenterPayments, carpentersFrom,
  lastPartRate, partsFor, validateCarpenterName, validateWorkLines, workTitle, workTotal,} = __m["domain/carpenters"];
const {toast, toastUndo} = __m["ui/ui"];
const {navigate} = __m["shell/router"];
const {focusIn, mountFab} = __m["ui/fab"];

let selectedId = null; // النجار المفتوح حسابه (null = القائمة)
let fab = null; // الزر العائم: يظهر ما دامت بطاقة النجارين في الشاشة، ويتبدّل بين «نجار جديد» و«تسديد»
const memory = { piece: '', drafts: {} }; // آخر عفش اختير + ما كُتب في السطور ولم يُسجَّل بعد (يبقى بعد تحديث البطاقة)

const piastres = (input) => { try { return parsePiastres(input.value); } catch { return 0; } };
const saveCarpenter = (carpenter) => setKV('settings', carpenterKey(carpenter.id), carpenter);
const readCarpenter = (id) => getKV('settings', carpenterKey(id), null);
const money = (p) => formatEGP(p);
const field = (cls, props) => el('input', { className: cls, ...props });
const button = (text, onclick, cls = 'btn') => el('button', { className: cls, type: 'button', textContent: text, onclick });
const sortNewest = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

/** أقرب عنصر قابل للتمرير حول البطاقة، لنعيد الشاشة لمكانها بعد تحديث الصفحة كلها. */
function scroller(node) {
  for (let p = node.parentElement; p; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement || document.documentElement;
}

/** يحدّث شاشة المصروفات كلها (بعد دفعة) مع بقاء مكان التمرير. */
async function reloadPage(root) {
  const top = scroller(root).scrollTop;
  await navigate();
  const fresh = document.getElementById('view')?.firstElementChild;
  if (fresh) scroller(fresh).scrollTop = top;
}

/** حالة الحساب بالكلمات: مستحق للنجار، أو مقدَّم له قبل التنفيذ، أو مصفّى. */
function standing(account) {
  if (account.remaining > 0) return { text: `مستحق له ${money(account.remaining)}`, cls: 'due' };
  if (account.overpaid > 0) return { text: `رصيد مقدَّم ${money(account.overpaid)}`, cls: 'adv' };
  return { text: account.total ? 'الحساب مصفّى' : 'لا حركات', cls: '' };
}

// ---------- القائمة: نجار في كل سطر مع تسديد سريع ----------
function listRow(carpenter, expenses, date, run, root) {
  const account = carpenterAccount(carpenter, expenses);
  const state = standing(account);
  const last = carpenterPayments(carpenter, expenses).sort(sortNewest)[0];
  const amount = field('cp-m', { placeholder: 'المبلغ', inputMode: 'decimal', title: `دفعة للنجار ${carpenter.name}` });
  const pay = run(async () => {
    const value = piastres(amount);
    if (value <= 0) throw new Error(`اكتب مبلغ الدفعة للنجار ${carpenter.name}`);
    await addMoney('expense', {
      date: date.value, category: `دفعة نجار: ${carpenter.name}`, workshop: 'carpentry',
      amountPiastres: value, notes: '', carpenterId: carpenter.id,
    });
    toast(`تم دفع ${money(value)} للنجار ${carpenter.name} ✓`);
  }, () => reloadPage(root));
  const open = () => { selectedId = carpenter.id; draw(root, true); };
  const who = el('button', { className: 'cp-who', type: 'button', onclick: open },
    el('b', { textContent: carpenter.name }),
    el('small', { className: 'cp-state ' + state.cls, textContent: state.text }),
    el('small', { className: 'cp-last', textContent: last ? `آخر دفعة: ${money(last.amountPiastres)} — ${formatDate(last.date)}` : '' }));
  return el('form', { className: 'cp-line ' + state.cls, onsubmit: (e) => { e.preventDefault(); pay(); } },
    who, amount, el('button', { className: 'btn', textContent: 'تسديد' }), button('فتح الحساب', open, 'btn light sm'));
}

function listView(root, carpenters, expenses, run) {
  const nameInput = field('cp-name', { placeholder: 'اسم نجار جديد', maxLength: 60 });
  const addCarpenter = run(async () => {
    const carpenter = { id: uid(), name: validateCarpenterName(nameInput.value, carpenters), createdAt: localToday(), work: [] };
    await saveCarpenter(carpenter);
    toast(`تمت إضافة النجار ${carpenter.name} ✓`);
  });
  const add = el('form', { className: 'cp-add', onsubmit: (e) => { e.preventDefault(); addCarpenter(); } },
    nameInput, el('button', { className: 'btn light', textContent: '＋ نجار' }));
  const date = field('cp-d', { type: 'date', value: localToday(), title: 'تاريخ الدفعة' });
  const dateBox = el('div', { className: 'cp-date' }, el('span', { textContent: 'تاريخ الدفعة:' }), date);
  const head = el('div', { className: 'cp-tabs' }, dateBox, add);
  if (!carpenters.length) return [head, el('div', { className: 'empty', textContent: 'لا يوجد نجارون بعد. أضف أول نجار من الأعلى.' })];
  const rows = carpenters.map((c) => listRow(c, expenses, date, run, root));
  const due = carpenters.reduce((s, c) => s + carpenterAccount(c, expenses).remaining, 0);
  const adv = carpenters.reduce((s, c) => s + carpenterAccount(c, expenses).overpaid, 0);
  const totals = el('div', { className: 'cp-totals' }, el('span', { textContent: `مستحق للنجارين: ${money(due)}` }),
    el('span', { textContent: `مقدَّم لهم: ${money(adv)}` }));
  return [head, el('div', { className: 'cp-list' }, ...rows), totals];
}

// ---------- الحساب الكامل ----------
function summary(account) {
  const kpi = (t, v, cls = '') => el('div', { className: 'cp-k ' + cls }, el('span', { textContent: t }), el('b', { textContent: v }));
  const third = account.overpaid > 0 && account.remaining === 0
    ? kpi('رصيد مقدَّم (قبل التنفيذ)', money(account.overpaid), 'adv') : kpi('المتبقي له', money(account.remaining), 'due');
  const counts = account.byPiece.map((g) => {
    const parts = g.parts.map((p) => (p.part ? `${p.part} × ${p.count}` : `× ${p.count}`)).join('، ');
    return el('div', {}, el('b', { textContent: `${g.piece}: ` }), parts);
  });
  return el('div', {}, el('div', { className: 'cp-kpis' }, kpi('إجمالي ما صمّمه', money(account.total)),
    kpi('المدفوع', money(account.paid)), third), counts.length ? el('div', { className: 'cp-counts' }, ...counts) : '');
}

const chipRow = (labels, current, pick) => el('div', { className: 'opts cp-chips' },
  ...labels.map((name) => el('button', {
    className: 'opt' + (name === current ? ' on' : ''), type: 'button', textContent: name, onclick: () => pick(name),
  })));

/** دفعة من داخل الحساب (يجوز أن تكون مقدماً أكبر من المتبقي). */
function payRow(carpenter, account, date, run, root) {
  const amount = field('cp-m', { placeholder: 'المبلغ', inputMode: 'decimal' });
  const all = account.remaining > 0
    ? [button('المتبقي كله', () => { amount.value = String(account.remaining / 100); }, 'btn light sm')] : [];
  const submit = run(async () => {
    const value = piastres(amount);
    if (value <= 0) throw new Error('اكتب مبلغ الدفعة');
    await addMoney('expense', {
      date: date.value, category: `دفعة نجار: ${carpenter.name}`, workshop: 'carpentry',
      amountPiastres: value, notes: '', carpenterId: carpenter.id,
    });
    toast(`تم دفع ${money(value)} للنجار ${carpenter.name} ✓`);
  }, () => reloadPage(root));
  return el('form', { className: 'cp-row', onsubmit: (e) => { e.preventDefault(); submit(); } },
    el('b', { textContent: 'دفع مقدماً:' }), amount, ...all, el('button', { className: 'btn', textContent: 'تسديد' }));
}

/** سطر بند: «دولاب = [عدد] [أجر] [إضافة]» ويُحسب إجماليه فوراً، وزر الإضافة يسجّل هذا البند وحده. */
function partLine(carpenter, piece, name, hooks) {
  const custom = name === null;
  const draftKey = custom ? null : `${carpenter.id}|${piece}|${name}`;
  const draft = (draftKey && memory.drafts[draftKey]) || {};
  const nameBox = custom ? field('cp-pname', { placeholder: 'اسم البند', maxLength: 40 })
    : el('span', { className: 'cp-pname', textContent: name });
  const count = field('cp-n', {
    type: 'number', min: 0, step: 1, placeholder: '0', inputMode: 'numeric', title: 'العدد', value: draft.count || '',
  });
  const known = custom ? null : lastPartRate(carpenter, piece, name);
  const rate = field('cp-m', {
    placeholder: 'الأجر', inputMode: 'decimal', title: 'أجر القطعة (ج.م)', value: draft.rate ?? (known ? moneyInputText(known) : ''),
  });
  const sub = el('output', { className: 'cp-sub' });
  const add = el('button', { className: 'btn sm cp-add1', type: 'button', textContent: 'إضافة', onclick: () => hooks.add(self) });
  // خانة الحذف محجوزة في كل سطر: ظهور زر الحذف لا يحرّك زر الإضافة ولا باقي الخانات
  const del = custom ? el('button', {
    className: 'cp-del', type: 'button', textContent: '✕', title: 'حذف هذا البند', ariaLabel: 'حذف هذا البند',
    onclick: () => hooks.remove(self),
  }) : el('span', { className: 'cp-del-slot' });
  const node = el('div', { className: 'cp-part' + (custom ? ' custom' : '') },
    nameBox, el('span', { className: 'cp-eq', textContent: '=' }), count, rate, sub, add, del);
  const line = () => ({ part: custom ? nameBox.value : name, count: count.value, unitPiastres: piastres(rate) });
  function refresh() {
    const n = Number(count.value) || 0;
    node.classList.toggle('on', n > 0);
    sub.textContent = n > 0 && piastres(rate) > 0 ? money(n * piastres(rate)) : '';
    if (draftKey) memory.drafts[draftKey] = { count: count.value, rate: rate.value };
  }
  const enter = (e) => { if (e.key === 'Enter') { e.preventDefault(); hooks.add(self); } };
  count.oninput = refresh; rate.oninput = refresh;
  count.onkeydown = enter; rate.onkeydown = enter;
  const self = { node, line, forget: () => { if (draftKey) delete memory.drafts[draftKey]; } };
  refresh();
  return self;
}

/** تسجيل ما صمّمه النجار: اختر العفش ← اكتب العدد أمام البند ← «إضافة» بجانبه تسجّل هذا البند فوراً. */
function workRow(carpenter, date, run, customParts) {
  let piece = CARPENTER_PIECES.includes(memory.piece) ? memory.piece : '';
  let lines = [];
  const box = el('div', { className: 'cp-work' });
  const list = el('div', { className: 'cp-parts' });
  const save = run(async (row) => {
    const [entry] = validateWorkLines({ date: date.value, piece, lines: [row.line()], notes: '' });
    const fresh = await readCarpenter(carpenter.id);
    await saveCarpenter({ ...fresh, work: [...(fresh.work || []), { id: uid(), ...entry }] });
    if (!partsFor(piece, customParts).includes(entry.part)) { // البند الجديد يُحفظ ليظهر سطراً جاهزاً في المرات القادمة
      const saved = await getKV('settings', CARPENTER_PARTS_KEY, {});
      await setKV('settings', CARPENTER_PARTS_KEY, { ...saved, [piece]: [...new Set([...(saved[piece] || []), entry.part])] });
    }
    row.forget();
    toast(`تم تسجيل ${workTitle(entry)} × ${entry.count} ✓`);
  });
  const remove = (row) => { lines = lines.filter((l) => l !== row); row.node.remove(); };
  const hooks = { add: (row) => save(row), remove };
  const build = () => {
    lines = piece ? partsFor(piece, customParts).map((name) => partLine(carpenter, piece, name, hooks)) : [];
    list.replaceChildren(...lines.map((l) => l.node));
  };
  const addCustom = () => {
    const extra = partLine(carpenter, piece, null, hooks);
    lines.push(extra);
    list.append(extra.node);
    extra.node.querySelector('input').focus();
  };
  const draw = () => {
    const more = el('button', { className: 'opt cp-more', type: 'button', textContent: '＋ بند آخر', onclick: addCustom });
    box.replaceChildren(el('b', { textContent: 'العفش' }),
      chipRow(CARPENTER_PIECES, piece, (name) => { piece = name; memory.piece = name; build(); draw(); }),
      ...(piece ? [el('b', { textContent: `${piece} — العدد والأجر لكل بند` }), list, more] : []));
  };
  build();
  draw();
  return el('form', { className: 'cp-row cp-form', onsubmit: (e) => e.preventDefault() }, box);
}

/** زر أيقونة بلا نص: يُعطى اسماً يقرؤه قارئ الشاشة ويظهر كتلميح. */
const labelled = (node, text) => { node.setAttribute('aria-label', text); node.title = text; return node; };

/** دفعات التسديد بالتواريخ (الأحدث أولاً) مع إجماليها. */
function paymentsTable(carpenter, expenses, run, root) {
  const pays = carpenterPayments(carpenter, expenses).sort(sortNewest);
  if (!pays.length) return el('div', { className: 'empty', textContent: 'لا توجد دفعات تسديد بعد.' });
  const drop = (e) => run(async () => {
    const message = `حذف دفعة ${money(e.amountPiastres)} نهائياً؟\nستُمحى من حساب النجار ومن الخزينة كأنها لم تكن.`;
    if (!(await confirmDialog({ title: 'حذف دفعة', message, confirmText: 'حذف نهائياً', danger: true }))) return;
    await deleteExpenseForever(e.id);
  }, () => reloadPage(root));
  const tr = (e) => el('tr', { className: 'cp-pay' }, el('td', { className: 'd', textContent: formatDate(e.date) }),
    el('td', { className: 'm', textContent: money(e.amountPiastres) }),
    el('td', { className: 'x' }, labelled(button('✕', drop(e), 'btn sm danger'), 'حذف هذه الدفعة')));
  const sum = pays.reduce((s, e) => s + e.amountPiastres, 0);
  const foot = el('tr', { className: 'cp-sum' }, el('td', { className: 'd', textContent: `الإجمالي (${pays.length} دفعة)` }),
    el('td', { className: 'm', textContent: money(sum) }), el('td', { className: 'x' }));
  return el('table', { className: 'cp-hist pays' }, el('tbody', {}, ...pays.map(tr), foot));
}

/** ما صمّمه النجار بالتواريخ (الأحدث أولاً). */
function workTable(carpenter, run, root) {
  const rows = [...(carpenter.work || [])].sort(sortNewest);
  if (!rows.length) return el('div', { className: 'empty', textContent: 'لم تُسجَّل تصميمات بعد.' });
  const drop = (w) => run(async () => {
    const fresh = await readCarpenter(carpenter.id);
    await saveCarpenter({ ...fresh, work: fresh.work.filter((x) => x.id !== w.id) });
    toastUndo(`تم حذف «${workTitle(w)} × ${w.count}»`, async () => {
      const current = await readCarpenter(carpenter.id);
      await saveCarpenter({ ...current, work: [...current.work, w] });
      reloadPage(root);
    });
  });
  const tr = (w) => el('tr', {}, el('td', { className: 'd', textContent: formatDate(w.date) }),
    el('td', { className: 't', textContent: `${workTitle(w)} × ${w.count}  (${money(w.unitPiastres)} للقطعة)` }),
    el('td', { className: 'm', textContent: money(workTotal(w)) }),
    el('td', { className: 'x' }, labelled(button('✕', drop(w), 'btn sm danger'), 'حذف هذا التسجيل')));
  return el('table', { className: 'cp-hist work' }, el('tbody', {}, ...rows.map(tr)));
}

/** حذف نجار نهائياً مع تصميماته ودفعاته (وقيودها في الخزينة). */
const dropCarpenter = (carpenter, expenses, run, root) => run(async () => {
  const paid = carpenterPayments(carpenter, expenses).length;
  const text = `حذف النجار «${carpenter.name}» نهائياً مع ${(carpenter.work || []).length} تسجيل تصميم و${paid} دفعة؟`
    + '\nستُمحى دفعاته من الخزينة أيضاً كأنها لم تكن، ولا يمكن التراجع.';
  if (!(await confirmDialog({ title: 'حذف نجار', message: text, confirmText: 'حذف نهائياً', danger: true }))) return;
  await deleteCarpenterForever(carpenter.id);
  selectedId = null;
  toast('تم حذف النجار');
}, () => reloadPage(root));

function accountView(root, carpenter, expenses, customParts, run) {
  const account = carpenterAccount(carpenter, expenses);
  const date = field('cp-d', { type: 'date', value: localToday(), title: 'تاريخ العملية' });
  const back = button('→ القائمة', () => { selectedId = null; draw(root, true); }, 'btn light sm');
  const state = standing(account);
  const head = el('div', { className: 'cp-head' }, back, el('h4', { textContent: carpenter.name }),
    el('small', { className: 'cp-state ' + state.cls, textContent: state.text }));
  return [head, summary(account), el('div', { className: 'cp-date' }, el('span', { textContent: 'التاريخ:' }), date),
    payRow(carpenter, account, date, run, root), workRow(carpenter, date, run, customParts),
    el('h4', { className: 'cp-sec', textContent: 'دفعات التسديد' }), paymentsTable(carpenter, expenses, run, root),
    el('h4', { className: 'cp-sec', textContent: 'ما صمّمه النجار' }), workTable(carpenter, run, root),
    button('حذف هذا النجار نهائياً', dropCarpenter(carpenter, expenses, run, root), 'btn danger sm')];
}

async function draw(root, jump = false) {
  const [settings, expenses] = await Promise.all([getAll('settings'), getAll('expenses')]);
  const carpenters = carpentersFrom(settings);
  const customParts = settings.find((r) => r.key === CARPENTER_PARTS_KEY)?.value || {};
  const open = carpenters.find((c) => c.id === selectedId);
  if (!open) selectedId = null;
  const error = el('div', { className: 'err' });
  /** ينفّذ إجراءً ويعرض خطأه، ثم يحدّث البطاقة (أو ما يُمرَّر بدلاً منها). */
  const run = (task, after = () => draw(root)) => async (...args) => {
    error.textContent = '';
    try { await task(...args); await after(); } catch (e) { error.textContent = e.message; }
  };
  const body = open ? accountView(root, open, expenses, customParts, run) : listView(root, carpenters, expenses, run);
  root.replaceChildren(el('h3', { textContent: 'حسابات النجارين' }), error, ...body);
  if (jump) root.scrollIntoView({ block: 'start' });
  const view = document.getElementById('view');
  if ((!fab || !fab.btn.isConnected) && view) fab = mountFab(view, { watch: root });
  fab?.set(open ? 'تسديد' : 'نجار جديد', () => focusIn(root, open ? '.cp-row:not(.cp-form) .cp-m' : '.cp-add .cp-name'));
}

/** بطاقة حسابات النجارين (تُحدّث نفسها دون إعادة تحميل الصفحة). */
async function carpentersPanel() {
  const root = el('div', { className: 'card no-print cp' });
  await draw(root);
  return root;
}

return {carpentersPanel};
})();
__m["features/finance/desk"] = (() => {
const {el} = __m["core/dom"];
const {loadAll, custData, balText, openPalette, openCollect, isSettled} = __m["features/quickAccess/quick"];
const {icon} = __m["ui/ui"];
const {openDeleteInvoice} = __m["features/invoices/invoiceDelete"];
const {navigate} = __m["shell/router"];
const {carpentersPanel} = __m["features/expenses/carpentersPanel"];
const {invoiceTotals} = __m["domain/accounting"];
const {formatEGP, formatDate} = __m["core/formatters"];

const tbl = (heads, rows, empty) => rows.length ? el('table', {}, el('thead', {}, el('tr', {}, ...heads.map(h => el('th', { textContent: h })))), el('tbody', {}, ...rows.map(r => el('tr', {}, ...r.map(c => c instanceof Node ? el('td', {}, c) : el('td', { textContent: String(c) })))))) : el('div', { className: 'empty', textContent: empty });
const kpi = (t, n) => el('div', { className: 'card kpi' }, el('span', { textContent: t }), el('b', { textContent: n }));
const link = (href, t, cls = '') => el('a', { className: cls, href, textContent: t });
const btn = (t, f, cls = 'btn sm') => el('button', { className: cls, type: 'button', textContent: t, onclick: f });
const hero = mode => el('button', { className: 'hero-search', type: 'button', onclick: () => openPalette(mode) }, icon('M21 21l-4.3-4.3M10.5 18a7.5 7.5 0 110-15 7.5 7.5 0 010 15z'), el('span', { textContent: 'ابحث عن عميل بالاسم أو رقم الهاتف…' }));
const chipFor = rem => el('span', { className: 'chip ' + (rem > 0 ? 'due' : 'ok'), textContent: rem > 0 ? `متبقي ${formatEGP(rem)}` : 'مسددة' });

/** أيقونات بلاطات الرئيسية. فاتورة جديدة وتحصيل دفعة مكرران في الشريط العلوي، فيُخفيان على الحاسوب (dup) ويبقيان على الجوال. */
const TILE_ICONS = {
  invoice: 'M6 3h9l4 4v14H6zM14 3v5h5M12 11v6M9 14h6',
  collect: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM6 10v4M18 10v4',
  customers: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  expenses: 'M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 016 0v2',
  treasury: 'M3 9l1-5h16l1 5M5 9v11h14V9M10 14h4',
};

async function renderDashboard(v) {
  const d = await loadAll(), rows = d.c.map(c => ({ c, ...custData(d, c) })), due = rows.filter(r => r.balance > 0).sort((a, b) => b.balance - a.balance);
  const paidTotal = d.p.filter(p => p.status === 'active').reduce((s, p) => s + p.amountPiastres, 0);
  const day = new Date().toISOString().slice(0, 10), todayTotal = d.p.filter(p => p.status === 'active' && p.paidAt === day).reduce((s, p) => s + p.amountPiastres, 0);
  const tile = (t, href, f, path, dup = false) => el('a', { className: 'tile' + (dup ? ' dup' : ''), href: href || '#', onclick: f ? e => { e.preventDefault(); f(); } : null }, icon(path), el('b', { textContent: t }));
  const cname = Object.fromEntries(d.c.map(c => [c.id, c.name])), latest = [...d.i].sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate) || b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
  v.append(
    el('div', { className: 'tiles' }, tile('فاتورة جديدة', '#/invoices/new', null, TILE_ICONS.invoice, true), tile('تحصيل دفعة', null, () => openPalette('collect'), TILE_ICONS.collect, true), tile('العملاء', '#/customers', null, TILE_ICONS.customers), tile('المصروفات', '#/expenses', null, TILE_ICONS.expenses), tile('الخزينة', '#/treasury', null, TILE_ICONS.treasury)),
    el('div', { className: 'grid' }, kpi('إجمالي المستحق على العملاء', formatEGP(due.reduce((s, r) => s + r.balance, 0))), kpi('إجمالي المدفوع من العملاء', formatEGP(paidTotal)), kpi('تحصيل اليوم', formatEGP(todayTotal)), kpi('العملاء', String(d.c.length)), kpi('الفواتير', String(d.i.length))),
    el('div', { className: 'cols2 with-cp' },
      el('div', { className: 'card' }, el('h3', { textContent: 'أعلى المديونيات' }), tbl(['العميل', 'المستحق', ''], due.slice(0, 6).map(r => [link(`#/customer?id=${r.c.id}`, r.c.name), formatEGP(r.balance), btn('تحصيل', () => openCollect(r.c.id))]), 'لا توجد مديونيات.')),
      el('div', { className: 'card' }, el('h3', { textContent: 'آخر الفواتير' }), tbl(['التاريخ', 'العميل', 'الإجمالي', ''], latest.map(i => [formatDate(i.invoiceDate), cname[i.customerId] || '—', formatEGP(i.netContractPiastres), link(`#/invoice?id=${i.id}`, 'فتح', 'btn sm')]), 'لا توجد فواتير بعد.')),
      await carpentersPanel()));
}

/** ملف العميل: كل ما يخصه في صفحة واحدة. */
async function renderProfile(v, params) {
  const d = await loadAll(), c = d.c.find(x => x.id === params.get('id')); if (!c) throw new Error('العميل غير موجود');
  const { inv, pay, balance } = custData(d, c), act = inv.filter(i => i.status === 'active'), pays = pay.filter(p => p.status === 'active');
  const net = act.reduce((s, i) => s + i.netContractPiastres, 0), paid = pays.reduce((s, p) => s + p.amountPiastres, 0);
  const sorted = [...inv].sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate));
  v.append(el('div', { className: 'card inv-bar' }, el('div', { className: 'inv-info' }, el('h2', { className: 'pname', textContent: c.name }), el('span', { className: 'pal-sub', textContent: c.phone || '' }), el('span', { className: 'chip ' + (balance > 0 ? 'due' : 'ok'), textContent: balText(balance) }), ...(isSettled(d, c) ? [link('#/archive', 'في الأرشيف', 'chip')] : [])),
      el('div', { className: 'actions' }, btn('تحصيل دفعة', () => openCollect(c.id), 'btn'), link(`#/invoices/new?customer=${c.id}`, 'فاتورة جديدة', 'btn'), link(`#/statement?id=${c.id}`, 'كشف الحساب', 'btn light'), link(`#/customers?edit=${c.id}`, 'تعديل البيانات', 'btn light'))),
    el('div', { className: 'grid' }, kpi('إجمالي التعاقدات', formatEGP(net)), kpi('إجمالي المدفوع', formatEGP(paid)), kpi('الرصيد', balance >= 0 ? formatEGP(balance) : `دائن ${formatEGP(-balance)}`), kpi('عدد الفواتير', String(inv.length))),
    el('div', { className: 'card' }, el('h3', { textContent: 'الفواتير' }), tbl(['التاريخ', 'الإجمالي', 'المدفوع', 'الحالة', ''], sorted.map(i => { const t = invoiceTotals(d.by[i.id] || [], pay.filter(p => p.invoiceId === i.id), i);
      return [formatDate(i.invoiceDate), formatEGP(t.net), formatEGP(t.paid), chipFor(t.remaining), el('div', { className: 'acts' }, link(`#/invoice?id=${i.id}`, 'فتح', 'btn sm'), link(`#/invoice/edit?id=${i.id}`, 'تعديل', 'btn sm light'), btn('حذف', () => openDeleteInvoice(i, c.name, t, navigate), 'btn sm danger'))]; }), 'لا توجد فواتير.')),
    el('div', { className: 'card' }, el('h3', { textContent: 'آخر الدفعات' }), tbl(['التاريخ', 'المبلغ', 'الطريقة', 'على'], [...pays].sort((a, b) => b.paidAt.localeCompare(a.paidAt)).slice(0, 10).map(p => [formatDate(p.paidAt), formatEGP(p.amountPiastres), p.method, p.invoiceId ? link(`#/invoice?id=${p.invoiceId}`, 'فاتورة') : 'حساب العميل']), 'لا توجد دفعات.')));
}

/** شاشة التحصيل: بحث ثم مربع التحصيل. الروابط القديمة ?customer= تفتح المربع مباشرة. */
async function renderCollectPage(v, params) {
  const d = await loadAll(), due = d.c.map(c => ({ c, ...custData(d, c) })).filter(r => r.balance > 0).sort((a, b) => b.balance - a.balance);
  v.append(hero('collect'), el('div', { className: 'card' }, el('h3', { textContent: 'العملاء المستحق عليهم' }), tbl(['العميل', 'الهاتف', 'المستحق', ''], due.map(r => [link(`#/customer?id=${r.c.id}`, r.c.name), r.c.phone || '—', formatEGP(r.balance), btn('تحصيل', () => openCollect(r.c.id))]), 'لا توجد مديونيات.')));
  if (params.get('customer')) { history.replaceState(null, '', '#/collect'); openCollect(params.get('customer'), params.get('invoice')); }
}

return {renderDashboard, renderProfile, renderCollectPage};
})();
__m["features/finance/finance"] = (() => {
const {promptDialog} = __m["ui/dialog"];
const {el} = __m["core/dom"];
const {getAll, get} = __m["infrastructure/db/store"];
const {addMoney, reverseRecord} = __m["infrastructure/repositories/ledgerRepository"];
const {invoiceTotals, customerStatement, customerBalance, treasuryBalance, cashSign} = __m["domain/accounting"];
const {parsePiastres, formatEGP} = __m["core/formatters"];
const {navigate} = __m["shell/router"];
const {workshopName} = __m["domain/expenses"];

const today = () => new Date().toISOString().slice(0, 10);
const lab = (t, i) => el('label', { className: 'f' }, t + ' ', i);
const tbl = (heads, rows, empty = 'لا توجد بيانات.') => rows.length ? el('table', {}, el('thead', {}, el('tr', {}, ...heads.map(h => el('th', { textContent: h })))),
  el('tbody', {}, ...rows.map(r => el('tr', {}, ...r.map(c => c instanceof Node ? el('td', {}, c) : el('td', { textContent: String(c) })))))) : el('div', { className: 'empty', textContent: empty });
const kpi = (t, n) => el('div', { className: 'card kpi' }, el('span', { textContent: t }), el('b', { textContent: n }));
async function load() {
  const [c, i, it, p] = await Promise.all([getAll('customers'), getAll('invoices'), getAll('invoiceItems'), getAll('payments')]);
  const by = {}; it.forEach(x => (by[x.invoiceId] ??= []).push(x)); return { c, i, it, p, by };
}
const forCustomer = (d, c) => ({ inv: d.i.filter(x => x.customerId === c.id), pay: d.p.filter(x => x.customerId === c.id) });

async function renderAccounts(v) {
  const d = await load(); let contracts = 0, paid = 0, due = 0, credit = 0; const rows = [];
  for (const c of d.c) {
    const { inv, pay } = forCustomer(d, c), act = inv.filter(i => i.status === 'active');
    const net = act.reduce((s, i) => s + invoiceTotals(d.by[i.id] || [], [], i).net, 0), pd = pay.filter(p => p.status === 'active').reduce((s, p) => s + p.amountPiastres, 0), bal = customerBalance(c, inv, d.by, pay);
    contracts += net; paid += pd; if (bal > 0) due += bal; else credit -= bal;
    rows.push([el('a', { href: `#/customer?id=${c.id}`, textContent: c.name }), formatEGP(net), formatEGP(pd), bal >= 0 ? formatEGP(bal) : `رصيد دائن ${formatEGP(-bal)}`, el('span', {}, el('a', { href: `#/statement?id=${c.id}`, textContent: 'كشف الحساب' }), ' • ', el('a', { href: `#/collect?customer=${c.id}`, textContent: 'تحصيل دفعة' }))]);
  }
  v.append(el('div', { className: 'grid' }, kpi('قيمة التعاقدات', formatEGP(contracts)), kpi('إجمالي التحصيل', formatEGP(paid)), kpi('المستحق على العملاء', formatEGP(due)), kpi('أرصدة دائنة للعملاء', formatEGP(credit))),
    el('div', { className: 'card' }, tbl(['العميل', 'التعاقدات', 'المدفوع', 'الرصيد', ''], rows, 'لا يوجد عملاء بعد.')));
}

async function renderStatement(v, params) {
  const c = await get('customers', params.get('id')); if (!c) throw new Error('العميل غير موجود');
  const d = await load(), { inv, pay } = forCustomer(d, c), st = customerStatement(c, inv, d.by, pay);
  v.append(el('div', { className: 'card' }, el('h3', { textContent: `كشف حساب: ${c.name}` }), tbl(['التاريخ', 'الحركة', 'المرجع', 'مدين', 'دائن', 'الرصيد بعد الحركة'], st.map(r => [r.date.slice(0, 10), r.type, r.ref ? String(r.ref).slice(0, 8) : '—', r.debit ? formatEGP(r.debit) : '—', r.credit ? formatEGP(r.credit) : '—', formatEGP(r.balance)]), 'لا توجد حركات.'),
    el('button', { className: 'btn no-print', textContent: 'طباعة', onclick: () => print() })));
}

async function renderTreasury(v) {
  const txs = await getAll('cashTransactions');
  const reversed = new Set(txs.filter(t => t.type === 'reversal').map(t => t.refId)), err = el('div', { className: 'err' });
  const guard = f => async () => { err.textContent = ''; try { await f(); navigate(); } catch (e) { err.textContent = e.message; } };
  const form = (kind, title) => {
    const date = el('input', { type: 'date', value: today() }), cat = el('input', { placeholder: 'مصدر الإيراد' }), amt = el('input', { placeholder: 'المبلغ بالجنيه', inputMode: 'decimal' }), nt = el('input', { placeholder: 'ملاحظات' });
    return el('div', { className: 'card no-print' }, el('h3', { textContent: title }), el('div', { className: 'row' }, lab('التاريخ', date), cat, amt, nt, el('button', { className: 'btn', textContent: 'تسجيل', onclick: guard(async () => {
      if (!cat.value.trim()) throw new Error('البند مطلوب'); const a = parsePiastres(amt.value); if (a <= 0) throw new Error('المبلغ يجب أن يكون أكبر من صفر'); if (!date.value) throw new Error('التاريخ مطلوب');
      await addMoney(kind, { date: date.value, category: cat.value.trim(), amountPiastres: a, notes: nt.value.trim(), treasuryId: 'main' }); }) })));
  };
  const label = { receipt: 'مقبوضات', expense: 'مصروف', income: 'إيراد', reversal: 'قيد عكسي' };
  txs.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const rows = txs.map(t => [t.date, label[t.type] || t.type, t.label || '', (cashSign(t) < 0 ? '−' : '+') + formatEGP(t.amountPiastres),
    t.type !== 'reversal' && !reversed.has(t.refId) ? el('button', { className: 'btn danger no-print', textContent: 'إلغاء بقيد عكسي', onclick: guard(async () => { const r = await promptDialog({ title: 'إلغاء بقيد عكسي', message: 'سيُسجَّل قيد عكسي يُلغي أثر هذه الحركة.', label: 'سبب الإلغاء', required: true, confirmText: 'إلغاء الحركة', danger: true }); if (r === null) throw new Error(''); await reverseRecord(t.refType, t.refId, r); }) }) : (t.type === 'reversal' ? '' : 'ملغاة')]);
  v.append(el('div', { className: 'grid' }, kpi('رصيد الخزينة الرئيسية', formatEGP(treasuryBalance(txs)))),
    form('income', 'تسجيل إيراد آخر'), err, el('div', { className: 'card' }, el('h3', { textContent: 'حركة الخزينة' }), tbl(['التاريخ', 'النوع', 'البيان', 'المبلغ', ''], rows, 'لا توجد حركات.')));
}

async function renderReports(v) {
  const d = await load(), [txs, exps, incs] = await Promise.all([getAll('cashTransactions'), getAll('expenses'), getAll('otherIncome')]);
  const kind = el('select', {}, ...[['sales', 'المبيعات (التعاقدات)'], ['coll', 'التحصيلات'], ['bal', 'أرصدة العملاء والمتأخرات'], ['exp', 'المصروفات والإيرادات'], ['cash', 'حركة الخزينة']].map(([k, t]) => el('option', { value: k, textContent: t })));
  const from = el('input', { type: 'date' }), to = el('input', { type: 'date' }), cust = el('select', {}, el('option', { value: '', textContent: 'كل العملاء' }), ...d.c.map(c => el('option', { value: c.id, textContent: c.name })));
  const out = el('div', { className: 'card' }), name = Object.fromEntries(d.c.map(c => [c.id, c.name]));
  const inR = x => (!from.value || x >= from.value) && (!to.value || x <= to.value), okC = id => !cust.value || id === cust.value, S = a => a.reduce((s, x) => s + x, 0);
  const run = () => {
    const k = kind.value; let body;
    if (k === 'sales') { const r = d.i.filter(i => i.status === 'active' && inR(i.invoiceDate) && okC(i.customerId)).map(i => ({ ...i, net: invoiceTotals(d.by[i.id] || [], [], i).net })); body = [tbl(['التاريخ', 'العميل', 'قيمة التعاقد'], r.map(i => [i.invoiceDate, name[i.customerId] || '—', formatEGP(i.net)])), el('p', { textContent: `الإجمالي: ${formatEGP(S(r.map(i => i.net)))}` })]; }
    if (k === 'coll') { const r = d.p.filter(p => p.status === 'active' && inR(p.paidAt) && okC(p.customerId)), m = {}; r.forEach(p => m[p.method] = (m[p.method] || 0) + p.amountPiastres);
      body = [tbl(['التاريخ', 'العميل', 'المبلغ', 'الطريقة', 'سند القبض'], r.map(p => [p.paidAt, name[p.customerId] || '—', formatEGP(p.amountPiastres), p.method, p.receiptNo || '—'])), el('p', { textContent: `الإجمالي: ${formatEGP(S(r.map(p => p.amountPiastres)))} — ` + Object.entries(m).map(([a, b]) => `${a}: ${formatEGP(b)}`).join('، ') })]; }
    if (k === 'bal') { const r = d.c.filter(c => okC(c.id)).map(c => { const { inv, pay } = forCustomer(d, c); return [c, customerBalance(c, inv, d.by, pay)]; }).filter(([, b]) => b !== 0);
      body = [tbl(['العميل', 'الرصيد', 'الحالة'], r.map(([c, b]) => [c.name, formatEGP(Math.abs(b)), b > 0 ? 'مستحق على العميل' : 'رصيد دائن للعميل']), 'لا توجد أرصدة.')]; }
    if (k === 'exp') { const r = [...exps.map(x => ['مصروف', x]), ...incs.map(x => ['إيراد', x])].filter(([, x]) => x.status === 'active' && inR(x.date)).sort((a, b) => a[1].date.localeCompare(b[1].date));
      body = [tbl(['التاريخ', 'النوع', 'البند', 'خاص بـ', 'المبلغ'], r.map(([t, x]) => [x.date, t, x.category, t === 'مصروف' ? workshopName(x.workshop) : '—', formatEGP(x.amountPiastres)])), el('p', { textContent: `المصروفات: ${formatEGP(S(r.filter(([t]) => t === 'مصروف').map(([, x]) => x.amountPiastres)))} — الإيرادات الأخرى: ${formatEGP(S(r.filter(([t]) => t === 'إيراد').map(([, x]) => x.amountPiastres)))}` })]; }
    if (k === 'cash') { const r = txs.filter(t => inR(t.date)).sort((a, b) => a.date.localeCompare(b.date)); body = [tbl(['التاريخ', 'النوع', 'البيان', 'المبلغ'], r.map(t => [t.date, t.type, t.label || '', (cashSign(t) < 0 ? '−' : '+') + formatEGP(t.amountPiastres)])), el('p', { textContent: `صافي الحركة في الفترة: ${formatEGP(S(r.map(t => cashSign(t) * t.amountPiastres)))}` })]; }
    out.replaceChildren(...body);
  };
  v.append(el('div', { className: 'card no-print' }, el('div', { className: 'row' }, lab('التقرير', kind), lab('من', from), lab('إلى', to), lab('العميل', cust), el('button', { className: 'btn', textContent: 'عرض', onclick: run }), el('button', { className: 'btn', textContent: 'طباعة', onclick: () => print() }))), out);
  run();
}

return {renderAccounts, renderStatement, renderTreasury, renderReports};
})();
__m["features/finance/feature"] = (() => {
const {renderDashboard, renderProfile, renderCollectPage} = __m["features/finance/desk"];
const {renderAccounts, renderStatement, renderTreasury, renderReports} = __m["features/finance/finance"];

const financeFeature = {
  id: 'finance',
  routes: [
    { path: '/', title: 'الرئيسية', render: renderDashboard },
    { path: '/customer', title: 'ملف العميل', render: renderProfile, navPath: '/customers' },
    { path: '/collect', title: 'تحصيل دفعة من عميل', render: renderCollectPage },
    { path: '/accounts', title: 'الحسابات', render: renderAccounts },
    { path: '/statement', title: 'كشف حساب العميل', render: renderStatement, navPath: '/accounts' },
    { path: '/treasury', title: 'الخزينة', render: renderTreasury },
    { path: '/reports', title: 'التقارير', render: renderReports },
  ],
  nav: [
    { id: 'home', order: 10, label: 'الرئيسية', path: '/', icon: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10' },
    { id: 'accounts', order: 50, label: 'الحسابات', path: '/accounts', icon: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
      sub: [{ label: 'ملخص الحسابات', path: '/accounts', order: 10 }, { label: 'تحصيل دفعة من عميل', path: '/collect', order: 20 }] },
    { id: 'treasury', order: 60, label: 'الخزينة', path: '/treasury', icon: 'M3 7h18v13H3zM3 7l3-4h12l3 4M12 12v4M9 14h6' },
    { id: 'reports', order: 70, label: 'التقارير', path: '/reports', icon: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h4' },
  ],
};

return {financeFeature};
})();
__m["infrastructure/repositories/customerRepository"] = (() => {
const {nowISO} = __m["core/formatters"];
const {normalizePhone, phoneForUpdate} = __m["core/validators"];
const {request} = __m["infrastructure/db/connection"];
const {inTransaction} = __m["infrastructure/db/transaction"];
const {stamp, audit} = __m["infrastructure/db/records"];

const requireName = (value) => {
  const name = String(value || '').trim();
  if (name.length < 2) throw new Error('اسم العميل مطلوب');
  return name;
};

async function addCustomer(input) {
  const fields = { ...input, phone: normalizePhone(input.phone) };
  return inTransaction(['customers', 'auditLogs'], (tx) => {
    const customer = stamp({ ...fields });
    tx.objectStore('customers').add(customer);
    audit(tx, 'إضافة عميل', 'customer', customer.id, { name: customer.name });
    return customer;
  });
}

async function updateCustomer(id, input) {
  const name = requireName(input.name);
  return inTransaction(['customers', 'auditLogs'], async (tx) => {
    const before = await request(tx.objectStore('customers').get(id));
    if (!before) throw new Error('العميل غير موجود');
    const phone = phoneForUpdate(input.phone, before.phone); // عميل بلا هاتف (فاتورة استثنائية) يُعدَّل اسمه دون إجباره على إدخال هاتف
    const after = { ...before, name, phone, updatedAt: nowISO() };
    tx.objectStore('customers').put(after);
    audit(tx, 'تعديل بيانات عميل', 'customer', id, { before: { name: before.name, phone: before.phone }, after: { name, phone } });
    return after;
  });
}

return {addCustomer, updateCustomer};
})();
__m["features/customers/customers"] = (() => {
const {confirmDialog} = __m["ui/dialog"];
const {getAll, getByIndex} = __m["infrastructure/db/store"];
const {addCustomer, updateCustomer} = __m["infrastructure/repositories/customerRepository"];
const {deleteCustomerForever} = __m["infrastructure/repositories/purgeRepository"];
const {normalizePhone, phoneForUpdate, toLatinDigits, normText} = __m["core/validators"];
const {el} = __m["core/dom"];
const {openCollect} = __m["features/quickAccess/quick"];

async function renderCustomers(v, params) {
  const name = el('input', { placeholder: 'اسم العميل', required: true });
  const phone = el('input', { placeholder: 'رقم الهاتف (11 رقماً)', inputMode: 'numeric', maxLength: 11, required: true });
  const title = el('h3', { textContent: 'إضافة عميل' });
  const save = el('button', { className: 'btn', type: 'submit', textContent: 'حفظ العميل' });
  const cancel = el('button', { className: 'btn danger', type: 'button', textContent: 'إلغاء التعديل', hidden: true });
  const err = el('div', { className: 'err' }), form = el('form', { className: 'row' }, name, phone, save, cancel);
  const search = el('input', { type: 'search', placeholder: 'بحث بالاسم أو الهاتف' }), info = el('p', { className: 'hint' });
  const body = el('tbody'), table = el('table', {}, el('thead', {}, el('tr', {}, el('th', { textContent: 'الاسم' }), el('th', { textContent: 'الهاتف' }), el('th', { textContent: 'إجراءات' }))), body);
  const empty = el('div', { className: 'empty', textContent: 'لا يوجد عملاء مطابقون.' });
  let all = await getAll('customers'), editing = null;

  const setMode = c => {
    editing = c; err.textContent = '';
    title.textContent = c ? 'تعديل بيانات العميل' : 'إضافة عميل'; save.textContent = c ? 'حفظ التعديلات' : 'حفظ العميل'; cancel.hidden = !c;
    const phoneOptional = !!c && !c.phone; // عميل بلا هاتف: الهاتف اختياري عند تعديله
    phone.required = !phoneOptional;
    phone.placeholder = phoneOptional ? 'رقم الهاتف (11 رقماً، اختياري لهذا العميل)' : 'رقم الهاتف (11 رقماً)';
    name.value = c ? c.name : ''; phone.value = c ? (c.phone || '') : ''; if (c) { title.scrollIntoView({ behavior: 'smooth', block: 'center' }); name.focus(); }
  };
  const draw = () => {
    const q = normText(search.value), rows = all.filter(c => !q || normText(c.name).includes(q) || (c.phone || '').includes(q)).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    info.textContent = `عدد العملاء: ${rows.length}${q ? ` من ${all.length}` : ''}`;
    body.replaceChildren(...rows.map(c => el('tr', {}, el('td', {}, el('a', { href: `#/customer?id=${c.id}`, textContent: c.name })), el('td', { textContent: c.phone || '—' }), el('td', {}, el('div', { className: 'acts' },
      el('button', { className: 'btn', type: 'button', textContent: 'تعديل', onclick: () => setMode(c) }),
      el('button', { className: 'btn', type: 'button', textContent: 'تحصيل دفعة', onclick: () => openCollect(c.id) }),
      el('button', { className: 'btn danger', type: 'button', textContent: 'حذف', onclick: async () => {
        err.textContent = '';
        const count = (await getByIndex('invoices', 'customerId', c.id)).length;
        const linked = count ? ` مع ${count} فاتورة وكل دفعاتها وحساباتها` : '';
        const warning = `حذف العميل «${c.name}» نهائياً${linked}؟\nستُمحى كأنها لم تكن من النظام، ولا يمكن التراجع.`;
        if (!(await confirmDialog({ title: 'حذف عميل', message: warning, confirmText: 'حذف نهائياً', danger: true }))) return;
        try { await deleteCustomerForever(c.id); all = all.filter(x => x.id !== c.id); if (editing?.id === c.id) setMode(null); draw(); }
        catch (x) { err.textContent = x.message; }
      } }))))));
    empty.hidden = rows.length > 0; table.hidden = rows.length === 0;
  };
  form.onsubmit = async e => {
    e.preventDefault(); err.textContent = '';
    const n = name.value.trim(); let p;
    if (n.length < 2) { err.textContent = 'اسم العميل مطلوب'; return; }
    try { p = editing ? phoneForUpdate(phone.value, editing.phone) : normalizePhone(phone.value); }
    catch (x) { err.textContent = x.message; return; }
    save.disabled = true;
    try {
      if (editing) { const u = await updateCustomer(editing.id, { name: n, phone: p }); all = all.map(c => c.id === u.id ? u : c); setMode(null); }
      else { all.push(await addCustomer({ name: n, phone: p })); form.reset(); }
      draw();
    } catch (x) { err.textContent = 'تعذّر الحفظ: ' + x.message; } finally { save.disabled = false; }
  };
  cancel.onclick = () => setMode(null);
  search.oninput = draw;
  phone.oninput = () => { phone.value = toLatinDigits(phone.value).replace(/\D/g, '').slice(0, 11); };
  v.append(el('div', { className: 'card' }, title, form, err), el('div', { className: 'card' }, search, info, table, empty));
  draw();
  const ed = params?.get('edit'); if (ed) { const c = all.find(x => x.id === ed); if (c) setMode(c); }
}

return {renderCustomers};
})();
__m["features/customers/feature"] = (() => {
const {renderCustomers} = __m["features/customers/customers"];

const customersFeature = {
  id: 'customers',
  routes: [{ path: '/customers', title: 'العملاء', render: renderCustomers }],
  nav: [{
    id: 'customers', order: 30, label: 'العملاء', path: '/customers', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
    sub: [{ label: 'قائمة العملاء', path: '/customers' }],
  }],
};

return {customersFeature};
})();
__m["domain/catalog/defaultCatalog"] = (() => {
// القيم الافتراضية للأقسام والاستايلات. قابلة للتعديل من شاشة «الأقسام والاستايلات» وتُحفظ في الإعدادات.
// kind يحدد قاعدة التحقق (input:'typed' في قسم العدد = حقل يُكتب فيه الرقم بدل أزرار الاختيار) (انظر kinds/): rooms|kids|includes (مشتملات) — count (عدد) — size (مقاس واحد حر بلا حدود)
//   — entree (انتريه: 1 أو 2 كنبة + 1 أو 2 كرسي + ترابيزة) — fixed (نص ثابت) — free (بند حر).
const DEFAULT_STYLES = ['مودرن', 'كلاسيك', 'نوم مقبض', 'أولومبيات', 'مروحة', 'استانلس'];

const DEFAULT_CATEGORIES = [
  { id: 'bedroom', name: 'نوم', kind: 'rooms' },
  { id: 'kids', name: 'أطفال', kind: 'kids' },
  { id: 'kitchen', name: 'مطبخ', kind: 'count', label: 'عدد الضلف', min: 1, max: 100, unit: 'ضلفة' },
  { id: 'corner', name: 'ركنية', kind: 'size', label: 'المقاس (متر)', sizeUnit: 'm' },
  { id: 'tvunit', name: 'مكتبة شاشة', kind: 'size', label: 'المقاس (سم)' },
  { id: 'jazama', name: 'جزامة', kind: 'size', label: 'المقاس (سم)' },
  { id: 'entree', name: 'انتريه', kind: 'entree' },
  { id: 'dining', name: 'سفرة', kind: 'count', label: 'عدد الكراسي', min: 2, max: 10, unit: 'كراسي', input: 'typed' },
  { id: 'dinsoir', name: 'دنسوار', kind: 'size', label: 'المقاس (سم)' },
  { id: 'niche', name: 'نيش', kind: 'count', label: 'عدد الضلف', min: 1, max: 4, unit: 'ضلفة' },
  { id: 'exceptional', name: 'استثنائي', kind: 'free', locked: true },
];

return {DEFAULT_STYLES, DEFAULT_CATEGORIES};
})();
__m["domain/catalog/validation"] = (() => {
// تحقق مشترك لقواعد الأقسام. المقاسات بالسنتيمتر دائماً وهي حرة: أي رقم أكبر من صفر بلا حد أدنى أو أقصى.

/** يتحقق أن القيمة عدد صحيح بين min و max، أو يرمي خطأً مفهوماً باسم الحقل. */
function int(value, min, max, label) {
  const n = Number(value);
  if (value === '' || !Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${label} يجب أن يكون عدداً صحيحاً من ${min} إلى ${max}`);
  }
  return n;
}

/** القيمة الرقمية المُدخلة لقسم عدد/مقاس (تقبل الأسماء القديمة للحقل للتوافق مع بيانات سابقة). */
const rawNumber = (raw) => raw.value ?? raw.sizeCm ?? raw.doors ?? raw.chairs;

/** مقاس حر بالسنتيمتر: أي رقم أكبر من صفر (يقبل الكسور مثل 187.5) بلا حد أدنى أو أقصى. */
function freeSize(value, label = 'المقاس') {
  const text = String(value ?? '').trim();
  const n = Number(text);
  if (!text || !Number.isFinite(n) || n <= 0) throw new Error(`${label}: اكتب رقماً أكبر من صفر`);
  return n;
}

/** المقاس العام للبند: العرض × الطول بالسنتيمتر (اختياري، لكن إن كُتب أحدهما وجب الآخر). حر بلا حدود. */
function normalizeSize(width, length) {
  const w = String(width ?? '').trim();
  const l = String(length ?? '').trim();
  if (!w && !l) return null;
  const W = Number(w);
  const L = Number(l);
  const valid = (n) => Number.isFinite(n) && n > 0;
  if (!w || !l || !valid(W) || !valid(L)) {
    throw new Error('المقاس: أدخل العرض والطول معاً كرقمين أكبر من صفر بالسنتيمتر');
  }
  return { widthCm: W, lengthCm: L, text: `${W} × ${L} سم` };
}

return {int, rawNumber, freeSize, normalizeSize};
})();
__m["domain/catalog/kinds/countKind"] = (() => {
const {int, rawNumber} = __m["domain/catalog/validation"];

/** قسم بعدد واحد (ضلف، كراسي…) ضمن حدّين. */
const countKind = {
  id: 'count',
  label: 'عدد (ضلف، كراسي…)',
  createOrder: 1,
  summary: (c) => `${c.label}: من ${c.min} إلى ${c.max}${c.unit ? ' ' + c.unit : ''}${c.input === 'typed' ? ' (يُكتب)' : ''}`,
  normalize(def, raw) {
    const value = int(rawNumber(raw), def.min, def.max, def.label || 'القيمة');
    return { specs: { value }, description: `${value} ${def.unit || ''}`.trim(), sizeText: '' };
  },
};

return {countKind};
})();
__m["domain/catalog/kinds/sizeKind"] = (() => {
const {freeSize, rawNumber} = __m["domain/catalog/validation"];

/** وحدات المقاس الحر: سنتيمتر (الافتراضي) أو متر (مثل الركنية: 1.50 = متر ونصف). */
const SIZE_UNITS = {
  cm: { word: 'سم', field: 'sizeCm' },
  m: { word: 'متر', field: 'sizeM' },
};
const sizeUnitOf = (def) => SIZE_UNITS[def.sizeUnit] || SIZE_UNITS.cm;

/** يعرض الرقم كما يُكتب عادة: صحيح كما هو، وكسوره بخانتين على الأقل (1.5 ← 1.50). */
const show = (n) => (Number.isInteger(n) || String(n).split('.')[1]?.length > 2 ? String(n) : n.toFixed(2));

/** قسم بمقاس واحد حر تماماً بلا حد أدنى أو أقصى (أي حدود قديمة محفوظة في الإعداد تُتجاهل). */
const sizeKind = {
  id: 'size',
  label: 'مقاس واحد حر (سم أو متر)',
  createOrder: 2,
  summary: (c) => `${c.label || 'المقاس'}: حر بلا حد أدنى أو أقصى (${sizeUnitOf(c).word})`,
  normalize(def, raw) {
    const unit = sizeUnitOf(def);
    const size = freeSize(rawNumber(raw), def.label || 'المقاس');
    return { specs: { [unit.field]: size }, description: '', sizeText: `${show(size)} ${unit.word}` };
  },
};

return {sizeUnitOf, sizeKind};
})();
__m["domain/catalog/kinds/fixedKind"] = (() => {
/** قسم بنص ثابت لا يحتاج أي إدخال. */
const fixedKind = {
  id: 'fixed',
  label: 'نص ثابت (يُطبع كما هو)',
  createOrder: 3,
  summary: (c) => c.text,
  normalize(def) {
    return { specs: { text: def.text }, description: def.text || '', sizeText: '' };
  },
};

return {fixedKind};
})();
__m["domain/catalog/kinds/entreeKind"] = (() => {
const {int} = __m["domain/catalog/validation"];

const ENTREE_COUNTS = { min: 1, max: 2 };

/** الانتريه: 1 أو 2 كنبة + 1 أو 2 كرسي + ترابيزة ثابتة. */
const entreeKind = {
  id: 'entree',
  label: 'انتريه (1 أو 2 كنبة + 1 أو 2 كرسي + ترابيزة)',
  summary: () => 'كنبة (1 أو 2) + كرسي (1 أو 2) + ترابيزة',
  normalize(def, raw) {
    const { min, max } = ENTREE_COUNTS;
    const sofas = int(raw.sofas, min, max, 'عدد الكنب');
    const chairs = int(raw.chairs, min, max, 'عدد الكراسي');
    return {
      specs: { sofas, chairs, table: 1 },
      description: `${sofas} كنبة + ${chairs} كرسي + ترابيزة`,
      sizeText: '',
    };
  },
};

return {entreeKind};
})();
__m["domain/catalog/kinds/freeKind"] = (() => {
/** بند حر: اسم مطلوب ووصف ومقاس اختياريان. */
const freeKind = {
  id: 'free',
  label: 'بند حر (اسم/وصف/مقاس)',
  createOrder: 4,
  summary: () => 'اسم ووصف ومقاس يُكتبان يدوياً',
  normalize(def, raw) {
    const name = (raw.name || '').trim();
    if (!name) throw new Error('اسم البند مطلوب');
    const description = (raw.description || '').trim();
    const size = (raw.size || '').trim();
    return {
      specs: { name, description, size },
      description: description ? `${name}\n${description}` : name,
      sizeText: size,
    };
  },
};

return {freeKind};
})();
__m["domain/catalog/kinds/roomsKind"] = (() => {
const {int, normalizeSize} = __m["domain/catalog/validation"];
const {BED, ROOM_INCLUDES, KID_INCLUDES, WARDROBE_TYPES, HANGER_TYPES} = __m["domain/catalog/roomParts"];

const KIDS_STYLE = 'مودرن';

/** قائمة المشتملات [مفتاح، اسم] حسب نوع القسم. */
function includeList(def) {
  if (def.kind === 'rooms') return ROOM_INCLUDES;
  if (def.kind === 'kids') return KID_INCLUDES;
  return (def.includes || []).map((name) => [name, name]);
}

/** الاستايل: غرف النوم تطلبه، الأطفال مودرن دائماً، والمشتملات المخصصة حسب إعداد القسم. */
function resolveStyle(def, raw, styles) {
  const isKids = def.kind === 'kids';
  const isCustom = def.kind === 'includes';
  const asksStyle = isCustom ? !!def.usesStyle : !isKids;
  const style = isKids ? KIDS_STYLE : asksStyle ? raw.style : null;
  if (asksStyle && !styles.includes(style)) throw new Error('اختر الاستايل');
  return style;
}

// ---- قواعد خاصة بمشتمل معيّن (تنطبق على النوم والأطفال فقط، لا على المشتملات المخصصة) ----
const wardrobeRule = (raw) => {
  if (!WARDROBE_TYPES.includes(raw.wardrobeType)) throw new Error('اختر نوع الدولاب');
  return { spec: { type: raw.wardrobeType }, suffix: ` (${raw.wardrobeType})` };
};

/** أنواع السرير المختارة (نص قديم أو قائمة) بترتيب BED وبلا تكرار؛ القيم غير المعروفة ترمي خطأً. */
function bedTypes(raw, message) {
  const list = [].concat(raw ?? []).filter(Boolean);
  if (!list.length || list.some((t) => !BED.includes(t))) throw new Error(message);
  return BED.filter((t) => list.includes(t));
}

function kidsBedRule(value) {
  const count = int(value.count || 2, 1, 2, 'عدد الأسرّة');
  const raw = (value.types || []).slice(0, count);
  const message = count === 1 ? 'اختر نوع السرير' : 'اختر نوع كل سرير من السريرين';
  if (raw.length !== count) throw new Error(message);
  const types = raw.map((t) => bedTypes(t, message));
  const joined = types.map((t) => t.join(' + '));
  const label = count === 1 ? `سرير (${joined[0]})` : `2 سرير (${joined.join('، ')})`;
  return { spec: { count, types: types.map((t) => (t.length === 1 ? t[0] : t)) }, label };
}

function bedRule(value, isKids) {
  if (isKids) return kidsBedRule(value);
  const types = bedTypes(value.types ?? value.type, 'اختر نوع السرير');
  return { spec: { type: types[0], types }, suffix: ` (${types.join('، ')})` };
}

const commodeRule = (value) => {
  const count = int(value.count, 1, 2, 'عدد الكومودينو');
  return { spec: { count }, suffix: ` × ${count}` };
};

/** الشماعة: خيار اختياري «شماعة» و/أو «شماعة ستاند»؛ بلا اختيار يبقى الاسم «شماعة» كما كان. */
function hangerRule(value) {
  const types = HANGER_TYPES.filter((t) => [].concat(value.types ?? []).includes(t));
  const label = types.length ? types.join(' + ') : 'شماعة';
  return { spec: { types }, label };
}

/** يطبّق قاعدة المشتمل الخاصة إن وُجدت ويعيد { spec, label }. */
function applyIncludeRule(key, name, value, raw, def) {
  const isKids = def.kind === 'kids';
  let rule = null;
  if (def.kind !== 'includes') {
    if (key === 'wardrobe') rule = wardrobeRule(raw);
    else if (key === 'bed') rule = bedRule(value, isKids);
    else if (key === 'commode' && !isKids) rule = commodeRule(value);
    else if (key === 'hanger') rule = hangerRule(value);
  }
  if (!rule) return { spec: {}, label: name };
  return { spec: rule.spec, label: rule.label ?? name + (rule.suffix || '') };
}

function normalizeRoom(def, raw, { styles }) {
  const list = includeList(def);
  const names = Object.fromEntries(list);
  const style = resolveStyle(def, raw, styles);
  const chosen = raw.includes || {};
  const keys = list.map(([key]) => key).filter((key) => chosen[key]);
  if (!keys.length) throw new Error('اختر مشتملاً واحداً على الأقل');

  const includes = {};
  const parts = [];
  const lines = [];
  if (style) {
    parts.push(`الاستايل: ${style}`);
    lines.push({ text: `الاستايل: ${style}`, size: '' });
  }
  for (const key of keys) {
    const value = chosen[key];
    const { spec, label } = applyIncludeRule(key, names[key], value, raw, def);
    let size = null;
    try {
      size = normalizeSize(value.width, value.length);
    } catch (e) {
      throw new Error(`${names[key]} — ${e.message}`);
    }
    if (size) Object.assign(spec, { widthCm: size.widthCm, lengthCm: size.lengthCm });
    includes[key] = spec;
    parts.push(size ? `${label} — ${size.text}` : label);
    lines.push({ text: label, size: size ? size.text : '—' });
  }
  return {
    specs: { style, wardrobeType: raw.wardrobeType || null, includes },
    description: parts.join('\n'),
    sizeText: '',
    lines,
  };
}

/** ثلاثة أنواع تشترك في نفس المنطق: النوم، الأطفال، والمشتملات المخصصة. */
const roomsKind = {
  id: 'rooms', ownsSizes: true, normalize: normalizeRoom,
  label: 'غرفة نوم (مشتملات ثابتة)',
  summary: () => 'استايل + مشتملات ثابتة',
};
const kidsKind = {
  id: 'kids', ownsSizes: true, normalize: normalizeRoom,
  label: 'غرفة أطفال (مشتملات ثابتة)',
  summary: () => 'مشتملات ثابتة (استايل مودرن)',
};
const includesKind = {
  id: 'includes', ownsSizes: true, normalize: normalizeRoom,
  label: 'مشتملات (مثل غرفة النوم)',
  createOrder: 5,
  summary: (c) => `${(c.includes || []).length} مشتملات${c.usesStyle ? ' + استايل' : ''}`,
};

return {roomsKind, kidsKind, includesKind};
})();
__m["domain/catalog/kinds/index"] = (() => {
// سجل أنواع الأقسام (Strategy/Registry). لإضافة نوع جديد: أنشئ ملف <name>Kind.js وسجّله هنا فقط.
// عقد النوع:  { id, label, summary(def), createOrder?, ownsSizes?, normalize(def, raw, ctx) → { specs, description, sizeText, lines? } }
//   label/summary: وصفه في شاشة الأقسام. createOrder: إن وُجد صار النوع قابلاً للإنشاء من تلك الشاشة بهذا الترتيب.
//   def = تعريف القسم المحفوظ، raw = ما أدخله المستخدم، ctx = { styles }.
const {countKind} = __m["domain/catalog/kinds/countKind"];
const {sizeKind} = __m["domain/catalog/kinds/sizeKind"];
const {fixedKind} = __m["domain/catalog/kinds/fixedKind"];
const {entreeKind} = __m["domain/catalog/kinds/entreeKind"];
const {freeKind} = __m["domain/catalog/kinds/freeKind"];
const {roomsKind, kidsKind, includesKind} = __m["domain/catalog/kinds/roomsKind"];

const REGISTRY = new Map(
  [roomsKind, kidsKind, includesKind, countKind, sizeKind, entreeKind, fixedKind, freeKind].map((kind) => [kind.id, kind]),
);

const getKind = (id) => REGISTRY.get(id) || null;
/** الأنواع التي يمكن إنشاء قسم منها من شاشة الأقسام، بترتيبها. */
const creatableKinds = () => [...REGISTRY.values()].filter((k) => k.createOrder).sort((a, b) => a.createOrder - b.createOrder);
/** نص وصف نوع القسم (أو معرّفه إن كان غير معروف). */
const kindLabel = (id) => getKind(id)?.label || id;
/** سطر القواعد المعروض لقسم في قائمة الأقسام. */
const categorySummary = (def) => getKind(def.kind)?.summary?.(def) || '';

return {getKind, creatableKinds, kindLabel, categorySummary};
})();
__m["domain/catalog/catalog"] = (() => {
// إعداد الأقسام والاستايلات الحالي + بوابة التحقق الموحدة normalize().
// قواعد كل نوع قسم في kinds/. المقاس حر؛ وحدته سم افتراضياً أو متر (sizeUnit: 'm').
const {DEFAULT_STYLES, DEFAULT_CATEGORIES} = __m["domain/catalog/defaultCatalog"];
const {getKind} = __m["domain/catalog/kinds/index"];

const FIXES = [[/الضرف/g, 'الضلف'], [/ضرفة/g, 'ضلفة']];
const fixWord = (s) => (typeof s === 'string' ? FIXES.reduce((acc, [from, to]) => acc.replace(from, to), s) : s);

/** ترحيل الإعدادات المحفوظة قديماً: الانتريه كان «نصاً ثابتاً» وصار نوعاً مستقلاً. */
const migrate = (input) => {
  let cat = input;
  // المقاسات صارت حرة: نحذف الحدين القديمين المحفوظين في الإعداد
  if (cat.kind === 'size' && (cat.min !== undefined || cat.max !== undefined)) { const { min, max, ...rest } = cat; cat = rest; }
  // الركنية صارت بالمتر (1.50 = متر ونصف): نرحّل الإعداد القديم الذي لم يحدّد وحدة
  if (cat.id === 'corner' && cat.kind === 'size' && cat.sizeUnit === undefined) cat = { ...cat, sizeUnit: 'm', label: 'المقاس (متر)' };
  if (cat.id === 'entree' && cat.kind === 'fixed') return { id: cat.id, name: cat.name, kind: 'entree' };
  // الكراسي صارت تُكتب كتابةً: نرحّل الإعداد المحفوظ قديماً (أزرار) إلى الإدخال بالكتابة
  if (cat.id === 'dining' && cat.kind === 'count' && cat.input === undefined) return { ...cat, input: 'typed' };
  return cat;
};

/** نسخة منظّفة من الأقسام (تصحيح إملائي قديم + ترحيل). */
const cleanCategories = (list) =>
  list.map(migrate).map((c) => ({
    ...c,
    ...(c.label ? { label: fixWord(c.label) } : {}),
    ...(c.unit ? { unit: fixWord(c.unit) } : {}),
    ...(c.text ? { text: fixWord(c.text) } : {}),
  }));

let config = { styles: [...DEFAULT_STYLES], categories: cleanCategories(DEFAULT_CATEGORIES) };

const getConfig = () => config;

function setConfig(next) {
  const styles = Array.isArray(next?.styles) && next.styles.length ? next.styles.map(String) : [...DEFAULT_STYLES];
  const categories = Array.isArray(next?.categories) && next.categories.length ? cleanCategories(next.categories) : cleanCategories(DEFAULT_CATEGORIES);
  // قسم «استثنائي» محمي دائماً
  if (!categories.some((c) => c.kind === 'free' && c.locked)) {
    categories.push({ ...DEFAULT_CATEGORIES.find((c) => c.id === 'exceptional') });
  }
  config = { styles, categories };
}

const findCategory = (name) => config.categories.find((c) => c.name === name) || null;

/** هل القسم يحمل مقاسات لكل مشتمل بنفسه (فلا يُعرض المقاس العام للبند)؟ */
const ownsSizes = (categoryName) => !!getKind(findCategory(categoryName)?.kind)?.ownsSizes;

/** يتحقق من مواصفات البند حسب تعريف القسم الحالي ويعيد { specs, description, sizeText, lines? }؛ يرمي خطأً مفهوماً عند المخالفة. */
function normalize(categoryName, raw = {}) {
  const def = findCategory(categoryName);
  if (!def) throw new Error('قسم غير معروف');
  const kind = getKind(def.kind);
  if (!kind) throw new Error('نوع القسم غير مدعوم');
  return kind.normalize(def, raw, { styles: config.styles });
}



return {DEFAULT_STYLES, DEFAULT_CATEGORIES, getConfig, setConfig, ownsSizes, normalize};
})();
__m["infrastructure/catalogStore"] = (() => {
const {getKV, setKV} = __m["infrastructure/db/store"];
const {setConfig, getConfig} = __m["domain/catalog/catalog"];
/** تحميل الأقسام والاستايلات من الإعدادات (أو الافتراضية) وتطبيقها. */
async function loadCatalog() { setConfig(await getKV('settings', 'catalog', null)); return getConfig(); }
/** حفظ ذري في سجل واحد ثم تطبيقه. */
async function saveCatalog(cfg) { await setKV('settings', 'catalog', { styles: cfg.styles, categories: cfg.categories }); setConfig(cfg); }

return {loadCatalog, saveCatalog};
})();
__m["infrastructure/repositories/invoiceRepository"] = (() => {
// الفواتير وبنودها ولقطات طباعتها. كل عملية معاملة واحدة تشمل ما يتبعها (العميل، العربون، التدقيق).
const {uid, nowISO} = __m["core/formatters"];
const {normalizePhone} = __m["core/validators"];
const {request} = __m["infrastructure/db/connection"];
const {inTransaction} = __m["infrastructure/db/transaction"];
const {stamp, audit, insertPayment, cleanNewCustomer, insertCustomerViaInvoice} = __m["infrastructure/db/records"];

const lineTotal = (item) => item.qty * item.unitPricePiastres;
const sumOf = (items) => items.reduce((sum, item) => sum + lineTotal(item), 0);

function insertItems(tx, invoiceId, items) {
  items.forEach((item, index) => {
    tx.objectStore('invoiceItems').add(stamp({ ...item, invoiceId, lineNo: index + 1, totalPiastres: lineTotal(item) }));
  });
}

/** عربون يُسجَّل مع الفاتورة نفسها: دفعة + حركة خزينة + تدقيق. */
function insertDeposit(tx, invoice, deposit) {
  const payment = stamp({
    opId: uid(), invoiceId: invoice.id, customerId: invoice.customerId, amountPiastres: deposit.amountPiastres,
    paidAt: invoice.invoiceDate, method: deposit.method || 'نقدي', treasuryId: 'main', receiptNo: null,
    notes: 'عربون عند إنشاء الفاتورة', status: 'active',
  });
  insertPayment(tx, payment);
  audit(tx, 'تسجيل دفعة', 'payment', payment.id, { amount: payment.amountPiastres, deposit: true });
}

async function saveInvoice(invoice, items, newCustomer = null, deposit = null) {
  const customerInput = cleanNewCustomer(newCustomer, normalizePhone);
  const stores = ['invoices', 'invoiceItems', 'auditLogs', 'customers', 'payments', 'cashTransactions'];
  return inTransaction(stores, (tx) => {
    const head = customerInput ? { ...invoice, customerId: insertCustomerViaInvoice(tx, customerInput).id } : invoice;
    const record = stamp({ status: 'active', ...head });
    record.netContractPiastres = Number.isInteger(head.netContractPiastres) ? head.netContractPiastres : sumOf(items);
    tx.objectStore('invoices').add(record);
    insertItems(tx, record.id, items);
    if (deposit && deposit.amountPiastres > 0) insertDeposit(tx, record, deposit);
    audit(tx, 'إنشاء فاتورة', 'invoice', record.id, { items: items.length });
    return record;
  });
}

/** تعديل فاتورة قائمة: تُستبدل بنودها وإجماليها وتاريخها، وتُحفظ نسخة ما قبل التعديل كاملة في التدقيق. الدفعات لا تُمس. */
async function updateInvoice(id, head, items, newCustomer = null) {
  const customerInput = cleanNewCustomer(newCustomer, normalizePhone);
  if (!Number.isInteger(head.netContractPiastres) || head.netContractPiastres <= 0) throw new Error('الإجمالي يجب أن يكون أكبر من صفر');
  const stores = ['invoices', 'invoiceItems', 'auditLogs', 'customers', 'payments'];
  return inTransaction(stores, async (tx) => {
    const old = await request(tx.objectStore('invoices').get(id));
    if (!old) throw new Error('الفاتورة غير موجودة');
    const oldItems = await request(tx.objectStore('invoiceItems').index('invoiceId').getAll(id));
    const customerId = customerInput ? insertCustomerViaInvoice(tx, customerInput).id : head.customerId;
    const hasPayments = await request(tx.objectStore('payments').index('invoiceId').count(id));
    if (customerId !== old.customerId && hasPayments) throw new Error('لا يمكن تغيير العميل بعد تسجيل دفعات على الفاتورة');
    const { invoiceDate, netContractPiastres } = head;
    const updated = { ...old, customerId, invoiceDate, netContractPiastres, updatedAt: nowISO() };
    tx.objectStore('invoices').put(updated);
    oldItems.forEach((item) => tx.objectStore('invoiceItems').delete(item.id));
    insertItems(tx, id, items);
    const after = { invoiceDate: head.invoiceDate, netContractPiastres: head.netContractPiastres, items: items.length };
    audit(tx, 'تعديل فاتورة', 'invoice', id, { before: { invoice: old, items: oldItems }, after });
    return updated;
  });
}

/** لقطة طباعة لنسخة من الفاتورة (للمراجعة لاحقاً) مع تدقيق. */
async function addSnapshot(snapshot) {
  return inTransaction(['printSnapshots', 'auditLogs'], (tx) => {
    const record = stamp(snapshot);
    tx.objectStore('printSnapshots').add(record);
    audit(tx, 'طباعة نسخة فاتورة', 'invoice', snapshot.invoiceId, { version: snapshot.version });
    return record;
  });
}

return {saveInvoice, updateInvoice, addSnapshot};
})();
__m["ui/controls"] = (() => {
// عناصر واجهة صغيرة قابلة لإعادة الاستخدام في كل الشاشات (لا تعرف شيئاً عن منطق العمل).
const {el} = __m["core/dom"];

/** حقل بعنوان نصي. */
const lab = (text, input) => el('label', { className: 'f' }, text + ' ', input);

/** زر عادي (type=button) مع سمات اختيارية. */
function btn(className, children, onclick, attrs = {}) {
  const b = el('button', { type: 'button', className, onclick }, ...[].concat(children));
  for (const [key, value] of Object.entries(attrs)) b.setAttribute(key, value);
  return b;
}

/** مجموعة أزرار لاختيار قيمة واحدة: كل الخيارات ظاهرة وتُختار بنقرة (بدل القوائم المنسدلة).
 *  options: نصوص أو أزواج [قيمة، نص]. يعيد { root, get, set }. */
function chips(options, { value = '', onchange } = {}) {
  let current = value;
  const root = el('div', { className: 'opts', role: 'radiogroup' });
  const paint = () =>
    root.querySelectorAll('.opt').forEach((b) => {
      const on = b.dataset.v === current;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    });
  const set = (v) => {
    current = v;
    paint();
    if (onchange) onchange(v);
  };
  root.append(
    ...options.map((o) => {
      const [v, text] = Array.isArray(o) ? o : [o, o];
      const b = btn('opt', text, () => set(v), { role: 'radio' });
      b.dataset.v = v;
      return b;
    }),
  );
  paint();
  return { root, get: () => current, set };
}

/** مثل chips لكن يسمح باختيار أكثر من خيار (كل نقرة تبدّل الخيار). get() ترجع المختار بترتيب الخيارات. */
function multiChips(options, { value = [], onchange } = {}) {
  const chosen = new Set(value);
  const root = el('div', { className: 'opts', role: 'group' });
  const paint = () =>
    root.querySelectorAll('.opt').forEach((b) => {
      const on = chosen.has(b.dataset.v);
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    });
  const get = () => options.filter((o) => chosen.has(o));
  const toggle = (v) => {
    if (chosen.has(v)) chosen.delete(v); else chosen.add(v);
    paint();
    if (onchange) onchange(get());
  };
  root.append(...options.map((o) => {
    const b = btn('opt', o, () => toggle(o), { role: 'checkbox' });
    b.dataset.v = o;
    return b;
  }));
  paint();
  return { root, get, set: (list) => { chosen.clear(); list.forEach((v) => chosen.add(v)); paint(); } };
}

/** عدّاد − [رقم] + حول حقل رقمي موجود. */
function stepper(input, min, max) {
  input.classList.add('st-in');
  const bump = (delta) => {
    const n = Number(input.value);
    input.value = input.value === '' || !Number.isFinite(n) ? min : Math.min(max, Math.max(min, n + delta));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  return el('div', { className: 'stepper' },
    btn('st-btn', '−', () => bump(-1), { 'aria-label': 'إنقاص' }),
    input,
    btn('st-btn', '+', () => bump(1), { 'aria-label': 'زيادة' }));
}

/** حقل مع وحدة بعده (مثل سم). */
const suffix = (input, unit) => el('span', { className: 'sfx' }, input, el('em', { textContent: unit }));

/** مجموعة بعنوان وتلميح اختياري. */
const grp = (title, body) =>
  el('div', { className: 'grp' }, el('div', { className: 'grp-t', textContent: title }), body);

/** صف مقاس «العرض × الطول». يعيد { row, widthInput, lengthInput }. */
function sizeRow() {
  const attrs = { type: 'number', min: 0, step: 'any', inputMode: 'decimal' }; // حر: بلا حد أقصى، ويقبل الكسور
  const widthInput = el('input', { ...attrs, placeholder: 'العرض' });
  const lengthInput = el('input', { ...attrs, placeholder: 'الطول' });
  const row = el('div', { className: 'size-row' },
    el('label', { className: 'sz' }, 'العرض', suffix(widthInput, 'سم')),
    el('span', { className: 'x', textContent: '×' }),
    el('label', { className: 'sz' }, 'الطول', suffix(lengthInput, 'سم')));
  return { row, widthInput, lengthInput };
}

return {lab, btn, chips, multiChips, stepper, suffix, grp, sizeRow};
})();
__m["features/invoices/sheetDesign"] = (() => {
const {getKV} = __m["infrastructure/db/store"];

/** تصميم الترويسة والتذييل في الفاتورة وقالب الورق الفارغ (قابل للتعديل من الإعدادات). */
const DEFAULT_DESIGN = {
  name: 'معرض و ورشة أولاد الحاج حمادة نافع وزيري',
  sub: 'للأثاث المنزلي',
  tag: 'جودة .. أناقة .. تصاميم عصرية',
  navy: '#0B2540',
  gold: '#D2A93E',
  logo: '', // فارغ = الشعار الافتراضي assets/logo.webp
  signLabel: 'إمضاء العميل',
  admin: 'محمد حمادة نافع',
  phone: '01114010151',
  icons: { call: true, whatsapp: true, cash: true, instapay: true },
  wm: { on: true, opacity: 10, size: 70 }, // العلامة المائية: تفعيل، شفافية %، حجم % من عرض منطقة الجدول
};

const ICON_LABELS = [['call', 'اتصال'], ['whatsapp', 'واتساب'], ['cash', 'فودافون كاش'], ['instapay', 'إنستاباي']];
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v);

async function getDesign() {
  const saved = await getKV('settings', 'sheetDesign', {});
  const design = { ...DEFAULT_DESIGN, ...saved };
  design.icons = { ...DEFAULT_DESIGN.icons, ...(saved.icons || {}) };
  design.wm = { ...DEFAULT_DESIGN.wm, ...(saved.wm || {}) };
  if (!isHex(design.navy)) design.navy = DEFAULT_DESIGN.navy;
  if (!isHex(design.gold)) design.gold = DEFAULT_DESIGN.gold;
  return design;
}

return {DEFAULT_DESIGN, ICON_LABELS, isHex, getDesign};
})();
__m["infrastructure/assets/iconsData"] = (() => {
// مولَّد من build.py: أيقونات التواصل (اتصال/واتساب/فودافون كاش/إنستاباي) كبيانات مضمّنة
const ICONS = {"call": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4IiB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJnIiB4MT0iMCIgeTE9IjAiIHgyPSIwIiB5Mj0iMSI+PHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjOEJEMzRCIi8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjNURCODJGIi8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PGNpcmNsZSBjeD0iNjQiIGN5PSI2NCIgcj0iNjIiIGZpbGw9InVybCgjZykiLz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgyNiAyNikgc2NhbGUoMy4xNykiPjxwYXRoIGQ9Ik02LjYyIDEwLjc5YzEuNDQgMi44MyAzLjc2IDUuMTQgNi41OSA2LjU5bDIuMi0yLjJjLjI3LS4yNy42Ny0uMzYgMS4wMi0uMjQgMS4xMi4zNyAyLjMzLjU3IDMuNTcuNTcuNTUgMCAxIC40NSAxIDFWMjBjMCAuNTUtLjQ1IDEtMSAxLTkuMzkgMC0xNy03LjYxLTE3LTE3IDAtLjU1LjQ1LTEgMS0xaDMuNWMuNTUgMCAxIC40NSAxIDEgMCAxLjI1LjIgMi40NS41NyAzLjU3LjExLjM1LjAzLjc0LS4yNSAxLjAybC0yLjIgMi4yeiIgZmlsbD0iI2ZmZiIvPjwvZz48L3N2Zz4=", "cash": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4IiB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCI+PHJlY3QgeD0iNDAiIHk9IjYiIHdpZHRoPSI0OCIgaGVpZ2h0PSI4MiIgcng9IjEwIiBmaWxsPSIjZmZmIiBzdHJva2U9IiNFNjAwMDAiIHN0cm9rZS13aWR0aD0iNSIvPjxyZWN0IHg9IjU3IiB5PSIxMSIgd2lkdGg9IjE0IiBoZWlnaHQ9IjMuNiIgcng9IjEuOCIgZmlsbD0iI0U2MDAwMCIvPjxyZWN0IHg9IjU1IiB5PSI3OCIgd2lkdGg9IjE4IiBoZWlnaHQ9IjMuNiIgcng9IjEuOCIgZmlsbD0iI0U2MDAwMCIvPjxnIHRyYW5zZm9ybT0icm90YXRlKC0yNCA2OCA0NCkiPjxyZWN0IHg9IjQyIiB5PSIzMSIgd2lkdGg9IjUyIiBoZWlnaHQ9IjI3IiByeD0iNCIgZmlsbD0iI0U2MDAwMCIvPjxjaXJjbGUgY3g9IjY4IiBjeT0iNDQuNSIgcj0iNy41IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmYiIHN0cm9rZS13aWR0aD0iMyIvPjxyZWN0IHg9IjQ3IiB5PSIzNyIgd2lkdGg9IjciIGhlaWdodD0iMyIgcng9IjEuNSIgZmlsbD0iI2ZmZiIvPjxyZWN0IHg9IjgyIiB5PSI0OSIgd2lkdGg9IjciIGhlaWdodD0iMyIgcng9IjEuNSIgZmlsbD0iI2ZmZiIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxMDguNCAxMTgpIHNrZXdYKC0xMCkiPjxwYXRoIGQ9Ik0tMTIuODU4Mzk4NDM3NSAwLjBRLTEyLjg1ODM5ODQzNzUgMC4wIC0yMi40Njk3MjY1NjI1IDAuMFEtMjIuNDY5NzI2NTYyNSAwLjAgLTIyLjQ2OTcyNjU2MjUgLTQuNzVRLTIyLjQ2OTcyNjU2MjUgLTQuNzUgLTE1LjEyMjA3MDMxMjUgLTQuNzVRLTEzLjAwNjgzNTkzNzUgLTQuNzUgLTEyLjY5MTQwNjI1IC01LjQ3MzYzMjgxMjVRLTEyLjM5NDUzMTI1IC02LjE0MTYwMTU2MjUgLTEyLjM5NDUzMTI1IC02LjgwOTU3MDMxMjVRLTEyLjM5NDUzMTI1IC03LjMyOTEwMTU2MjUgLTEzLjg0MTc5Njg3NSAtOS4xODQ1NzAzMTI1US0xMy44NDE3OTY4NzUgLTkuMTg0NTcwMzEyNSAtMTkuMzUyNTM5MDYyNSAtMTYuMjM1MzUxNTYyNVEtMjAuMjgwMjczNDM3NSAtMTcuNDA0Mjk2ODc1IC0yMC4yODAyNzM0Mzc1IC0xOC44NzAxMTcxODc1US0yMC4yODAyNzM0Mzc1IC0xOS41MTk1MzEyNSAtMjAuMDk0NzI2NTYyNSAtMjAuMTMxODM1OTM3NVEtMTkuNDYzODY3MTg3NSAtMjIuNTA2ODM1OTM3NSAtMTcuNTg5ODQzNzUgLTIzLjExOTE0MDYyNVEtMTcuNTg5ODQzNzUgLTIzLjExOTE0MDYyNSAwLjAgLTI4Ljg3MTA5Mzc1UTAuMCAtMjguODcxMDkzNzUgMC4wIC0yNC4xMjEwOTM3NVEwLjAgLTI0LjEyMTA5Mzc1IC0xMC41OTQ3MjY1NjI1IC0yMC40Mjg3MTA5Mzc1US0xMS44NTY0NDUzMTI1IC0xOS45ODMzOTg0Mzc1IC0xMi4zMDE3NTc4MTI1IC0xOS4xMjk4ODI4MTI1US0xMi40MTMwODU5Mzc1IC0xOC45MjU3ODEyNSAtMTIuNDEzMDg1OTM3NSAtMTguNDYxOTE0MDYyNVEtMTIuNDEzMDg1OTM3NSAtMTcuOTYwOTM3NSAtMTEuODM3ODkwNjI1IC0xNy4xODE2NDA2MjVRLTExLjgzNzg5MDYyNSAtMTcuMTgxNjQwNjI1IC03LjU1MTc1NzgxMjUgLTExLjQxMTEzMjgxMjVRLTQuNjU3MjI2NTYyNSAtNy41MTQ2NDg0Mzc1IC00LjY1NzIyNjU2MjUgLTUuODQ0NzI2NTYyNVEtNC42NTcyMjY1NjI1IC0yLjcyNzUzOTA2MjUgLTYuNTMxMjUgLTEuMzkxNjAxNTYyNVEtOC40OTgwNDY4NzUgMC4wIC0xMi44NTgzOTg0Mzc1IDAuMFogTS0zMy4xNzU3ODEyNSAtNi44ODM3ODkwNjI1US0zMy4xNzU3ODEyNSAtNi44ODM3ODkwNjI1IC0zMy4xNzU3ODEyNSAtMjguODcxMDkzNzVILTI2LjUzMzIwMzEyNVYtOC40NDIzODI4MTI1US0yNi41MzMyMDMxMjUgLTYuNDc1NTg1OTM3NSAtMjUuNjI0MDIzNDM3NSAtNS41NjY0MDYyNVEtMjQuODA3NjE3MTg3NSAtNC43NSAtMjMuNTQ1ODk4NDM3NSAtNC43NVEtMjMuNTQ1ODk4NDM3NSAtNC43NSAtMjEuNzI3NTM5MDYyNSAtNC43NVEtMjEuNzI3NTM5MDYyNSAtNC43NSAtMjEuNzI3NTM5MDYyNSAwLjBRLTIxLjcyNzUzOTA2MjUgMC4wIC0yOC4zNTE1NjI1IDAuMFEtMzAuNzI2NTYyNSAwLjAgLTMxLjkxNDA2MjUgLTEuNzA3MDMxMjVRLTMzLjE3NTc4MTI1IC0zLjUwNjgzNTkzNzUgLTMzLjE3NTc4MTI1IC02Ljg4Mzc4OTA2MjVaIE0tNTkuMzkzNTU0Njg3NSAtMjIuMjY1NjI1SC01Ni42MTAzNTE1NjI1Vi0xOS40ODI0MjE4NzVILTU5LjM5MzU1NDY4NzVaTS01Ny4wNzQyMTg3NSAtMTcuNjI2OTUzMTI1SC01NC4yOTEwMTU2MjVWLTE0Ljg0Mzc1SC01Ny4wNzQyMTg3NVpNLTYxLjcxMjg5MDYyNSAtMTcuNjI2OTUzMTI1SC01OC45Mjk2ODc1Vi0xNC44NDM3NUgtNjEuNzEyODkwNjI1Wk0tNjkuNTYxNTIzNDM3NSAwLjc0MjE4NzVRLTY4LjQ4NTM1MTU2MjUgLTEuMTg3NSAtNjguNDg1MzUxNTYyNSAtMy4zMzk4NDM3NVEtNjguNDg1MzUxNTYyNSAtNS42MDM1MTU2MjUgLTY4LjgwMDc4MTI1IC02Ljc5MTAxNTYyNVEtNjguODAwNzgxMjUgLTYuNzkxMDE1NjI1IC02OS45ODgyODEyNSAtMTEuMTMyODEyNVEtNjkuOTg4MjgxMjUgLTExLjEzMjgxMjUgLTYzLjM0NTcwMzEyNSAtMTEuMTMyODEyNVEtNjMuMzQ1NzAzMTI1IC0xMS4xMzI4MTI1IC02Mi42Nzc3MzQzNzUgLTguMjM4MjgxMjVRLTYyLjM4MDg1OTM3NSAtNi44NjUyMzQzNzUgLTYxLjg2MTMyODEyNSAtNS43NTE5NTMxMjVRLTYxLjM2MDM1MTU2MjUgLTQuNjU3MjI2NTYyNSAtNTkuODIwMzEyNSAtNC42Mzg2NzE4NzVRLTU4LjUwMjkyOTY4NzUgLTQuNjIwMTE3MTg3NSAtNTguMDU3NjE3MTg3NSAtNS42MjIwNzAzMTI1US01Ny4zNzEwOTM3NSAtNy4xODA2NjQwNjI1IC01Ny4zNzEwOTM3NSAtMTEuMTMyODEyNVEtNTcuMzcxMDkzNzUgLTExLjEzMjgxMjUgLTUwLjcyODUxNTYyNSAtMTEuMTMyODEyNVEtNTAuNzI4NTE1NjI1IC03LjMyOTEwMTU2MjUgLTUwLjM3NTk3NjU2MjUgLTYuNDAxMzY3MTg3NVEtNDkuNzA4MDA3ODEyNSAtNC42Mzg2NzE4NzUgLTQ4LjQ4MzM5ODQzNzUgLTQuNjM4NjcxODc1US00Ni4xNjQwNjI1IC00LjYzODY3MTg3NSAtNDYuMTY0MDYyNSAtOC40NjA5Mzc1US00Ni4xNjQwNjI1IC04LjQ2MDkzNzUgLTQ2LjE2NDA2MjUgLTEzLjkxNjAxNTYyNVEtNDYuMTY0MDYyNSAtMTMuOTE2MDE1NjI1IC0zOS41MjE0ODQzNzUgLTEzLjkxNjAxNTYyNVEtMzkuNTIxNDg0Mzc1IC0xMy45MTYwMTU2MjUgLTM5LjUyMTQ4NDM3NSAtNy41NzAzMTI1US0zOS41MjE0ODQzNzUgLTMuODc3OTI5Njg3NSAtNDEuMjI4NTE1NjI1IC0xLjc4MTI1US00Mi41NjQ0NTMxMjUgLTAuMTI5ODgyODEyNSAtNDUuMTgwNjY0MDYyNSAwLjMxNTQyOTY4NzVRLTQ2LjQyMzgyODEyNSAwLjUzODA4NTkzNzUgLTQ4LjUyMDUwNzgxMjUgMC41MzgwODU5Mzc1US01MC4wMjM0Mzc1IDAuNTM4MDg1OTM3NSAtNTEuMDk5NjA5Mzc1IDAuMFEtNTMuODY0MjU3ODEyNSAtMS4zMzU5Mzc1IC01NC4wNDk4MDQ2ODc1IC0zLjEzNTc0MjE4NzVRLTU0LjY5OTIxODc1IC0wLjY2Nzk2ODc1IC01Ny4yNTk3NjU2MjUgMC4wUS01OC41OTU3MDMxMjUgMC4zMzM5ODQzNzUgLTU5Ljg5NDUzMTI1IDAuMzMzOTg0Mzc1US02MS40OTAyMzQzNzUgMC4zMzM5ODQzNzUgLTYyLjc1MTk1MzEyNSAtMS4zMzU5Mzc1US02Mi43NTE5NTMxMjUgMi4wNTk1NzAzMTI1IC02NC4xOTkyMTg3NSA0LjI0OTAyMzQzNzVRLTY2LjQyNTc4MTI1IDcuNjA3NDIxODc1IC03MC43ODYxMzI4MTI1IDguNzk0OTIxODc1US03Mi41NjczODI4MTI1IDkuMjc3MzQzNzUgLTc1LjMxMzQ3NjU2MjUgOS4yNzczNDM3NVEtNzkuMDA1ODU5Mzc1IDkuMjc3MzQzNzUgLTgwLjk1NDEwMTU2MjUgOC42MDkzNzVRLTg2LjM5MDYyNSA2LjczNTM1MTU2MjUgLTg2LjM5MDYyNSAwLjQwODIwMzEyNVEtODYuMzkwNjI1IC0zLjIyODUxNTYyNSAtODQuNDQyMzgyODEyNSAtNi41NjgzNTkzNzVRLTg0LjQ0MjM4MjgxMjUgLTYuNTY4MzU5Mzc1IC03Ny43OTk4MDQ2ODc1IC02LjU2ODM1OTM3NVEtNzkuODAzNzEwOTM3NSAtMi43NDYwOTM3NSAtNzkuNzg1MTU2MjUgMC40MDgyMDMxMjVRLTc5Ljc2NjYwMTU2MjUgMy4zNTgzOTg0Mzc1IC03Ny4xMTMyODEyNSA0LjExOTE0MDYyNVEtNzYuNDA4MjAzMTI1IDQuMzIzMjQyMTg3NSAtNzUuNDI0ODA0Njg3NSA0LjMyMzI0MjE4NzVRLTczLjM4Mzc4OTA2MjUgNC4zMjMyNDIxODc1IC03MS45MzY1MjM0Mzc1IDMuMjQ3MDcwMzEyNVEtNzAuMjg1MTU2MjUgMi4wMDM5MDYyNSAtNjkuNTYxNTIzNDM3NSAwLjc0MjE4NzVaIiBmaWxsPSIjRTYwMDAwIi8+PC9nPjxwYXRoIGQ9Ik0xNiAxMDRoMjZNMTAgMTExaDI0TTE4IDExOGgxOCIgc3Ryb2tlPSIjRTYwMDAwIiBzdHJva2Utd2lkdGg9IjMiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgZmlsbD0ibm9uZSIvPjwvc3ZnPg==", "instapay": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4IiB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCI+PGNpcmNsZSBjeD0iNjQiIGN5PSI2NCIgcj0iNjIiIGZpbGw9IiM0QTBENjYiLz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxMC41IDcxKSI+PHBhdGggZD0iTTAuMzQyNzczNDM3NSAwLjAgMi45NDIxMzg2NzE4NzUgLTEzLjQxNTc3MTQ4NDM3NUg1Ljc1MDk3NjU2MjVMMy4xNDIwODk4NDM3NSAwLjBaIE0xMy4yMzQ3MTY3OTY4NzUgMC4wIDkuNjczNjgxNjQwNjI1IC0xMC43Njg3OTg4MjgxMjVROS40NTQ2ODc1IC05LjIyNjMxODM1OTM3NSA5LjMxMTg2NTIzNDM3NSAtOC40OTMxNjQwNjI1TDcuNjU1MTI2OTUzMTI1IDAuMEg1LjE2MDQ5ODA0Njg3NUw3Ljc2OTM4NDc2NTYyNSAtMTMuNDE1NzcxNDg0Mzc1SDExLjEwMTkwNDI5Njg3NUwxNC42OTE1MDM5MDYyNSAtMi41NTE3NTc4MTI1TDE0LjgwNTc2MTcxODc1IC0zLjMzMjUxOTUzMTI1UTE0LjkxMDQ5ODA0Njg3NSAtNC4xMjI4MDI3MzQzNzUgMTUuMDgxODg0NzY1NjI1IC00Ljk4OTI1NzgxMjVMMTYuNzM4NjIzMDQ2ODc1IC0xMy40MTU3NzE0ODQzNzVIMTkuMjMzMjUxOTUzMTI1TDE2LjYyNDM2NTIzNDM3NSAwLjBaIE0yNC4wMTI4OTA2MjUgMC4xOTA0Mjk2ODc1UTIxLjQ3MDY1NDI5Njg3NSAwLjE5MDQyOTY4NzUgMjAuMTM3NjQ2NDg0Mzc1IC0wLjcwOTM1MDU4NTkzNzVRMTguODA0NjM4NjcxODc1IC0xLjYwOTEzMDg1OTM3NSAxOC41MzgwMzcxMDkzNzUgLTMuNDc1MzQxNzk2ODc1TDIxLjI4OTc0NjA5Mzc1IC0zLjk0MTg5NDUzMTI1UTIxLjQ4OTY5NzI2NTYyNSAtMi44ODUwMDk3NjU2MjUgMjIuMTgwMDA0ODgyODEyNSAtMi4zOTk0MTQwNjI1UTIyLjg3MDMxMjUgLTEuOTEzODE4MzU5Mzc1IDI0LjIwMzMyMDMxMjUgLTEuOTEzODE4MzU5Mzc1UTI3LjQ4ODIzMjQyMTg3NSAtMS45MTM4MTgzNTkzNzUgMjcuNDg4MjMyNDIxODc1IC0zLjgwODU5Mzc1UTI3LjQ4ODIzMjQyMTg3NSAtNC41NzAzMTI1IDI2LjkxNjk0MzM1OTM3NSAtNS4wMTMwNjE1MjM0Mzc1UTI2LjM0NTY1NDI5Njg3NSAtNS40NTU4MTA1NDY4NzUgMjQuNjUwODMwMDc4MTI1IC01Ljg4NDI3NzM0Mzc1UTIyLjg5ODg3Njk1MzEyNSAtNi4zNTA4MzAwNzgxMjUgMjIuMDU2MjI1NTg1OTM3NSAtNi44NTU0Njg3NVEyMS4yMTM1NzQyMTg3NSAtNy4zNjAxMDc0MjE4NzUgMjAuNzcwODI1MTk1MzEyNSAtOC4wODg1MDA5NzY1NjI1UTIwLjMyODA3NjE3MTg3NSAtOC44MTY4OTQ1MzEyNSAyMC4zMjgwNzYxNzE4NzUgLTkuODczNzc5Mjk2ODc1UTIwLjMyODA3NjE3MTg3NSAtMTEuNTU5MDgyMDMxMjUgMjEuODIyOTQ5MjE4NzUgLTEyLjU4NzQwMjM0Mzc1UTIzLjMxNzgyMjI2NTYyNSAtMTMuNjE1NzIyNjU2MjUgMjUuNzgzODg2NzE4NzUgLTEzLjYxNTcyMjY1NjI1UTI4LjA1IC0xMy42MTU3MjI2NTYyNSAyOS40MjEwOTM3NSAtMTIuNzkyMTE0MjU3ODEyNVEzMC43OTIxODc1IC0xMS45Njg1MDU4NTkzNzUgMzEuMTA2Mzk2NDg0Mzc1IC0xMC4zODc5Mzk0NTMxMjVMMjguMzY0MjA4OTg0Mzc1IC05Ljc1UTI4LjE1NDczNjMyODEyNSAtMTAuNjA2OTMzNTkzNzUgMjcuNDU0OTA3MjI2NTYyNSAtMTEuMTE2MzMzMDA3ODEyNVEyNi43NTUwNzgxMjUgLTExLjYyNTczMjQyMTg3NSAyNS42MzE1NDI5Njg3NSAtMTEuNjI1NzMyNDIxODc1UTI0LjQ1MDg3ODkwNjI1IC0xMS42MjU3MzI0MjE4NzUgMjMuNzc0ODUzNTE1NjI1IC0xMS4xODI5ODMzOTg0Mzc1UTIzLjA5ODgyODEyNSAtMTAuNzQwMjM0Mzc1IDIzLjA5ODgyODEyNSAtOS45Njg5OTQxNDA2MjVRMjMuMDk4ODI4MTI1IC05LjUyMTQ4NDM3NSAyMy4zNDYzODY3MTg3NSAtOS4yMDcyNzUzOTA2MjVRMjMuNTkzOTQ1MzEyNSAtOC44OTMwNjY0MDYyNSAyNC4wNzAwMTk1MzEyNSAtOC42NTk3OTAwMzkwNjI1UTI0LjU0NjA5Mzc1IC04LjQyNjUxMzY3MTg3NSAyNS45NTUyNzM0Mzc1IC04LjA0NTY1NDI5Njg3NVEyNy40NjkxODk0NTMxMjUgLTcuNjI2NzA4OTg0Mzc1IDI4LjE5MjgyMjI2NTYyNSAtNy4yNjAxMzE4MzU5Mzc1UTI4LjkxNjQ1NTA3ODEyNSAtNi44OTM1NTQ2ODc1IDI5LjM0OTY4MjYxNzE4NzUgLTYuNDM2NTIzNDM3NVEyOS43ODI5MTAxNTYyNSAtNS45Nzk0OTIxODc1IDMwLjAxMTQyNTc4MTI1IC01LjM4OTE2MDE1NjI1UTMwLjIzOTk0MTQwNjI1IC00Ljc5ODgyODEyNSAzMC4yMzk5NDE0MDYyNSAtNC4wMjc1ODc4OTA2MjVRMzAuMjM5OTQxNDA2MjUgLTEuOTcwOTQ3MjY1NjI1IDI4LjY1OTM3NSAtMC44OTAyNTg3ODkwNjI1UTI3LjA3ODgwODU5Mzc1IDAuMTkwNDI5Njg3NSAyNC4wMTI4OTA2MjUgMC4xOTA0Mjk2ODc1WiBNMzkuMjI4MDc2MTcxODc1IC0xMS4yNDQ4NzMwNDY4NzUgMzcuMDM4MTM0NzY1NjI1IDAuMEgzNC4yMjkyOTY4NzVMMzYuNDE5MjM4MjgxMjUgLTExLjI0NDg3MzA0Njg3NUgzMi4wODY5NjI4OTA2MjVMMzIuNTA1OTA4MjAzMTI1IC0xMy40MTU3NzE0ODQzNzVINDMuOTg4ODE4MzU5Mzc1TDQzLjU2OTg3MzA0Njg3NSAtMTEuMjQ0ODczMDQ2ODc1WiBNNTEuOTEwNTQ2ODc1IDAuMCA1MS4zODY4NjUyMzQzNzUgLTMuNDI3NzM0Mzc1SDQ2LjI3MzgyODEyNUw0NC40MTcxMzg2NzE4NzUgMC4wSDQxLjYxNzgyMjI2NTYyNUw0OS4xMTEyMzA0Njg3NSAtMTMuNDE1NzcxNDg0Mzc1SDUyLjQyNDcwNzAzMTI1TDU0LjY5MDgyMDMxMjUgMC4wWk01MC4zNTg1NDQ5MjE4NzUgLTExLjM0OTYwOTM3NVE1MC4xNTg1OTM3NSAtMTAuNzQwMjM0Mzc1IDQ5LjQyNTQzOTQ1MzEyNSAtOS4zMzEwNTQ2ODc1TDQ3LjQwNjg4NDc2NTYyNSAtNS41NDE1MDM5MDYyNUg1MS4xNjc4NzEwOTM3NUw1MC41Mjk5MzE2NDA2MjUgLTkuODQ1MjE0ODQzNzVRNTAuMzU4NTQ0OTIxODc1IC0xMS4xMzA2MTUyMzQzNzUgNTAuMzU4NTQ0OTIxODc1IC0xMS4zNDk2MDkzNzVaIiBmaWxsPSIjZmZmIi8+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoNTYuMSAwKSI+PHBhdGggZD0iTTAgLTE0IEw1LjUgLTcgTDAgMCBMMi42IDAgTDguMSAtNyBMMi42IC0xNHoiIGZpbGw9IiNmZmYiLz48cGF0aCBkPSJNNCAtMTQgTDkuNSAtNyBMNCAwIEw2LjYgMCBMMTIuMSAtNyBMNi42IC0xNHoiIGZpbGw9IiNmZmYiLz48L2c+PHBhdGggdHJhbnNmb3JtPSJ0cmFuc2xhdGUoNjguMSAwKSIgZD0iTTguMDkzMjYxNzE4NzUgLTEzLjQxNTc3MTQ4NDM3NVExMC40MzU1NDY4NzUgLTEzLjQxNTc3MTQ4NDM3NSAxMS43MzUyMjk0OTIxODc1IC0xMi4zNDkzNjUyMzQzNzVRMTMuMDM0OTEyMTA5Mzc1IC0xMS4yODI5NTg5ODQzNzUgMTMuMDM0OTEyMTA5Mzc1IC05LjM5NzcwNTA3ODEyNVExMy4wMzQ5MTIxMDkzNzUgLTcuMjU1MzcxMDkzNzUgMTEuNTczMzY0MjU3ODEyNSAtNS45ODkwMTM2NzE4NzVRMTAuMTExODE2NDA2MjUgLTQuNzIyNjU2MjUgNy42NjQ3OTQ5MjE4NzUgLTQuNzIyNjU2MjVINC4wNzUxOTUzMTI1TDMuMTQyMDg5ODQzNzUgMC4wSDAuMzQyNzczNDM3NUwyLjk0MjEzODY3MTg3NSAtMTMuNDE1NzcxNDg0Mzc1Wk00LjQ4NDYxOTE0MDYyNSAtNi44ODQwMzMyMDMxMjVINy4yMzYzMjgxMjVROC43MTIxNTgyMDMxMjUgLTYuODg0MDMzMjAzMTI1IDkuNDUwMDczMjQyMTg3NSAtNy40MzYyNzkyOTY4NzVRMTAuMTg3OTg4MjgxMjUgLTcuOTg4NTI1MzkwNjI1IDEwLjE4Nzk4ODI4MTI1IC05LjI0NTM2MTMyODEyNVExMC4xODc5ODgyODEyNSAtMTAuMjE2NTUyNzM0Mzc1IDkuNTc4NjEzMjgxMjUgLTEwLjcyNTk1MjE0ODQzNzVROC45NjkyMzgyODEyNSAtMTEuMjM1MzUxNTYyNSA3LjgyNjY2MDE1NjI1IC0xMS4yMzUzNTE1NjI1SDUuMzMyMDMxMjVaIE0yMi4yOTkxNjk5MjE4NzUgMC4wIDIxLjc3NTQ4ODI4MTI1IC0zLjQyNzczNDM3NUgxNi42NjI0NTExNzE4NzVMMTQuODA1NzYxNzE4NzUgMC4wSDEyLjAwNjQ0NTMxMjVMMTkuNDk5ODUzNTE1NjI1IC0xMy40MTU3NzE0ODQzNzVIMjIuODEzMzMwMDc4MTI1TDI1LjA3OTQ0MzM1OTM3NSAwLjBaTTIwLjc0NzE2Nzk2ODc1IC0xMS4zNDk2MDkzNzVRMjAuNTQ3MjE2Nzk2ODc1IC0xMC43NDAyMzQzNzUgMTkuODE0MDYyNSAtOS4zMzEwNTQ2ODc1TDE3Ljc5NTUwNzgxMjUgLTUuNTQxNTAzOTA2MjVIMjEuNTU2NDk0MTQwNjI1TDIwLjkxODU1NDY4NzUgLTkuODQ1MjE0ODQzNzVRMjAuNzQ3MTY3OTY4NzUgLTExLjEzMDYxNTIzNDM3NSAyMC43NDcxNjc5Njg3NSAtMTEuMzQ5NjA5Mzc1WiBNMzIuNzgyMTc3NzM0Mzc1IDAuMEgyOS45ODI4NjEzMjgxMjVMMzEuMDQ5MjY3NTc4MTI1IC01LjUwMzQxNzk2ODc1TDI3LjUyNjMxODM1OTM3NSAtMTMuNDE1NzcxNDg0Mzc1SDMwLjMwNjU5MTc5Njg3NUwzMi43NzI2NTYyNSAtNy42NTUyNzM0Mzc1TDM3LjI4NTgzOTg0Mzc1IC0xMy40MTU3NzE0ODQzNzVINDAuMzYxMjc5Mjk2ODc1TDMzLjg0ODU4Mzk4NDM3NSAtNS41MDM0MTc5Njg3NVoiIGZpbGw9IiNmZmYiLz48L2c+PC9zdmc+", "whatsapp": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4IiB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJnIiB4MT0iMCIgeTE9IjAiIHgyPSIwIiB5Mj0iMSI+PHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjNUZEMzZFIi8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjMUZBMjNGIi8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHBhdGggZD0iTTY0IDZDMzIgNiA2IDMxLjUgNiA2M2MwIDEwLjQgMi45IDIwLjEgOCAyOC41TDYgMTIybDMxLjUtOC4yQzQ2IDExOC40IDU0LjcgMTIwIDY0IDEyMGMzMiAwIDU4LTI1LjUgNTgtNTdTOTYgNiA2NCA2eiIgZmlsbD0idXJsKCNnKSIvPjxjaXJjbGUgY3g9IjY0IiBjeT0iNjIiIHI9IjM3IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmYiIHN0cm9rZS13aWR0aD0iNiIvPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDQwIDM4KSBzY2FsZSgyKSI+PHBhdGggZD0iTTYuNjIgMTAuNzljMS40NCAyLjgzIDMuNzYgNS4xNCA2LjU5IDYuNTlsMi4yLTIuMmMuMjctLjI3LjY3LS4zNiAxLjAyLS4yNCAxLjEyLjM3IDIuMzMuNTcgMy41Ny41Ny41NSAwIDEgLjQ1IDEgMVYyMGMwIC41NS0uNDUgMS0xIDEtOS4zOSAwLTE3LTcuNjEtMTctMTcgMC0uNTUuNDUtMSAxLTFoMy41Yy41NSAwIDEgLjQ1IDEgMSAwIDEuMjUuMiAyLjQ1LjU3IDMuNTcuMTEuMzUuMDMuNzQtLjI1IDEuMDJsLTIuMiAyLjJ6IiBmaWxsPSIjZmZmIi8+PC9nPjwvc3ZnPg=="};

return {ICONS};
})();
__m["features/invoices/sheetFrame"] = (() => {
const {el} = __m["core/dom"];
const {formatDate} = __m["core/formatters"];
const {ICONS} = __m["infrastructure/assets/iconsData"];
const {ICON_LABELS} = __m["features/invoices/sheetDesign"];

/** الأجزاء الثابتة في الفاتورة: الترويسة + مستطيل (الاسم/التاريخ/الهاتف)، والتذييل. تصميمها من sheetDesign. */
const cf = (label, value) => el('span', { className: 'cf' }, el('small', { textContent: label }), el('b', { textContent: value }));

/** بيانات العميل والتاريخ: تظهر على الشاشة وفي PDF، ويُطبع المستطيل بعناوينه وقيمه فارغة (انظر CSS). blank = قالب فارغ. */
const custStrip = (d, blank = false) => el('div', { className: 'sh-cust scr-only' },
  cf('اسم صاحب الفاتورة:', blank ? '' : d.customer?.name || ''),
  cf('التاريخ:', blank ? '' : formatDate(d.invoice.invoiceDate)),
  cf('الهاتف:', blank ? '' : d.customer?.phone || '—'));

function buildHead(g, d, blank, heightMm) {
  const logo = el('img', { src: g.logo || 'assets/logo.webp', alt: '', className: 'logo' });
  logo.onerror = () => logo.replaceWith(el('div', { className: 'logo ph', textContent: 'الشعار' }));
  const text = el('div', { className: 'sh-txt' },
    el('h2', { textContent: g.name }),
    el('div', { className: 'sh-sub' }, el('i'), el('span', { textContent: g.sub }), el('i')),
    el('div', { className: 'sh-tag', textContent: g.tag }));
  return el('div', { className: 'sh-top', style: `height:${heightMm}mm` },
    el('div', { className: 'sh-head', style: `background-color:${g.navy}` }, text, logo),
    el('div', { className: 'sh-gold' }), custStrip(d, blank));
}

function buildFoot(g, clause, heightMm) {
  const icons = ICON_LABELS.filter(([key]) => g.icons[key])
    .map(([key, title]) => el('img', { src: ICONS[key] || `assets/icons/${key}.svg`, alt: title, title, className: 'ico' }));
  const contact = el('span', { className: 'contact' },
    ...(icons.length ? [el('span', { className: 'ico-row' }, ...icons)] : []),
    ...(g.phone ? [el('span', { className: 'num', textContent: g.phone })] : []));
  const block = (label, extra = '') => el('span', { className: 'sh-blk' },
    el('span', { textContent: label }), el('span', { className: 'stamp ' + extra }));
  return el('div', { className: 'sh-foot', style: `height:${heightMm}mm` },
    el('p', { className: 'clause', textContent: clause }),
    el('div', { className: 'sh-row' }, block(g.signLabel, 'sigbox'), contact, block(g.admin ? `الإدارة : ${g.admin}` : '')));
}

/** علامة مائية في منتصف منطقة الجدول (هوامش area بالمليمتر من حواف الورقة)؛ تتكرر في كل صفحة عند الطباعة. */
function buildWatermark(wm, area) {
  const img = el('img', { src: 'assets/watermark.webp', alt: '', style: `opacity:${wm.opacity / 100};max-width:${wm.size}%` });
  const box = `top:${area.top}mm;bottom:${area.bottom}mm;left:${area.left}mm;right:${area.right}mm`;
  return el('div', { className: 'wm', style: box }, img);
}

/** يصغّر خط العنصر خطوة خطوة حتى يتسع في العرض المتاح (أدنى حجم 10px). */
function shrinkToFit(node, available, min = 10) {
  if (!available) return;
  let size = parseFloat(getComputedStyle(node).fontSize);
  for (let i = 0; i < 60 && node.scrollWidth > available && size > min; i++) { size -= 0.5; node.style.fontSize = size + 'px'; }
}

/** يجعل نصوص الترويسة (الاسم والشعار الفرعي) وشريط بيانات العميل في سطر واحد مهما كان طول النص أو نوع الخط على الجهاز.
 *  يُستدعى بعد إدراج الورقة في الصفحة (القياس يحتاج تخطيطاً فعلياً)، وبهامش أمان 8% لاختلاف الخطوط عند التحويل إلى صورة/PDF. */
function fitSheetText(root) {
  root.querySelectorAll('.sh-head .sh-txt').forEach(box => {
    const width = box.clientWidth * 0.92;
    box.querySelectorAll('h2,.sh-tag').forEach(n => { n.style.whiteSpace = 'nowrap'; shrinkToFit(n, width); });
    box.querySelectorAll('.sh-sub span').forEach(n => { n.style.whiteSpace = 'nowrap'; shrinkToFit(n, width * 0.7); });
  });
  root.querySelectorAll('.sh-cust').forEach(strip => {
    const cells = [...strip.querySelectorAll('.cf')], over = () => strip.scrollWidth > strip.clientWidth + 1;
    let size = parseFloat(getComputedStyle(cells[0] || strip).fontSize);
    for (let i = 0; i < 20 && over() && size > 11; i++) { size -= 0.5; cells.forEach(c => { c.style.fontSize = size + 'px'; }); }
    if (over() && cells[0]) cells[0].style.flex = '1 1 0'; // اسم طويل جداً: يُقصّ بنقاط بدل أن يخرج من الشريط
  });
}

return {buildHead, buildFoot, buildWatermark, fitSheetText};
})();
__m["features/invoices/sheet"] = (() => {
const {el} = __m["core/dom"];
const {invoiceTotals} = __m["domain/accounting"];
const {formatEGP, formatDate} = __m["core/formatters"];
const {getKV, setKV} = __m["infrastructure/db/store"];
const {DEFAULT_DESIGN, getDesign} = __m["features/invoices/sheetDesign"];
const {buildFoot, buildHead, buildWatermark} = __m["features/invoices/sheetFrame"];
const DEFAULT_CLAUSE = 'اذا حدث ارتفاع في الاسعار خارج عن ارادتنا من تعويم او حروب او ازمات داخل البلد خلال فتره التعاقد يتم احتساب نسبه الزياده علي العقد وذلك بعد ال50% المقدم واذا تم دفع ال 75% يتحمل المصنع الزيادات.';
// إعدادات الورق المطبوع مسبقاً: الأبعاد بالمليمتر (ارتفاع الترويسة/التذييل المطبوعين على الورقة + الهامش الجانبي)
// مقاس الترويسة والتذييل ثابت بالمليمتر ولا يتأثر بعدد البنود: الورق الجاهز المطبوع بالألوان يحمل نفس المقاس بالضبط
const HEAD_MM = 56, FOOT_MM = 54, EDGE_MM = 3;
const PAGE_MM = 297, SHEET_MM = 296, GAP_MM = 1; // ارتفاع الورقة، وارتفاع الفاتورة الكاملة، وفاصل أمان 1 مم عن الترويسة والتذييل
/** منطقة الطباعة (مم) = المساحة البيضاء بين الترويسة والتذييل في القالب الفارغ. */
const templateArea = () => ({
  top: HEAD_MM + EDGE_MM + GAP_MM,
  bottom: PAGE_MM - (SHEET_MM - EDGE_MM - FOOT_MM) + GAP_MM,
  left: EDGE_MM, right: EDGE_MM,
});
const DEFAULT_LAYOUT = { mode: 'letterhead', ...templateArea(), totals: true, payments: true, ft: EDGE_MM, fb: EDGE_MM, fl: EDGE_MM, fr: EDGE_MM };
const TPL_VERSION = 2, OPTS_VERSION = 1; // إصدارات ضبط تلقائي لمرة واحدة (انظر getLayout)
async function getLayout() {
  const s = await getKV('settings', 'printLayout', {}), saved = { ...s }, o = { ...DEFAULT_LAYOUT, ...s };
  if (s.side !== undefined) { if (s.left === undefined) o.left = s.side; if (s.right === undefined) o.right = s.side; }
  delete o.side; delete saved.side;
  const once = async (key, version, apply) => {
    if (await getKV('settings', key, 0) === version) return;
    apply(o); apply(saved); await setKV('settings', key, version); await setKV('settings', 'printLayout', saved);
  };
  // منطقة الطباعة = المساحة البيضاء في القالب (تتغير عند تغيير مقاس الترويسة/التذييل)
  await once('printLayoutTpl', TPL_VERSION, x => Object.assign(x, templateArea()));
  // طباعة الإجمالي/المدفوعات/المتبقي وسجل الدفعات مفعّلتان دائماً افتراضياً
  await once('printLayoutOpts', OPTS_VERSION, x => Object.assign(x, { totals: true, payments: true }));
  o.design = await getDesign();
  return o;
}

const td = (t, c = '') => el('td', { textContent: t, className: c });
const tds = (t, rs, c = '') => el('td', { textContent: t, rowSpan: rs, className: c });
const headerRow = showPrice => el('tr', {}, ...['م', 'الصنف', 'المواصفات والمشتملات', 'المقاس (عرض × طول)', 'الكمية', ...(showPrice ? ['السعر'] : [])].map(x => el('th', { textContent: x })));
const colgroup = showPrice => el('colgroup', {}, ...(showPrice ? [7, 12, 41, 16, 8, 16] : [7, 13, 48, 20, 12]).map(w => el('col', { style: `width:${w}%` })));
const showPriceOf = d => d.items.some(i => i.unitPricePiastres > 0);

// كل مشتمل في سطر مستقل ومقاسه (عرض × طول) في عمود المقاس أمامه؛ الفواتير القديمة بلا lines تُعرض كما كانت.
function itemRows(d, showPrice) {
  const rows = [];
  d.items.forEach((i, n) => {
    const lines = i.lines && i.lines.length ? i.lines.map(l => ({ ...l })) : [{ text: i.description, size: i.sizeText || '—' }];
    if (i.notes) lines.push({ text: `ملاحظات: ${i.notes}`, size: '' });
    const rs = lines.length;
    lines.forEach((ln, k) => {
      const tr = el('tr', { className: k === rs - 1 ? 'last' : '' });
      if (k === 0) tr.append(tds(n + 1, rs, 'mid c'), tds(i.category, rs, 'mid'));
      tr.append(td(ln.text, 'pre'), td(ln.size, 'sz'));
      if (k === 0) { tr.append(tds(i.qty, rs, 'mid c num')); if (showPrice) tr.append(tds(i.unitPricePiastres > 0 ? formatEGP(i.qty * i.unitPricePiastres) : '—', rs, 'mid c amt')); }
      rows.push(tr);
    });
  });
  return rows;
}
const payTable = pays => el('div', {}, el('h3', { textContent: 'سجل الدفعات المسددة بالتاريخ' }), el('table', { className: 'sh-pay' }, el('thead', {}, el('tr', {}, ...['التاريخ', 'المبلغ', 'طريقة الدفع', 'سند القبض', 'ملاحظات'].map(x => el('th', { textContent: x })))),
  el('tbody', {}, ...pays.map(p => el('tr', {}, td(formatDate(p.paidAt)), td(formatEGP(p.amountPiastres), 'amt'), td(p.method), td(p.receiptNo || '—'), td(p.notes || '—'))))));
const sumTable = t => {
  const sum = [['الإجمالي', t.net, 'net'], ['المدفوعات', t.paid, 'paid'], ['المتبقي', t.remaining, 'due']];
  if (t.credit) sum.push(['رصيد دائن للعميل (زيادة عن المطلوب)', t.credit, 'credit']);
  return el('table', { className: 'sh-sum' }, el('tbody', {}, ...sum.map(([k, v, c]) => el('tr', { className: c }, td(k), td(formatEGP(v), 'num')))));
};

/** وضع الورق المطبوع مسبقاً: يُطبع الجدول فقط. صفّا فراغ في thead/tfoot يحجزان مكان الترويسة والتذييل المطبوعين ويتكرران في كل صفحة. */
function letterhead(d, o) {
  const showPrice = showPriceOf(d), cols = showPrice ? 6 : 5, pays = d.payments.filter(p => p.status === 'active');
  const sp = h => el('tr', { className: 'sp' }, el('td', { colSpan: cols, style: `height:${Number(h) || 0}mm` }));
  const full = n => el('tr', { className: 'xr' }, el('td', { colSpan: cols }, n));
  const body = [];
  // وضع «عرض الفاتورة» = الجدول فقط: مستطيل (الاسم/التاريخ/الهاتف) موجود أصلاً في القالب المطبوع مسبقاً فلا يُعرض هنا
  body.push(...itemRows(d, showPrice));
  if (o.payments && pays.length) body.push(full(payTable(pays)));
  if (o.totals) body.push(full(sumTable(invoiceTotals(d.items, d.payments, d.invoice))));
  const table = el('table', { className: 'sh-items lh-table' }, colgroup(showPrice), el('thead', {}, sp(o.top), headerRow(showPrice)), el('tfoot', {}, sp(o.bottom)), el('tbody', {}, ...body));
  return el('div', { className: 'sheet lh', style: `padding:0 ${Number(o.right ?? o.side) || 0}mm 0 ${Number(o.left ?? o.side) || 0}mm` }, table);
}

/** الفاتورة الكاملة (بلا ضغط تلقائي). opts.blank = قالب فارغ: الترويسة والمستطيل والتذييل فقط بلا جدول ولا بيانات. */
function buildFull(d, clause, o = {}) {
  const g = o.design || DEFAULT_DESIGN, blank = !!o.blank, body = el('div', { className: 'sh-body' });
  if (!blank) {
    const t = invoiceTotals(d.items, d.payments, d.invoice), showPrice = showPriceOf(d);
    const pays = d.payments.filter(p => p.status === 'active');
    body.append(el('table', { className: 'sh-items' }, colgroup(showPrice),
      el('thead', {}, headerRow(showPrice)), el('tbody', {}, ...itemRows(d, showPrice))));
    if (pays.length) body.append(payTable(pays));
    body.append(sumTable(t));
  }
  // الهوامش (من الإعدادات) بالمليمتر، والترويسة والتذييل بمقاس ثابت، واللونان من التصميم
  const mm = x => (Number.isFinite(Number(x)) ? Number(x) : EDGE_MM) + 'mm';
  const pad = `padding:${mm(o.ft)} ${mm(o.fr)} ${mm(o.fb)} ${mm(o.fl)};--navy:${g.navy};--gold:${g.gold}`;
  return el('div', { className: 'sheet' + (blank ? ' blank' : ''), style: pad },
    buildHead(g, d, blank, HEAD_MM), body, buildFoot(g, clause, FOOT_MM));
}

/** ترقيم الصفحات «صفحة X من N» (تجريبي، اختياري من الإعدادات): يحتاج Chrome/Edge حديثاً. */
function applyPageNumbers(on) {
  document.body.classList.toggle('pn', !!on);
  let st = document.getElementById('pn-style');
  if (on && !st) { st = Object.assign(document.createElement('style'), { id: 'pn-style', textContent: '@page{size:A4 portrait;margin:0 0 11mm;@bottom-center{content:"صفحة " counter(page) " من " counter(pages);font:600 9pt Tahoma,Arial,sans-serif;color:#667489}}' }); document.head.append(st); }
  if (!on && st) st.remove();
}

// ===== ضغط تلقائي: كل المحتوى في صفحة A4 واحدة =====
// مستويات fit-1..fit-5 في الـ CSS تقلّص المسافات ثم الخطوط تدريجياً؛ نختار أقل مستوى يكفي.
const FIT_MAX = 5, FIT_MAX_LH = 7; // الورق الجاهز يتحمل ضغطاً أكبر لأن الترويسة والتذييل خارج الجدول
const setFit = (n, l) => { for (let i = 1; i <= FIT_MAX_LH; i++) n.classList.remove('fit-' + i); if (l) n.classList.add('fit-' + l); };
/** يقيس خارج الشاشة بعرض A4 (794px). حد الارتفاع ≈ 293.7مم (أو أقل مع ترقيم الصفحات) لترك هامش أمان. */
/** يختار أقل مستوى ضغط تتسع عنده البنود في صفحة واحدة. الورق الجاهز: إن لم يكفِ أقصى ضغط يبقى الحجم المقروء وتمتد الصفحات. */
function measureFit(make, lh) {
  const node = make(); node.classList.add('measuring'); if (!lh) node.classList.add('pdf'); node.style.minHeight = '0';
  const host = el('div', { style: 'position:fixed;left:-12000px;top:0;width:794px;visibility:hidden' }, node); document.body.append(host);
  const limit = document.body.classList.contains('pn') ? 1068 : 1110, max = lh ? FIT_MAX_LH : FIT_MAX;
  try {
    for (let l = 0; l <= max; l++) { setFit(node, l); if (node.offsetHeight <= limit) return { level: l, scale: 1 }; }
    // الترويسة والتذييل بمقاس ثابت: لا تصغير للورقة كلها أبداً؛ إن زادت البنود عن أقصى ضغط تمتد الصفحات
    return lh ? { level: FIT_MAX, scale: 1, overflow: true } : { level: FIT_MAX, scale: 1 };
  } finally { host.remove(); }
}

const OVERFLOW_NOTE = 'البنود كثيرة جداً: لا تتسع في صفحة واحدة حتى بأصغر خط مقروء، فستُطبع على أكثر من صفحة.';

function sheet(d, clause = DEFAULT_CLAUSE, opts = {}) {
  const lh = opts.mode === 'letterhead', wm = (opts.design || DEFAULT_DESIGN).wm;
  // العلامة المائية: في منطقة الجدول؛ القالب الفارغ لا يحملها (إلا في المعاينة) لأنها تُطبع مع الجدول
  const addWm = node => {
    if (!wm.on || (opts.blank && !opts.previewWm)) return node;
    node.classList.add('has-wm');
    node.append(buildWatermark(wm, lh && !opts.blank ? opts : templateArea()));
    return node;
  };
  if (opts.blank) return addWm(buildFull(d, clause, opts));
  const make = () => lh ? letterhead(d, opts) : buildFull(d, clause, opts), node = make();
  if (typeof document === 'undefined') return node;
  const f = measureFit(make, lh); setFit(node, f.level);
  if (f.overflow) node.prepend(el('div', { className: 'scr-only fit-warn', textContent: OVERFLOW_NOTE }));
  if (f.scale < 1) { node.dataset.fitScale = String(f.scale); if (!opts.noZoom) node.style.zoom = f.scale; }
  return addWm(node);
}

return {DEFAULT_CLAUSE, templateArea, getLayout, applyPageNumbers, sheet};
})();
__m["features/invoices/invoiceDefaults"] = (() => {
// قيم مساعدة مشتركة لشاشات الفاتورة.
const {getKV} = __m["infrastructure/db/store"];
const {DEFAULT_CLAUSE} = __m["features/invoices/sheet"];

const clause = () => getKV('settings', 'priceClause', DEFAULT_CLAUSE);
const today = () => new Date().toISOString().slice(0, 10);

return {clause, today};
})();
__m["features/invoices/editor/customerPicker"] = (() => {
// اختيار العميل في شاشة الفاتورة: مربع بحث واحد بقائمة نتائج (combobox) وخيار «عميل جديد» داخل القائمة نفسها.
// يدعم لوحة المفاتيح (↑ ↓ Enter Esc) وقارئ الشاشة، ويكشف تكرار العميل عند الحفظ.
const {el} = __m["core/dom"];
const {normText, normalizePhone, toLatinDigits} = __m["core/validators"];
const {lab} = __m["ui/controls"];
const {confirmDialog} = __m["ui/dialog"];

const MAX_SHOWN = 30;
const NEW = 'new';
const digitsOf = (text) => toLatinDigits(text).replace(/\D/g, '');
const labelOf = (c) => `${c.name}${c.phone ? ' — ' + c.phone : ''}`;
let comboSeq = 0;

/**
 * options: { customers, exceptional, editing, paymentsLocked, preselectId, onChange }
 *  - exceptional: فاتورة استثنائية (الهاتف اختياري، والعميل اليدوي هو الخيار الأول والافتراضي)
 *  - editing: فاتورة قائمة (لا إضافة عميل جديد)، وpaymentsLocked يمنع تغيير العميل بعد وجود دفعات
 * يعيد { fields, manualBox, current(), resolve() } — resolve() غير متزامنة لأنها قد تسأل عن عميل مكرر.
 */
function createCustomerPicker({ customers, exceptional, editing, paymentsLocked, preselectId, onChange }) {
  const manualAllowed = !editing;
  const phoneRequired = !exceptional;
  const manualText = exceptional ? '— إدخال اسم عميل يدوياً —' : '＋ عميل جديد';
  const id = `cust-combo-${++comboSeq}`;

  let selected = null;     // { id } لعميل موجود، أو NEW، أو null (لم يُختر بعد)
  let entries = [];        // عناصر القائمة المعروضة حالياً
  let active = -1;         // العنصر المظلَّل بلوحة المفاتيح

  // ---- العناصر ----
  const input = el('input', {
    className: 'combo-input', type: 'text', placeholder: 'ابحث بالاسم أو الهاتف…', autocomplete: 'off', spellcheck: false, id: `${id}-in`,
  });
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', `${id}-list`);
  const clear = el('button', { className: 'combo-clear', type: 'button', textContent: '×', hidden: true });
  clear.setAttribute('aria-label', 'تغيير العميل');
  clear.title = 'تغيير العميل';
  const list = el('ul', { className: 'combo-list', id: `${id}-list`, hidden: true });
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'نتائج البحث عن العميل');
  const combo = el('div', { className: 'combo' }, input, clear, list);

  const nameInput = el('input', { placeholder: 'اسم العميل' });
  const phoneInput = el('input', { placeholder: phoneRequired ? '11 رقماً' : '11 رقماً (اختياري)', inputMode: 'numeric', maxLength: 11 });
  const manualBox = el('div', { className: 'new-cust' },
    el('div', { className: 'row' },
      lab(exceptional ? 'اسم العميل' : 'اسم العميل الجديد', nameInput),
      lab(phoneRequired ? 'رقم الهاتف (11 رقماً)' : 'رقم الهاتف', phoneInput)));

  // ---- القائمة ----
  const customerById = (cid) => customers.find((c) => c.id === cid);

  const entriesFor = (query) => {
    const text = normText(query), digits = digitsOf(query);
    const found = customers
      .filter((c) => !text || normText(c.name).includes(text) || (digits && (c.phone || '').includes(digits)))
      .slice(0, MAX_SHOWN).map((customer) => ({ kind: 'customer', customer }));
    const manual = manualAllowed ? [{ kind: NEW, query: query.trim() }] : [];
    return exceptional ? [...manual, ...found] : [...found, ...manual];
  };

  const optionNode = (entry, index) => {
    const li = el('li', { className: 'combo-opt', id: `${id}-o${index}` });
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', String(index === active));
    li.dataset.index = String(index);
    if (entry.kind === NEW) {
      li.classList.add('new');
      li.textContent = exceptional || !entry.query ? manualText : `＋ عميل جديد «${entry.query}»`;
    } else {
      const phone = entry.customer.phone ? el('span', { className: 'ph', textContent: entry.customer.phone }) : '';
      li.append(el('b', { textContent: entry.customer.name }), phone);
    }
    return li;
  };

  const placeList = () => {
    // القائمة ثابتة الموضع (fixed) كي لا تقصّها بطاقة الصفحة، وتنقلب للأعلى إن ضاق المكان تحتها
    const rect = input.getBoundingClientRect();
    const below = innerHeight - rect.bottom;
    Object.assign(list.style, { left: `${rect.left}px`, width: `${rect.width}px` });
    if (below < 240 && rect.top > below) {
      Object.assign(list.style, { top: 'auto', bottom: `${innerHeight - rect.top + 4}px`, maxHeight: `${Math.min(280, rect.top - 12)}px` });
    } else {
      Object.assign(list.style, { bottom: 'auto', top: `${rect.bottom + 4}px`, maxHeight: `${Math.min(280, below - 12)}px` });
    }
  };

  const paint = () => {
    list.replaceChildren(...entries.map(optionNode));
    if (manualAllowed && !entries.some((e) => e.kind === 'customer') && input.value.trim() && selected === null) {
      const none = el('li', { className: 'combo-none', textContent: 'لا يوجد عميل مطابق' });
      none.setAttribute('role', 'presentation');
      list.prepend(none);
    }
    const current = active >= 0 ? list.querySelector(`#${id}-o${active}`) : null;
    if (!current) { input.removeAttribute('aria-activedescendant'); return; }
    input.setAttribute('aria-activedescendant', current.id);
    current.scrollIntoView({ block: 'nearest' });
  };

  const open = (query) => {
    entries = entriesFor(query);
    active = entries.findIndex((e) => e.kind === 'customer');
    if (active < 0) active = entries.length ? 0 : -1;
    paint();
    list.hidden = !entries.length;
    input.setAttribute('aria-expanded', String(!list.hidden));
    if (!list.hidden) { placeList(); addEventListener('resize', placeList); addEventListener('scroll', placeList, true); }
  };
  const close = () => {
    list.hidden = true; active = -1;
    input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant');
    removeEventListener('resize', placeList); removeEventListener('scroll', placeList, true);
  };

  // ---- الحالة ----
  const sync = () => {
    manualBox.hidden = selected !== NEW;
    clear.hidden = !selected || !!paymentsLocked;
    combo.classList.toggle('has-value', !!selected);
  };

  /** ما كُتب في البحث يُنقل لحقول العميل الجديد: 11 رقماً = هاتف، وإلا نص بلا أرقام = اسم. */
  const prefillFromSearch = (query) => {
    const text = query.trim(), digits = digitsOf(text);
    if (digits.length === 11) { if (!phoneInput.value) phoneInput.value = digits; }
    else if (text && !digits && !nameInput.value) nameInput.value = text;
  };

  const choose = (entry) => {
    const query = input.value;
    if (entry.kind === NEW) {
      selected = NEW;
      if (!exceptional) prefillFromSearch(query);
      input.value = manualText;
    } else {
      selected = { id: entry.customer.id };
      input.value = labelOf(entry.customer);
    }
    close(); sync(); onChange();
    if (selected === NEW) nameInput.focus();
  };

  const reset = () => {
    selected = null; input.value = ''; sync(); onChange(); input.focus(); open('');
  };

  input.oninput = () => {
    if (selected !== null) selected = null;   // الكتابة تلغي الاختيار الحالي وتعود للبحث
    sync(); open(input.value); onChange();
  };
  input.onfocus = () => { if (!paymentsLocked) { if (selected) input.select(); open(selected ? '' : input.value); } };
  input.onblur = () => close();
  input.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) { open(selected ? '' : input.value); return; }
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length;
      paint();
    } else if (e.key === 'Enter') {
      if (!list.hidden && active >= 0) { e.preventDefault(); choose(entries[active]); } else e.preventDefault();
    } else if (e.key === 'Escape') {
      if (!list.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
    }
  };
  // mousedown (لا click) مع منع الافتراضي: يبقى التركيز في الحقل فلا تُغلق القائمة قبل الاختيار
  list.onmousedown = (e) => {
    e.preventDefault();
    const node = e.target.closest('.combo-opt');
    if (node) choose(entries[Number(node.dataset.index)]);
  };
  clear.onclick = reset;
  phoneInput.oninput = () => { phoneInput.value = digitsOf(phoneInput.value).slice(0, 11); onChange(); };
  nameInput.oninput = onChange;

  // ---- الحالة الابتدائية ----
  const initial = editing ? editing.customerId : preselectId;
  if (initial && customerById(initial)) { selected = { id: initial }; input.value = labelOf(customerById(initial)); }
  else if (manualAllowed && (exceptional || !customers.length)) { selected = NEW; input.value = manualText; }
  if (paymentsLocked) { input.disabled = true; input.title = 'لا يمكن تغيير العميل بعد تسجيل دفعات'; }
  sync();

  const current = () => {
    if (selected === NEW) return { name: nameInput.value.trim(), phone: phoneInput.value };
    return (selected && customerById(selected.id)) || { name: '', phone: '' };
  };

  const duplicateOf = (name, phone) => {
    const byPhone = phone && customers.find((c) => c.phone === phone);
    const byName = customers.find((c) => normText(c.name) === normText(name));
    return { match: byPhone || byName, reason: byPhone ? 'رقم الهاتف' : 'الاسم' };
  };

  /** يحدد العميل عند الحفظ: { customerId } لعميل موجود أو { newCustomer } لعميل جديد (مع سؤال عن عميل مطابق إن وُجد). */
  async function resolve() {
    if (!selected) throw new Error('اختر العميل أو أضف عميلاً جديداً');
    if (selected !== NEW) return { customerId: selected.id, newCustomer: null };
    const name = nameInput.value.trim();
    if (name.length < 2) throw new Error('اكتب اسم العميل');
    const phone = phoneRequired || phoneInput.value ? normalizePhone(phoneInput.value) : '';
    const { match, reason } = duplicateOf(name, phone);
    if (match) {
      const useExisting = await confirmDialog({
        title: 'عميل مطابق موجود',
        message: `يوجد عميل محفوظ بنفس ${reason}:\n«${labelOf(match)}»\nهل تريد استخدامه بدل إنشاء عميل جديد؟`,
        confirmText: 'استخدام العميل الموجود', cancelText: 'إنشاء عميل جديد',
      });
      if (useExisting) return { customerId: match.id, newCustomer: null };
    }
    return { customerId: null, newCustomer: { name, phone } };
  }

  return { fields: [el('label', { className: 'f combo-f' }, 'العميل ', combo)], manualBox, current, resolve };
}

return {createCustomerPicker};
})();
__m["features/invoices/categoryIcons"] = (() => {
// أيقونات الأقسام (خطوط بسيطة بنفس أسلوب أيقونات القائمة). الأقسام المضافة لاحقاً تأخذ أيقونة عامة.
const CAT_ICONS = {
  bedroom: 'M3 19v-8a2 2 0 012-2h14a2 2 0 012 2v8M3 15h18M7 9V7a1 1 0 011-1h3a1 1 0 011 1v2M13 9V7a1 1 0 011-1h3a1 1 0 011 1v2',
  kids: 'M5 3v18M19 3v18M5 8h14M5 15h14M8 6h3M8 13h3',
  kitchen: 'M4 4h16v16H4zM12 4v16M4 10h16M9 7v.5M15 7v.5M9 14v2M15 14v2',
  corner: 'M3 9h12v4h6v7H3zM3 13h12',
  tvunit: 'M3 5h18v11H3zM8 20h8M12 16v4',
  jazama: 'M5 3h14v18H5zM5 9h14M5 15h14M10 6h4M10 12h4M10 18h4',
  entree: 'M5 11V8a2 2 0 012-2h10a2 2 0 012 2v3M3 13a2 2 0 014 0v2h10v-2a2 2 0 014 0v5H3zM6 20v1M18 20v1',
  dining: 'M3 5h18M5 5l1 14M19 5l-1 14M8 12h8',
  dinsoir: 'M5 3h14v18H5zM12 3v18M9 12v1.5M15 12v1.5',
  niche: 'M6 3h12l1 5v13H5V8zM5 8h14M12 8v13M9 14v2M15 14v2',
  exceptional: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z',
};
const CAT_FALLBACK = 'M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10';

return {CAT_ICONS, CAT_FALLBACK};
})();
__m["features/invoices/itemFields/fieldScope"] = (() => {
const {el} = __m["core/dom"];

/** نطاق حقول القسم: حاوية + تسجيل الأجزاء الإلزامية + إبراز أول جزء ناقص عند الخطأ.
 *  كل نوع قسم يبني حقوله داخل هذا النطاق دون أن يعرف شيئاً عن باقي الشاشة. */
function createFieldScope(onchange) {
  const root = el('div', { className: 'fields2' });
  const required = [];

  /** يسجّل مجموعة إلزامية؛ missing() ترجع true إن كانت ناقصة. */
  const req = (group, missing) => {
    required.push({ group, missing });
    return group;
  };
  const clear = () => root.querySelectorAll('.bad').forEach((x) => x.classList.remove('bad'));
  const mark = () => {
    const first = required.find((r) => !r.group.hidden && !r.group.closest('[hidden]') && r.missing());
    const target = first ? first.group : root.querySelector('.size-row, .big-in') || root;
    target.classList.add('bad');
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  const touched = () => { clear(); onchange(); };
  root.addEventListener('click', touched);
  root.addEventListener('input', touched);
  return { root, req, mark, onchange };
}

return {createFieldScope};
})();
__m["features/invoices/itemFields/numberFields"] = (() => {
const {el} = __m["core/dom"];
const {chips, stepper, suffix, grp} = __m["ui/controls"];
const {sizeUnitOf} = __m["domain/catalog/kinds/sizeKind"];

const MAX_CHIP_RANGE = 11;

/** قسم «عدد»: أزرار لو المدى صغير (إلا إن اختير الإدخال بالكتابة)، وإلا عدّاد قابل للكتابة. قسم «مقاس»: حقل حر بوحدة سم. */
function buildNumberFields(def, scope) {
  if (def.kind === 'size') {
    // مقاس حر: أي رقم أكبر من صفر (يقبل الكسور) بلا حد أدنى أو أقصى
    const unit = sizeUnitOf(def);
    const meters = def.sizeUnit === 'm';
    const free = el('input', {
      type: 'number', className: 'big-in', min: 0, step: 'any', inputMode: 'decimal', placeholder: meters ? 'مثال: 1.50' : 'المقاس',
    });
    const group = grp(def.label || `المقاس (${unit.word})`, suffix(free, unit.word));
    scope.root.append(scope.req(group, () => free.value === ''));
    return () => ({ value: free.value });
  }
  const range = `من ${def.min} إلى ${def.max}`;
  if (def.kind === 'count' && def.input !== 'typed' && def.max - def.min <= MAX_CHIP_RANGE) {
    const options = Array.from({ length: def.max - def.min + 1 }, (_, i) => String(def.min + i));
    const picker = chips(options);
    const title = `${def.label || 'العدد'}${def.unit ? ` (${def.unit})` : ''}`;
    scope.root.append(scope.req(grp(title, picker.root), () => !picker.get()));
    return () => ({ value: picker.get() });
  }
  const input = el('input', { type: 'number', className: 'big-in', min: def.min, max: def.max, step: 1, inputMode: 'numeric', placeholder: String(def.min) });
  const control = def.kind === 'count' ? stepper(input, def.min, def.max) : suffix(input, 'سم');
  scope.root.append(scope.req(grp(def.label || 'القيمة', control, range), () => input.value === ''));
  return () => ({ value: input.value });
}

return {buildNumberFields};
})();
__m["features/invoices/itemFields/entreeFields"] = (() => {
const {el} = __m["core/dom"];
const {chips, grp} = __m["ui/controls"];

/** الانتريه: اختيار 1 أو 2 كنبة و1 أو 2 كرسي، والترابيزة ثابتة. الافتراضي 2 + 2. */
function buildEntreeFields(def, scope) {
  const sofas = chips([['1', 'كنبة واحدة'], ['2', 'كنبتان']], { value: '2' });
  const chairs = chips([['1', 'كرسي واحد'], ['2', 'كرسيان']], { value: '2' });
  scope.root.append(
    scope.req(grp('عدد الكنب', sofas.root), () => !sofas.get()),
    scope.req(grp('عدد الكراسي', chairs.root), () => !chairs.get()),
    grp('الترابيزة', el('div', { className: 'note', textContent: 'ترابيزة (ثابتة)' })),
  );
  return () => ({ sofas: sofas.get(), chairs: chairs.get() });
}

return {buildEntreeFields};
})();
__m["features/invoices/itemFields/fixedFields"] = (() => {
const {el} = __m["core/dom"];
const {grp} = __m["ui/controls"];

/** نص ثابت: يُعرض فقط ولا يحتاج إدخالاً. */
function buildFixedFields(def, scope) {
  scope.root.append(grp('المشتملات (ثابتة)', el('div', { className: 'note', textContent: def.text || '' })));
  return () => ({});
}

return {buildFixedFields};
})();
__m["features/invoices/itemFields/freeFields"] = (() => {
const {el} = __m["core/dom"];
const {grp} = __m["ui/controls"];

/** بند حر: اسم مطلوب + وصف ومقاس اختياريان. */
function buildFreeFields(def, scope) {
  const name = el('input', { placeholder: 'مثال: مكتب مدير' });
  const description = el('input', { placeholder: 'اختياري' });
  const size = el('input', { placeholder: 'اختياري — مثال: 200 × 80 سم' });
  scope.root.append(
    scope.req(grp('اسم البند (مطلوب)', name), () => !name.value.trim()),
    grp('الوصف', description),
    grp('المقاس / الوحدة', size),
  );
  return () => ({ name: name.value, description: description.value, size: size.value });
}

return {buildFreeFields};
})();
__m["features/invoices/itemFields/roomsFields"] = (() => {
const {el} = __m["core/dom"];
const {icon} = __m["ui/ui"];
const {btn, chips, grp, multiChips, sizeRow} = __m["ui/controls"];
const {getConfig} = __m["domain/catalog/catalog"];
const {BED, ROOM_INCLUDES, KID_INCLUDES, WARDROBE_TYPES, HANGER_TYPES} = __m["domain/catalog/roomParts"];

const CHECK_ICON = 'M5 12.5l4.5 4.5L19 7.5';

const includeList = (def) => {
  if (def.kind === 'rooms') return ROOM_INCLUDES;
  if (def.kind === 'kids') return KID_INCLUDES;
  return (def.includes || []).map((name) => [name, name]);
};

/** مقاس اختياري يظهر مباشرة تحت كل مشتمل محدد (يُترك فارغاً إن لم يلزم). */
function optionalSize(onchange) {
  const { row, widthInput, lengthInput } = sizeRow();
  widthInput.addEventListener('input', onchange);
  lengthInput.addEventListener('input', onchange);
  return { group: grp('المقاس (اختياري)', row), read: () => ({ width: widthInput.value, length: lengthInput.value }) };
}

/** أسرّة الأطفال: عدد (1 أو 2) ونوع لكل سرير (يمكن اختيار أكثر من نوع للسرير الواحد). */
const MULTI = ' (يمكن اختيار أكثر من نوع)';
function kidsBedFields(body, scope) {
  const first = multiChips(BED);
  const firstGroup = scope.req(grp('نوع السرير 1' + MULTI, first.root), () => !first.get().length);
  const second = multiChips(BED);
  const secondGroup = scope.req(grp('نوع السرير 2' + MULTI, second.root), () => count.get() === '2' && !second.get().length);
  const count = chips(['1', '2'], {
    value: '2',
    onchange: (v) => {
      secondGroup.hidden = v !== '2';
      if (secondGroup.hidden) second.set([]);
      firstGroup.firstChild.textContent = (v === '2' ? 'نوع السرير 1' : 'نوع السرير') + MULTI;
    },
  });
  body.append(grp('عدد الأسرّة', count.root), firstGroup, secondGroup);
  return () => ({ types: [first.get(), second.get()], count: count.get() });
}

/** سرير غرفة النوم: يمكن اختيار أكثر من نوع (ميكانيزم، سحارة، ملل). */
function bedFields(body, scope) {
  const types = multiChips(BED);
  body.append(scope.req(grp('نوع السرير' + MULTI, types.root), () => !types.get().length));
  return () => ({ types: types.get() });
}

function commodeFields(body, scope) {
  const count = chips(['1', '2']);
  body.append(scope.req(grp('عدد الكومودينو', count.root), () => !count.get()));
  return () => ({ count: count.get() });
}

/** الشماعة: خياران اختياريان يمكن تحديدهما أو إلغاؤهما، وتحديد الاثنين معاً جائز. */
function hangerFields(body) {
  const types = multiChips(HANGER_TYPES);
  body.append(grp('الشماعة (اختياري — يمكن تحديد الاثنين)', types.root));
  return () => ({ types: types.get() });
}

/** نوع/عدد خاص بمشتمل معيّن (يعيد دالة قراءة أو null). */
function specificFields(key, { isKids, isCustom }, body, scope, wardrobe) {
  if (isCustom) return null;
  if (key === 'wardrobe') { body.append(scope.req(grp('نوع الدولاب', wardrobe.root), () => !wardrobe.get())); return null; }
  if (key === 'bed') return isKids ? kidsBedFields(body, scope) : bedFields(body, scope);
  if (key === 'commode' && !isKids) return commodeFields(body, scope);
  if (key === 'hanger') return hangerFields(body);
  return null;
}

/** مشتمل واحد قابل للتحديد بنقرة، تظهر تفاصيله تحته فقط عند تحديده. */
function buildPick(key, name, mode, scope, wardrobe) {
  const body = el('div', { className: 'pick-body', hidden: true });
  const pick = el('div', { className: 'pick' });
  const state = { selected: false, read: () => ({}), setOn: () => {} };
  const head = btn('pick-head', [el('span', { className: 'tick' }, icon(CHECK_ICON)), el('span', { className: 'pn', textContent: name })],
    () => state.setOn(!state.selected), { role: 'checkbox', 'aria-checked': 'false' });
  state.setOn = (on) => {
    state.selected = on;
    pick.classList.toggle('on', on);
    body.hidden = !on;
    head.setAttribute('aria-checked', String(on));
    scope.onchange();
  };
  const readSpecific = specificFields(key, mode, body, scope, wardrobe);
  const size = optionalSize(scope.onchange);
  body.append(el('div', { className: 'pick-row' }, ...body.childNodes, size.group));
  state.read = () => ({ ...(readSpecific ? readSpecific() : {}), ...size.read() });
  pick.append(head, body);
  return { pick, state };
}

/** نوم / أطفال / مشتملات مخصصة: استايل (إن لزم) + اختيار المشتملات. */
function buildRoomFields(def, scope) {
  const config = getConfig();
  const isKids = def.kind === 'kids';
  const isCustom = def.kind === 'includes';
  const asksStyle = !isKids && (!isCustom || def.usesStyle);
  const style = asksStyle ? chips(config.styles) : null;
  const wardrobe = chips(WARDROBE_TYPES);

  if (isKids) scope.root.append(grp('الاستايل', el('div', { className: 'note', textContent: 'مودرن' })));
  else if (style) scope.root.append(scope.req(grp('الاستايل', style.root), () => !style.get()));

  const picks = el('div', { className: 'picks' });
  const states = {};
  for (const [key, name] of includeList(def)) {
    const { pick, state } = buildPick(key, name, { isKids, isCustom }, scope, wardrobe);
    states[key] = state;
    picks.append(pick);
  }
  const all = btn('mini-link', 'تحديد الكل', () => Object.values(states).forEach((s) => s.setOn(true)));
  const none = btn('mini-link', 'إلغاء الكل', () => Object.values(states).forEach((s) => s.setOn(false)));
  const title = el('div', { className: 'grp-t' }, el('span', { textContent: 'المشتملات' }), el('span', { className: 'grp-tools' }, all, none));
  scope.root.append(scope.req(el('div', { className: 'grp' }, title, picks), () => !Object.values(states).some((s) => s.selected)));

  return () => ({
    style: isKids ? 'مودرن' : style ? style.get() : '',
    wardrobeType: wardrobe.get(),
    includes: Object.fromEntries(Object.entries(states).filter(([, s]) => s.selected).map(([key, s]) => [key, s.read()])),
  });
}

return {buildRoomFields};
})();
__m["features/invoices/itemFields/index"] = (() => {
// سجل بُناة حقول الأقسام (واجهة). لإضافة نوع جديد: ملف builder جديد + سطر هنا + قاعدة تحقق في domain/catalog/kinds.
// عقد الباني:  (def, scope) → read()   حيث scope من createFieldScope، وread ترجع ما أدخله المستخدم.
const {getConfig} = __m["domain/catalog/catalog"];
const {createFieldScope} = __m["features/invoices/itemFields/fieldScope"];
const {buildNumberFields} = __m["features/invoices/itemFields/numberFields"];
const {buildEntreeFields} = __m["features/invoices/itemFields/entreeFields"];
const {buildFixedFields} = __m["features/invoices/itemFields/fixedFields"];
const {buildFreeFields} = __m["features/invoices/itemFields/freeFields"];
const {buildRoomFields} = __m["features/invoices/itemFields/roomsFields"];

const BUILDERS = {
  count: buildNumberFields,
  size: buildNumberFields,
  entree: buildEntreeFields,
  fixed: buildFixedFields,
  free: buildFreeFields,
  rooms: buildRoomFields,
  kids: buildRoomFields,
  includes: buildRoomFields,
};

/** حقول القسم المختار: أزرار واضحة بدل القوائم. يعيد { root, read, mark }. */
function fieldsFor(categoryName, onchange = () => {}) {
  const def = getConfig().categories.find((c) => c.name === categoryName) || {};
  const scope = createFieldScope(onchange);
  const build = BUILDERS[def.kind];
  const read = build ? build(def, scope) : () => ({});
  return { root: scope.root, read, mark: scope.mark };
}

return {fieldsFor};
})();
__m["features/invoices/editor/itemBuilder"] = (() => {
// بطاقة «إضافة بند جديد»: نوع العفش ← تفاصيله ← الكمية والسعر، مع شريط حالة يوضح الناقص.
const {el} = __m["core/dom"];
const {parsePiastres} = __m["core/formatters"];
const {getConfig, normalize, ownsSizes} = __m["domain/catalog/catalog"];
const {normalizeSize} = __m["domain/catalog/validation"];
const {btn, grp, lab, stepper, suffix} = __m["ui/controls"];
const {icon} = __m["ui/ui"];
const {CAT_FALLBACK, CAT_ICONS} = __m["features/invoices/categoryIcons"];
const {fieldsFor} = __m["features/invoices/itemFields/index"];

// مقاس حر بلا حد أقصى
const sizeInput = (placeholder) => el('input', { type: 'number', min: 0, step: 'any', inputMode: 'decimal', placeholder });
const step = (number, title, ...children) => {
  const titleNode = typeof title === 'string' ? el('span', { textContent: title }) : title;
  return el('section', { className: 'step' },
    el('div', { className: 'step-h' }, el('b', { textContent: number }), titleNode),
    ...children);
};

const defaultCategory = (exceptional) => {
  const { categories } = getConfig();
  return exceptional ? categories.find((c) => c.kind === 'free' && c.locked).name : categories[0]?.name || '';
};

/** onAdd(item): يُستدعى عند اكتمال البند وإضافته. يعيد { card }. */
function createItemBuilder({ exceptional, onAdd }) {
  let category = defaultCategory(exceptional);
  let fields = null;

  const qty = el('input', { type: 'number', min: 1, max: 999, step: 1, value: 1, inputMode: 'numeric' });
  const price = el('input', { placeholder: 'اتركه فارغاً إن لم تُسعّر البند', inputMode: 'decimal' });
  const notes = el('textarea', {
    rows: 2, className: 'wide item-note', placeholder: 'اكتب أي ملاحظة على هذا البند (اللون، تفصيلة، طلب خاص…) وتظهر في الفاتورة',
  });
  const width = sizeInput('العرض');
  const length = sizeInput('الطول');
  const sizeRow = el('div', { className: 'size-row' }, el('label', { className: 'sz' }, 'العرض', suffix(width, 'سم')),
    el('span', { className: 'x', textContent: '×' }), el('label', { className: 'sz' }, 'الطول', suffix(length, 'سم')));
  const sizeGroup = grp('المقاس العام للبند (اختياري)', sizeRow);
  const box = el('div');
  const tiles = el('div', { className: 'cat-grid', role: 'radiogroup', ariaLabel: 'نوع العفش' });
  const detailsTitle = el('span');
  const status = el('div', { className: 'stat', role: 'status' });
  const addError = el('div', { className: 'err', role: 'alert' });

  const parseQty = (message) => {
    const q = Number(qty.value);
    if (!Number.isInteger(q) || q < 1) throw new Error(message);
    return q;
  };

  /** سعر البند اختياري: الفارغ = بلا سعر (يمكن كتابة إجمالي الفاتورة كاملاً بدلاً منه). */
  const parsePrice = () => {
    if (!price.value.trim()) return 0;
    let piastres;
    try { piastres = parsePiastres(price.value); } catch { throw new Error('سعر البند غير صالح'); }
    if (piastres < 0) throw new Error('سعر البند لا يكون سالباً');
    return piastres;
  };

  /** شريط الحالة: ما الناقص قبل «إضافة»، وملخص ما سيُضاف عند الاكتمال. */
  const updateStatus = () => {
    let message = null;
    let description = '';
    try {
      const normalized = normalize(category, fields.read());
      normalizeSize(width.value, length.value);
      parseQty('الكمية يجب أن تكون 1 أو أكثر');
      parsePrice();
      description = (normalized.description || '').split('\n').join(' • ');
    } catch (error) { message = error.message; }
    status.className = 'stat ' + (message ? 'warn' : 'ok');
    const headline = el('b', { textContent: message ? `ناقص: ${message}` : 'جاهز للإضافة ✓' });
    status.replaceChildren(headline, message || !description ? '' : el('span', { textContent: description }));
  };

  const showCategory = () => {
    fields = fieldsFor(category, updateStatus);
    box.replaceChildren(fields.root);
    detailsTitle.textContent = `حدّد تفاصيل «${category}»`;
    tiles.querySelectorAll('.cat-tile').forEach((tile) => {
      const on = tile.dataset.v === category;
      tile.classList.toggle('on', on);
      tile.setAttribute('aria-checked', String(on));
    });
    sizeRow.hidden = ownsSizes(category);
    sizeGroup.hidden = sizeRow.hidden;
    if (sizeRow.hidden) { width.value = ''; length.value = ''; }
    updateStatus();
  };

  getConfig().categories.forEach((c) => {
    const select = () => { if (category !== c.name) { category = c.name; showCategory(); } };
    const tile = btn('cat-tile', [icon(CAT_ICONS[c.id] || CAT_FALLBACK), el('span', { textContent: c.name })], select, { role: 'radio' });
    tile.dataset.v = c.name;
    tiles.append(tile);
  });
  qty.oninput = width.oninput = length.oninput = price.oninput = updateStatus;
  showCategory();

  const buildItem = () => {
    const normalized = normalize(category, fields.read());
    const q = parseQty('الكمية يجب أن تكون عدداً صحيحاً موجباً');
    const size = normalizeSize(width.value, length.value);
    return {
      category, specs: normalized.specs, description: normalized.description, lines: normalized.lines || null,
      sizeText: [normalized.sizeText, size?.text].filter(Boolean).join('\n'),
      widthCm: size ? size.widthCm : null, lengthCm: size ? size.lengthCm : null,
      qty: q, unitPricePiastres: parsePrice(), notes: notes.value.trim(),
    };
  };
  const resetInputs = () => { price.value = ''; notes.value = ''; width.value = ''; length.value = ''; qty.value = 1; };

  const addButton = el('button', { className: 'btn add-btn', type: 'button', textContent: '＋ إضافة هذا البند إلى الفاتورة', onclick: () => {
    addError.textContent = '';
    try {
      const item = buildItem();
      resetInputs();
      showCategory();
      onAdd(item);
    } catch (error) {
      addError.textContent = error.message;
      fields.mark();
      addError.scrollIntoView({ block: 'nearest' });
    }
  } });

  const card = el('div', { className: 'card no-print builder' }, el('h3', { textContent: 'إضافة بند جديد' }),
    step(1, 'اختر نوع العفش', tiles), step(2, detailsTitle, box, grp('ملاحظة على هذا البند (اختياري)', notes)),
    step(3, 'الكمية والسعر', el('div', { className: 'row' },
      lab('الكمية', stepper(qty, 1, 999)), lab('سعر البند بالجنيه للوحدة (اختياري)', suffix(price, 'ج.م'))), sizeGroup),
    status, addError, el('div', { className: 'add-row' }, addButton));
  return { card };
}


return {createItemBuilder};
})();
__m["features/invoices/editor/itemsTable"] = (() => {
const {el} = __m["core/dom"];
const {formatEGP} = __m["core/formatters"];

const HEADERS = ['الصنف', 'المواصفات', 'المقاس', 'الكمية', 'السعر', ''];

const priceText = (item) => (item.unitPricePiastres > 0 ? formatEGP(item.qty * item.unitPricePiastres) : '—');

function itemRow(item, index, onRemove) {
  const remove = el('button', { className: 'btn danger', type: 'button', textContent: 'حذف', onclick: () => onRemove(index) });
  return el('tr', {},
    el('td', { textContent: item.category }),
    el('td', { className: 'pre', textContent: item.notes ? `${item.description}\nملاحظة: ${item.notes}` : item.description }),
    el('td', { className: 'pre', textContent: item.sizeText || '—' }),
    el('td', { textContent: item.qty }),
    el('td', { textContent: priceText(item) }),
    el('td', {}, remove));
}

/** جدول البنود المضافة (أو رسالة «لم تُضف بنود بعد»). */
function itemsTable(items, onRemove) {
  if (!items.length) return el('div', { className: 'empty', textContent: 'لم تُضف بنود بعد.' });
  return el('table', {},
    el('thead', {}, el('tr', {}, ...HEADERS.map((h) => el('th', { textContent: h })))),
    el('tbody', {}, ...items.map((item, index) => itemRow(item, index, onRemove))));
}

return {itemsTable};
})();
__m["features/invoices/editor/loadInvoiceForEdit"] = (() => {
const {get, getByIndex} = __m["infrastructure/db/store"];

/** سطر محفوظ ← بند بصيغة الشاشة (الحقول الاختيارية القديمة تأخذ قيماً افتراضية). */
const toEditorItem = (row) => ({
  category: row.category, specs: row.specs, description: row.description, lines: row.lines || null,
  sizeText: row.sizeText || '', widthCm: row.widthCm ?? null, lengthCm: row.lengthCm ?? null,
  qty: row.qty, unitPricePiastres: row.unitPricePiastres, notes: row.notes || '',
});

/** بيانات فاتورة قائمة لتعديلها: الرأس، والدفعات مرتبة بالتاريخ، والبنود مرتبة برقم السطر. */
async function loadInvoiceForEdit(id) {
  const invoice = await get('invoices', id);
  if (!invoice) throw new Error('الفاتورة غير موجودة');
  const [rows, payments] = await Promise.all([getByIndex('invoiceItems', 'invoiceId', id), getByIndex('payments', 'invoiceId', id)]);
  return {
    invoice,
    payments: payments.sort((a, b) => a.paidAt.localeCompare(b.paidAt)),
    items: rows.sort((a, b) => a.lineNo - b.lineNo).map(toEditorItem),
  };
}

return {loadInvoiceForEdit};
})();
__m["features/invoices/editor/money"] = (() => {
// قراءة مبالغ الجنيه من حقول الإدخال وتحويلها إلى قروش، برسائل خطأ مفهومة.
const {parsePiastres, moneyInputText} = __m["core/formatters"];

/** مبلغ إلزامي: يرمي خطأً إن كان الحقل فارغاً أو غير صالح. */
function requiredMoney(input, label) {
  const text = input.value.trim();
  if (!text) throw new Error(`${label} مطلوب`);
  try { return parsePiastres(text); } catch { throw new Error(`${label}: مبلغ غير صالح`); }
}

/** مبلغ اختياري: الفارغ = 0، وغير الصالح يرمي خطأً. */
function optionalMoney(input, label) {
  return input.value.trim() ? requiredMoney(input, label) : 0;
}

/** للمعاينة الحية فقط: القيمة غير الصالحة تُعامل كصفر بدل رمي خطأ أثناء الكتابة. */
function previewMoney(input) {
  try { return input.value.trim() ? parsePiastres(input.value) : 0; } catch { return 0; }
}

const piastresToInput = moneyInputText;

return {requiredMoney, optionalMoney, previewMoney, piastresToInput};
})();
__m["features/invoices/editor/readInvoiceForm"] = (() => {
// يقرأ نموذج الفاتورة ويتحقق منه بالترتيب نفسه الذي يراه المستخدم، ويعيد ما يلزم للحفظ.
const {requiredMoney, optionalMoney} = __m["features/invoices/editor/money"];

/**
 * form: { items, editing, date, total, deposit, depositMethod, picker }
 * يعيد (بوعد) { head, newCustomer, deposit } أو يرمي خطأً مفهوماً (غير متزامنة لأن اختيار العميل قد يسأل عن مطابق).
 */
async function readInvoiceForm({ items, editing, date, total, deposit, depositMethod, picker }) {
  if (!items.length) throw new Error('أضف بنداً واحداً على الأقل');
  if (!date.value) throw new Error('تاريخ الفاتورة مطلوب');
  const net = requiredMoney(total, 'الإجمالي');
  if (net <= 0) throw new Error('الإجمالي يجب أن يكون أكبر من صفر');
  const depositInfo = editing ? null : readDeposit(deposit, depositMethod, net);
  const { customerId, newCustomer } = await picker.resolve();
  return { head: { customerId, invoiceDate: date.value, netContractPiastres: net }, newCustomer, deposit: depositInfo };
}

function readDeposit(input, methodSelect, net) {
  const amount = optionalMoney(input, 'العربون');
  if (amount > net) throw new Error('العربون لا يزيد عن الإجمالي');
  return amount > 0 ? { amountPiastres: amount, method: methodSelect.value } : null;
}

return {readInvoiceForm};
})();
__m["features/invoices/invoiceEditor"] = (() => {
// شاشة إنشاء/تعديل الفاتورة (بنود + عميل + عربون). تجمع وحدات editor/ وتربط بينها.
//   customerPicker: العميل | itemBuilder: إضافة بند | itemsTable: البنود | readInvoiceForm: التحقق عند الحفظ
const {el} = __m["core/dom"];
const {getAll} = __m["infrastructure/db/store"];
const {loadCatalog} = __m["infrastructure/catalogStore"];
const {saveInvoice, updateInvoice} = __m["infrastructure/repositories/invoiceRepository"];
const {lab} = __m["ui/controls"];
const {toast} = __m["ui/ui"];
const {clause, today} = __m["features/invoices/invoiceDefaults"];
const {getLayout, sheet} = __m["features/invoices/sheet"];
const {createCustomerPicker} = __m["features/invoices/editor/customerPicker"];
const {createItemBuilder} = __m["features/invoices/editor/itemBuilder"];
const {itemsTable} = __m["features/invoices/editor/itemsTable"];
const {loadInvoiceForEdit} = __m["features/invoices/editor/loadInvoiceForEdit"];
const {readInvoiceForm} = __m["features/invoices/editor/readInvoiceForm"];
const {piastresToInput, previewMoney} = __m["features/invoices/editor/money"];

const PAYMENT_METHODS = ['نقدي', 'تحويل', 'أخرى'];

/** إنشاء فاتورة، أو تعديل فاتورة قائمة إن مُرّر id في المسار. exceptional = الفواتير الاستثنائية. */
const renderNew = (exceptional) => async (view, params) => {
  await loadCatalog();
  const editId = params?.get('id') || null;
  const [customers, priceClause, layout] = await Promise.all([getAll('customers'), clause(), getLayout()]);
  const editing = editId ? await loadInvoiceForEdit(editId) : null;
  const items = editing ? editing.items : [];

  const date = el('input', { type: 'date', value: editing ? editing.invoice.invoiceDate : today() });
  const storedTotal = editing ? editing.invoice.netContractPiastres : 0;
  // الإجمالي قابل للكتابة: يُحسب من أسعار البنود تلقائياً ما لم يكتبه المستخدم بنفسه.
  const sumOf = (list) => list.reduce((sum, item) => sum + item.qty * item.unitPricePiastres, 0);
  let manualTotal = !!editing && storedTotal > 0 && storedTotal !== sumOf(items);
  const total = el('input', {
    placeholder: 'الإجمالي بالجنيه', value: editing ? piastresToInput(storedTotal) : '', inputMode: 'decimal',
  });
  const deposit = el('input', { placeholder: 'العربون بالجنيه', inputMode: 'decimal' });
  const depositMethod = el('select', {}, ...PAYMENT_METHODS.map((m) => el('option', { value: m, textContent: m })));
  const list = el('div');
  const preview = el('div', { className: 'preview' });
  const errorBox = el('div', { className: 'err no-print' });

  const picker = createCustomerPicker({
    customers, exceptional, editing: editing?.invoice, paymentsLocked: !!editing?.payments.length,
    preselectId: params?.get('customer'), onChange: () => redraw(),
  });

  /** المدفوعات المعروضة في المعاينة: دفعات الفاتورة عند التعديل، وإلا العربون المكتوب (إن وُجد). */
  const previewPayments = () => {
    if (editing) return editing.payments;
    const amount = previewMoney(deposit);
    if (amount <= 0) return [];
    return [{ status: 'active', amountPiastres: amount, paidAt: date.value, method: depositMethod.value, receiptNo: null, notes: 'عربون' }];
  };

  function redraw() {
    const itemsSum = sumOf(items);
    if (!manualTotal) {
      // بلا أسعار للبنود: يبقى الإجمالي المحفوظ (فاتورة قديمة) أو الفارغ حتى يكتبه المستخدم
      const keep = editing && itemsSum === 0 ? piastresToInput(storedTotal) : '';
      total.value = itemsSum > 0 ? piastresToInput(itemsSum) : keep;
    }
    list.replaceChildren(itemsTable(items, (index) => { items.splice(index, 1); redraw(); }));
    const invoice = { invoiceDate: date.value, netContractPiastres: previewMoney(total) };
    const data = { customer: picker.current(), invoice, items, payments: previewPayments() };
    preview.replaceChildren(items.length ? sheet(data, priceClause, { ...layout, mode: 'full' }) : '');
  }

  const builder = createItemBuilder({
    exceptional,
    onAdd: (item) => { items.push(item); redraw(); toast(`تمت إضافة البند (${items.length}) إلى الفاتورة ✓`); },
  });

  const buttons = [];
  /** الحفظ ثم (اختيارياً) الطباعة: تُطبع الفاتورة المحفوظة فعلاً من صفحتها. */
  async function save(thenPrint) {
    errorBox.textContent = '';
    buttons.forEach((b) => { b.disabled = true; });
    try {
      const { head, newCustomer, deposit: depositInfo } = await readInvoiceForm({
        items, editing, date, total, deposit, depositMethod, picker,
      });
      const record = editId
        ? await updateInvoice(editId, head, items, newCustomer)
        : await saveInvoice(head, items, newCustomer, depositInfo);
      if (newCustomer && !editId) toast(`تمت إضافة العميل «${newCustomer.name}» إلى شاشة العملاء`);
      location.hash = `#/invoice?id=${record.id}${thenPrint ? '&print=1' : ''}`;
    } catch (error) {
      errorBox.textContent = error.message;
      buttons.forEach((b) => { b.disabled = false; });
    }
  }
  const saveButton = (text, thenPrint) =>
    el('button', { className: 'btn', type: 'button', textContent: text, onclick: () => save(thenPrint) });
  buttons.push(
    saveButton(editId ? 'حفظ التعديلات' : 'حفظ الفاتورة', false),
    saveButton(editId ? 'حفظ التعديلات وطباعة' : 'حفظ وطباعة', true));

  total.oninput = () => { manualTotal = total.value.trim() !== ''; redraw(); };
  date.onchange = redraw;
  deposit.oninput = redraw;
  depositMethod.onchange = redraw;

  const payFields = editId ? [] : [lab('العربون المدفوع (جنيه)', deposit), lab('طريقة الدفع', depositMethod)];
  view.append(
    el('div', { className: 'card no-print' }, el('h3', { textContent: 'بيانات الفاتورة' }),
      el('div', { className: 'row cust-row' }, ...picker.fields, lab('التاريخ', date)), picker.manualBox),
    builder.card,
    el('div', { className: 'card no-print' }, list,
      el('div', { className: 'row' }, lab('الإجمالي (جنيه)', total), ...payFields)),
    el('h3', { className: 'no-print', textContent: 'معاينة الفاتورة' }), errorBox,
    el('div', { className: 'actions no-print' }, ...buttons), preview);
  redraw();
};

return {renderNew};
})();
__m["features/invoices/invoiceList"] = (() => {
// شاشة جميع الفواتير.
const {el} = __m["core/dom"];
const {formatEGP} = __m["core/formatters"];
const {normText} = __m["core/validators"];
const {invoiceTotals} = __m["domain/accounting"];
const {navigate} = __m["shell/router"];
const {isSettled, loadAll} = __m["features/quickAccess/quick"];
const {openDeleteInvoice} = __m["features/invoices/invoiceDelete"];

/** جميع الفواتير: صف واحد لكل عميل منعاً للتشتت. العميل صاحب فاتورة واحدة يظهر بفاتورته، ومن له أكثر من فاتورة يُفتح له حسابه (ملف العميل). */
async function renderList(v) {
  const d = await loadAll(), { c: custs, i: invs, it: items, p: pays } = d;
  if (!invs.length) { v.append(el('div', { className: 'card empty', textContent: 'لا توجد فواتير بعد.' })); return; }
  const cm = Object.fromEntries(custs.map(c => [c.id, c])), settled = new Set(custs.filter(c => isSettled(d, c)).map(c => c.id)); // المسدَّدون بالكامل في «الأرشيف»
  const archLink = el('a', { href: '#/archive' });
  invs.sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  const q = el('input', { type: 'search', className: 'wide', placeholder: 'ابحث باسم العميل أو رقم هاتفه…' }), info = el('p', { className: 'hint' }), holder = el('div');
  const draw = () => {
    const s = normText(q.value), groups = new Map();
    for (const i of invs) { if (settled.has(i.customerId)) continue; const c = cm[i.customerId] || {}; if (s && !normText(c.name || '').includes(s) && !(c.phone || '').includes(s)) continue; if (!groups.has(i.customerId)) groups.set(i.customerId, []); groups.get(i.customerId).push(i); }
    const rows = [...groups.entries()];
    const shown = rows.reduce((n, [, l]) => n + l.length, 0);
    info.replaceChildren(`عدد العملاء: ${rows.length} — إجمالي الفواتير: ${shown}`, ...(settled.size ? [' — ', Object.assign(archLink, { textContent: `${settled.size} عميل مسدَّد بالكامل في الأرشيف` })] : []));
    holder.replaceChildren(rows.length ? el('table', {}, el('thead', {}, el('tr', {}, ...['التاريخ', 'العميل', 'الهاتف', 'صافي التعاقد', 'المدفوع', 'المتبقي', ''].map(x => el('th', { textContent: x })))),
      el('tbody', {}, ...rows.map(([cid, list]) => {
        const c = cm[cid] || {}, ts = list.map(i => invoiceTotals(items.filter(x => x.invoiceId === i.id), pays.filter(p => p.invoiceId === i.id), i)), sum = k => ts.reduce((a, t) => a + t[k], 0), many = list.length > 1, one = list[0];
        const nameCell = many ? el('td', {}, el('a', { href: `#/customer?id=${cid}`, textContent: c.name || '—' }), ' ', el('span', { className: 'chip', textContent: `${list.length} فواتير` })) : el('td', { textContent: c.name || '—' });
        const acts = many ? el('a', { className: 'btn', href: `#/customer?id=${cid}`, textContent: 'فتح الحساب' })
          : el('div', { className: 'acts' }, el('a', { className: 'btn', href: `#/invoice?id=${one.id}`, textContent: 'فتح' }), el('a', { className: 'btn', href: `#/invoice/edit?id=${one.id}`, textContent: 'تعديل' }),
              el('button', { className: 'btn danger', type: 'button', textContent: 'حذف', onclick: () => openDeleteInvoice(one, c.name, ts[0], () => { invs.splice(invs.indexOf(one), 1); if (!invs.length) navigate(); else draw(); }) }));
        return el('tr', {}, el('td', { textContent: one.invoiceDate }), nameCell, el('td', { textContent: c.phone || '—' }), el('td', { textContent: formatEGP(sum('net')) }), el('td', { textContent: formatEGP(sum('paid')) }), el('td', { textContent: formatEGP(sum('remaining')) }), el('td', {}, acts));
      })))
      : el('div', { className: 'empty', textContent: s ? 'لا توجد فواتير مطابقة للبحث.' : 'لا توجد فواتير عليها مستحقات — كل العملاء مسدَّدون بالكامل وهم في الأرشيف.' }));
  };
  q.oninput = draw; v.append(el('div', { className: 'card' }, q, info, holder)); draw(); q.focus();
}


return {renderList};
})();
__m["infrastructure/pdf"] = (() => {
const enc = new TextEncoder();
/** كاتب PDF بسيط: كل صفحة A4 تحمل صورة JPEG بملء الصفحة (595.28 × 841.89 نقطة). */
function pdfFromJpegs(pages) {
  const parts = [], offs = []; let len = 0;
  const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const begin = n => { offs[n] = len; push(`${n} 0 obj\n`); };
  push('%PDF-1.4\n'); push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
  begin(1); push('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  begin(2); push(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + 3 * i} 0 R`).join(' ')}] >>\nendobj\n`);
  pages.forEach((p, i) => {
    const pg = 3 + 3 * i, ct = pg + 1, im = pg + 2, pw = p.pw || 595.28, ph = p.ph || 841.89, content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`; // pw/ph بالنقطة لمقاسات الورق غير A4
    begin(pg); push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>\nendobj\n`);
    begin(ct); push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);
    begin(im); push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.data.length} >>\nstream\n`); push(p.data); push('\nendstream\nendobj\n');
  });
  const n = 3 * pages.length + 3, xref = len;
  push(`xref\n0 ${n}\n0000000000 65535 f \n`);
  for (let i = 1; i < n; i++) push(`${String(offs[i]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len); let o = 0; for (const b of parts) { out.set(b, o); o += b.length; } return out;
}

return {pdfFromJpegs};
})();
__m["infrastructure/repositories/backupRepository"] = (() => {
// قراءة كل المخازن للنسخ الاحتياطي، والاستبدال الكامل عند الاستعادة.
const {STORE_NAMES} = __m["infrastructure/db/schema"];
const {openDB, request, finished} = __m["infrastructure/db/connection"];
const {runExclusive, commitChanges} = __m["infrastructure/sync/changeFeed"];

async function readAllStores() {
  const db = await openDB();
  const tx = db.transaction(STORE_NAMES);
  const entries = await Promise.all(STORE_NAMES.map(async (name) => [name, await request(tx.objectStore(name).getAll())]));
  return Object.fromEntries(entries);
}

/** استبدال كامل داخل معاملة واحدة؛ أي فشل يُلغيها وتبقى البيانات القديمة. لا يمرّ بالشيت (يستعمله السحب منه). */
async function writeAllStores(stores) {
  const db = await openDB();
  const tx = db.transaction(STORE_NAMES, 'readwrite');
  const completion = finished(tx);
  try {
    for (const name of STORE_NAMES) {
      const store = tx.objectStore(name);
      store.clear();
      stores[name].forEach((record) => store.put(record));
    }
  } catch (error) {
    try { tx.abort(); } catch { /* المعاملة انتهت بالفعل */ }
    await completion.catch(() => {});
    throw error;
  }
  await completion;
}

/** استعادة نسخة احتياطية: تستبدل المحلي ثم تُرفع كلها إلى الشيت (فتصل لكل الأجهزة). إن فشل الرفع تعود بيانات الشيت كما كانت. */
const replaceAllStores = (stores) => runExclusive(async () => {
  await writeAllStores(stores);
  await commitChanges([{ store: '*', op: 'snapshot' }]);
});

return {readAllStores, writeAllStores, replaceAllStores};
})();
__m["core/zip"] = (() => {
// كاتب ZIP بسيط بلا ضغط (Store) ويدعم أسماء الملفات العربية UTF-8؛ يُستخدم كبديل عند تعذّر الكتابة في مجلد.
const T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function makeZip(files) {
  const enc = new TextEncoder(), chunks = [], central = [], now = new Date();
  const dt = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF, tm = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF;
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.path), data = enc.encode(f.text), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(10, tm, true); lh.setUint16(12, dt, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(12, tm, true); ch.setUint16(14, dt, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), name); off += 30 + name.length + data.length;
  }
  const csz = central.reduce((s, c) => s + c.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csz, true); end.setUint32(16, off, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

return {makeZip};
})();
__m["infrastructure/fileSave"] = (() => {
// حفظ ملف للمستخدم بأمان: نافذة «حفظ باسم» المباشرة في Chrome/Edge (لا تمر بمدير التنزيلات فلا «فشل»)،
// وعند عدم توفرها أو تعذّر الكتابة تنزيل عادي برابط لا يُلغى قبل أن يبدأ المتصفح بقراءته.
const REVOKE_AFTER_MS = 10 * 60 * 1000; // إلغاء الرابط مبكراً يُفشل التنزيل إن انتظر المستخدم نافذة الحفظ

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}

/**
 * يطلب مكان الحفظ أولاً (قبل أي انتظار، لتبقى صلاحية نقرة المستخدم سارية)، ثم يبني المحتوى ويكتبه.
 * build(): يعيد Blob. يرمي «أُلغي حفظ الملف» إن أغلق المستخدم النافذة.
 */
async function saveBlobAs({ name, type, extension, build }) {
  let handle = null;
  if (typeof window.showSaveFilePicker === 'function') {
    try {
      const types = [{ description: name, accept: { [type]: [`.${extension}`] } }];
      handle = await window.showSaveFilePicker({ suggestedName: name, types });
    } catch (error) {
      if (error?.name === 'AbortError') throw new Error('أُلغي حفظ الملف');
      handle = null; // أي سبب آخر (سياق غير آمن، لا صلاحية): ننزّل بالطريقة العادية
    }
  }
  const blob = await build();
  if (handle) {
    try {
      const writer = await handle.createWritable();
      await writer.write(blob);
      await writer.close();
      return { name: handle.name, method: 'picker' };
    } catch { /* تعذّرت الكتابة في المكان المختار: ننزّل بالطريقة العادية */ }
  }
  downloadBlob(blob, name);
  return { name, method: 'download' };
}

return {saveBlobAs};
})();
__m["domain/expenseReport"] = (() => {
// تقرير مصروفات الشهر: ملف CSV (يفتح في Excel) وصفحة HTML جاهزة للطباعة A4. دوال نقية تُستعمل للطباعة والنسخ الاحتياطي معاً.
const {formatEGP, formatDate} = __m["core/formatters"];
const {monthBounds, monthLabel, summarizeExpenses, workshopName} = __m["domain/expenses"];

const egp = (piastres) => (piastres / 100).toFixed(2);
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** CSV بترميز UTF-8 مع BOM ليقرأه Excel عربياً: الصفوف ثم إجمالي كل ورشة والإجمالي العام. */
function expenseCsv(rows) {
  const sum = summarizeExpenses(rows);
  const table = [
    ['م', 'التاريخ', 'البند', 'خاص بـ', 'ملاحظات', 'المبلغ (جنيه)'],
    ...rows.map((e, i) => [i + 1, e.date, e.category, workshopName(e.workshop), e.notes || '', egp(e.amountPiastres)]),
    [],
    ...sum.byWorkshop.map((g) => ['', '', '', `إجمالي ${g.name}`, '', egp(g.total)]),
    ['', '', '', 'إجمالي المصروفات', '', egp(sum.total)],
  ];
  return '\ufeff' + table.map((r) => r.map(csvCell).join(',')).join('\r\n');
}

const STYLE = `
@page{size:A4 portrait;margin:12mm}
*{box-sizing:border-box}
body{margin:0;font-family:"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif;color:#13263F;font-size:12px;line-height:1.5;
  -webkit-print-color-adjust:exact;print-color-adjust:exact}
.head{text-align:center;border-bottom:3px solid #D2A93E;padding-bottom:8px;margin-bottom:12px}
.head h1{margin:0;font-size:18px;color:#0B2A4A}.head h2{margin:6px 0 0;font-size:15px}.head p{margin:2px 0 0;color:#667489}
table{width:100%;border-collapse:collapse}
thead{display:table-header-group}tr{page-break-inside:avoid}
th{background:#0B2A4A;color:#fff;padding:6px 8px;text-align:right}
td{padding:5px 8px;border-bottom:1px solid #E7DFCB;vertical-align:top}
.n{width:32px;text-align:center}.amt{text-align:left;white-space:nowrap;font-weight:700}
.empty{text-align:center;color:#667489;padding:18px}
.sum{width:55%;margin-top:16px;page-break-inside:avoid}
.sum td{border-bottom:1px solid #E7DFCB}.sum .tot td{border-top:2px solid #0B2A4A;border-bottom:0;font-size:14px;font-weight:700}
.foot{margin-top:14px;color:#667489;font-size:11px}`;

/** صفحة HTML مستقلة لكل شهر: من أول الشهر إلى آخر يوم فيه، وإجمالي كل ورشة والإجمالي العام. */
function expenseReportHtml({ business, ym, rows, printedAt }) {
  const { from, to } = monthBounds(ym), sum = summarizeExpenses(rows);
  const body = rows.length
    ? rows.map((e, i) => `<tr><td class="n">${i + 1}</td><td>${formatDate(e.date)}</td><td>${esc(e.category)}</td>`
      + `<td>${esc(workshopName(e.workshop))}</td><td>${esc(e.notes)}</td>`
      + `<td class="amt">${formatEGP(e.amountPiastres)}</td></tr>`).join('')
    : '<tr><td colspan="6" class="empty">لا توجد مصروفات في هذا الشهر</td></tr>';
  const totals = sum.byWorkshop.map((g) => `<tr><td>إجمالي ${esc(g.name)}</td><td class="amt">${formatEGP(g.total)}</td></tr>`).join('');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>مصروفات ${esc(monthLabel(ym))}</title>`
    + `<style>${STYLE}</style></head><body>`
    + `<div class="head"><h1>${esc(business)}</h1><h2>كشف مصروفات شهر ${esc(monthLabel(ym))}</h2>`
    + `<p>من ${formatDate(from)} إلى ${formatDate(to)}</p></div>`
    + `<table><thead><tr><th class="n">م</th><th>التاريخ</th><th>البند</th><th>خاص بـ</th><th>ملاحظات</th><th>المبلغ</th></tr></thead>`
    + `<tbody>${body}</tbody></table>`
    + `<table class="sum"><tbody>${totals}`
    + `<tr class="tot"><td>إجمالي المصروفات</td><td class="amt">${formatEGP(sum.total)}</td></tr></tbody></table>`
    + `<p class="foot">عدد المصروفات: ${sum.count} — طُبع بتاريخ ${formatDate(printedAt)}</p></body></html>`;
}

return {egp, expenseCsv, expenseReportHtml};
})();
__m["infrastructure/expenseFiles"] = (() => {
// ملف مستقل لكل شهر داخل النسخة المفصلة (كما لكل عميل مجلده): مجلد «المصروفات/2026-11 نوفمبر».
const {localToday} = __m["core/formatters"];
const {businessNameFrom, isMonth, monthBounds, monthExpenses, monthName, monthOf, summarizeExpenses} = __m["domain/expenses"];
const {egp, expenseCsv, expenseReportHtml} = __m["domain/expenseReport"];

const json = (o) => JSON.stringify(o, null, 2);
const README = 'مجلد المصروفات: لكل شهر مجلد فيه بيانات الشهر (JSON) وجدول المصروفات (CSV يفتح في Excel)\n'
  + 'وتقرير جاهز للطباعة (HTML: افتحه في المتصفح واطبعه A4).\n'
  + 'الشهر يبدأ من يوم 1 إلى آخر يوم فيه. المصروفات الملغاة بقيد عكسي تظهر في JSON فقط ولا تدخل في الجدول والتقرير.\n';

const expenseFolderName = (ym) => `${ym} ${monthName(ym)}`;

/** دالة نقية: تبني قائمة ملفات {path,text} لكل شهر فيه مصروفات (فعّالة أو ملغاة). */
function buildExpenseMonthFiles(stores, printedAt = localToday()) {
  const all = stores.expenses || [], business = businessNameFrom(stores.settings?.find((s) => s.key === 'printBiz')?.value);
  const months = [...new Set(all.map((e) => monthOf(e.date)).filter(isMonth))].sort();
  if (!months.length) return [];
  const out = [{ path: 'المصروفات/اقرأني.txt', text: README }];
  for (const ym of months) {
    const base = `المصروفات/${expenseFolderName(ym)}`, rows = monthExpenses(all, ym), { from, to } = monthBounds(ym);
    const sum = summarizeExpenses(rows), byWorkshop = Object.fromEntries(sum.byWorkshop.map((g) => [g.name, egp(g.total)]));
    const records = all.filter((e) => monthOf(e.date) === ym), ids = new Set(records.map((e) => e.id));
    out.push({ path: `${base}/بيانات الشهر.json`, text: json({
      الشهر: ym, من: from, إلى: to,
      الملخص: { 'عدد المصروفات': sum.count, 'الإجمالي (جنيه)': egp(sum.total), 'حسب الورشة': byWorkshop },
      المصروفات: records,
    }) });
    out.push({ path: `${base}/المصروفات.csv`, text: expenseCsv(rows) });
    out.push({ path: `${base}/تقرير المصروفات.html`, text: expenseReportHtml({ business, ym, rows, printedAt }) });
    const audit = (stores.auditLogs || []).filter((a) => ids.has(a.refId));
    if (audit.length) out.push({ path: `${base}/سجل التدقيق.json`, text: json(audit) });
  }
  return out;
}

return {buildExpenseMonthFiles};
})();
__m["infrastructure/backup"] = (() => {
const {STORE_NAMES, KEYED} = __m["infrastructure/db/schema"];
const {readAllStores, replaceAllStores} = __m["infrastructure/repositories/backupRepository"];
const {setKV} = __m["infrastructure/db/store"];
const {customerStatement, invoiceTotals} = __m["domain/accounting"];
const {makeZip} = __m["core/zip"];
const {saveBlobAs} = __m["infrastructure/fileSave"];
const {buildExpenseMonthFiles} = __m["infrastructure/expenseFiles"];
// الاسم القديم يبقى مقبولاً عند الاستعادة حتى لا تضيع نسخ احتياطية أُنشئت قبل تغيير اسم المشروع.
const APP = 'ورشة الوزيري', LEGACY_APPS = ['workshop-system'], APP_VERSION = '1.0.0', SCHEMA = 1;

async function buildBackup() {
  const stores = await readAllStores(), counts = Object.fromEntries(STORE_NAMES.map(s => [s, stores[s].length]));
  return { app: APP, appVersion: APP_VERSION, schemaVersion: SCHEMA, exportedAt: new Date().toISOString(), storeNames: STORE_NAMES, counts, stores };
}
function validateBackup(o) {
  const known = o && (o.app === APP || LEGACY_APPS.includes(o.app));
  if (!o || typeof o !== 'object' || !known) throw new Error('الملف ليس نسخة احتياطية صالحة لهذا النظام');
  if (!Number.isInteger(o.schemaVersion) || o.schemaVersion < 1) throw new Error('رقم إصدار المخطط غير صالح');
  if (o.schemaVersion > SCHEMA) throw new Error('النسخة من إصدار أحدث غير مدعوم في هذا التطبيق');
  for (const s of STORE_NAMES) {
    const a = o.stores?.[s]; if (!Array.isArray(a)) throw new Error(`المخزن مفقود أو تالف: ${s}`);
    const kp = KEYED.includes(s) ? 'key' : 'id';
    if (a.some(r => !r || typeof r !== 'object' || typeof r[kp] !== 'string')) throw new Error(`سجل غير صالح في المخزن: ${s}`);
  }
  if (o.stores.payments.some(p => !Number.isInteger(p.amountPiastres))) throw new Error('مبلغ دفعة غير صالح في النسخة');
  return o;
}
const pad = n => String(n).padStart(2, '0');
async function downloadBackup() {
  const name = `workshop-backup-${fileStamp()}.json`;
  let data;
  const saved = await saveBlobAs({ name, type: 'application/json', extension: 'json', build: async () => {
    data = await buildBackup();
    return new Blob([JSON.stringify(data)], { type: 'application/json' });
  } });
  await setKV('metadata', 'lastExportAt', data.exportedAt);
  return { name: saved.name, at: data.exportedAt };
}
const restoreBackup = o => replaceAllStores(validateBackup(o).stores);

// ===== نسخة مفصلة: مجلد لكل عميل بكل معاملاته =====
const customerFolderName = c => safeName(c.phone ? `${c.name} - ${c.phone}` : c.name);
const safeName = s => String(s ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 80) || 'بدون اسم';
const csvCell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const egp = p => (p / 100).toFixed(2);
const json = o => JSON.stringify(o, null, 2);
/** دالة نقية: تبني قائمة ملفات {path,text} لكل عميل (بياناته، كشف حسابه CSV، كل فاتورة بدفعاتها ولقطات طباعتها، الدفعات غير المخصصة، سجل التدقيق). */
function buildCustomerFiles(st) {
  const by = (a, k) => { const m = {}; a.forEach(x => (m[x[k]] ??= []).push(x)); return m; };
  const invByC = by(st.invoices, 'customerId'), payByC = by(st.payments, 'customerId'), itemsByInv = by(st.invoiceItems, 'invoiceId'), payByInv = by(st.payments.filter(p => p.invoiceId), 'invoiceId'), snapByInv = by(st.printSnapshots, 'invoiceId');
  const used = new Set(), out = [{ path: 'اقرأني.txt', text: 'مجلد العملاء: لكل عميل مجلد فيه بياناته وكشف حسابه (CSV يفتح في Excel) وفواتيره كاملة بدفعاتها ولقطات طباعتها.\nالاستعادة داخل النظام تتم من ملف النسخة الكاملة في مجلد «النسخ الكاملة» فقط.\n' }];
  for (const c of st.customers) {
    let folder = customerFolderName(c); if (used.has(folder.toLowerCase())) folder += ` - ${c.id.slice(0, 8)}`; used.add(folder.toLowerCase());
    const base = `العملاء/${folder}`, invs = [...(invByC[c.id] || [])].sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate)), pays = payByC[c.id] || [];
    const stmt = customerStatement(c, invs, itemsByInv, pays);
    const active = invs.filter(i => i.status === 'active'), net = active.reduce((s, i) => s + invoiceTotals(itemsByInv[i.id] || [], [], i).net, 0), paid = pays.filter(p => p.status === 'active').reduce((s, p) => s + p.amountPiastres, 0);
    out.push({ path: `${base}/بيانات العميل.json`, text: json({ العميل: c, الملخص: { 'عدد الفواتير': invs.length, 'إجمالي التعاقدات (جنيه)': egp(net), 'إجمالي المدفوع (جنيه)': egp(paid), 'الرصيد (جنيه، موجب = مستحق على العميل)': egp(stmt.length ? stmt[stmt.length - 1].balance : 0) } }) });
    out.push({ path: `${base}/كشف الحساب.csv`, text: '\ufeff' + [['التاريخ', 'الحركة', 'المرجع', 'مدين', 'دائن', 'الرصيد'], ...stmt.map(r => [r.date.slice(0, 10), r.type, r.ref ? String(r.ref).slice(0, 8) : '', r.debit ? egp(r.debit) : '', r.credit ? egp(r.credit) : '', egp(r.balance)])].map(r => r.map(csvCell).join(',')).join('\r\n') });
    for (const i of invs) out.push({ path: `${base}/الفواتير/فاتورة ${i.invoiceDate} ${i.id.slice(0, 8)}.json`, text: json({ الفاتورة: i, البنود: [...(itemsByInv[i.id] || [])].sort((a, b) => a.lineNo - b.lineNo), الدفعات: payByInv[i.id] || [], 'لقطات الطباعة': snapByInv[i.id] || [] }) });
    const free = pays.filter(p => !p.invoiceId); if (free.length) out.push({ path: `${base}/دفعات غير مخصصة.json`, text: json(free) });
    const ids = new Set([c.id, ...invs.map(i => i.id), ...pays.map(p => p.id)]), aud = st.auditLogs.filter(a => ids.has(a.refId));
    if (aud.length) out.push({ path: `${base}/سجل التدقيق.json`, text: json(aud) });
  }
  return out;
}
const fileStamp = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`; };
async function allFiles(ts = fileStamp()) { const data = await buildBackup(); return { data, ts, files: [{ path: `النسخ الكاملة/workshop-backup-${ts}.json`, text: JSON.stringify(data) }, ...buildCustomerFiles(data.stores), ...buildExpenseMonthFiles(data.stores)] }; }

// حفظ مقبض المجلد في قاعدة منفصلة (لا يدخل في النسخ الاحتياطية)
const hdb = () => new Promise((res, rej) => { const r = indexedDB.open('elwaziri-workshop-handles', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function saveHandle(h) { const db = await hdb(); return new Promise((res, rej) => { const tx = db.transaction('h', 'readwrite'); tx.objectStore('h').put(h, 'backupDir'); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function loadHandle() { const db = await hdb(); return new Promise((res, rej) => { const q = db.transaction('h').objectStore('h').get('backupDir'); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); }); }
async function writeText(root, path, text) {
  const parts = path.split('/'), name = parts.pop(); let d = root;
  for (const p of parts) d = await d.getDirectoryHandle(p, { create: true });
  const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(text); await w.close();
}
async function backupToFolder(root) {
  const { data, files } = await allFiles();
  for (const f of files) await writeText(root, f.path, f.text);
  await setKV('metadata', 'lastExportAt', data.exportedAt);
  return { customers: data.counts.customers, files: files.length };
}
async function downloadCustomerZip() {
  const ts = fileStamp(), name = `workshop-backup-folders-${ts}.zip`;
  let all;
  const saved = await saveBlobAs({ name, type: 'application/zip', extension: 'zip', build: async () => {
    all = await allFiles(ts);
    return makeZip(all.files);
  } });
  await setKV('metadata', 'lastExportAt', all.data.exportedAt);
  return { name: saved.name, customers: all.data.counts.customers, files: all.files.length };
}

/** كتابة ملف (نص أو بايتات) داخل مجلد محدد وإنشاء المجلدات الوسيطة. */
async function writeFileTo(root, path, data) {
  const parts = path.split('/'), name = parts.pop(); let d = root;
  for (const p of parts) d = await d.getDirectoryHandle(p, { create: true });
  const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close();
}

return {validateBackup, downloadBackup, restoreBackup, customerFolderName, safeName, saveHandle, loadHandle, backupToFolder, downloadCustomerZip, writeFileTo};
})();
__m["infrastructure/assets/logoData"] = (() => {
// مولَّد من build.py: الشعار كبيانات مضمّنة لتوليد ملف PDF
const LOGO_DATA = 'data:image/webp;base64,UklGRjKMAgBXRUJQVlA4WAoAAAAQAAAAgwMAgwMAQUxQSCZYAAABHIht2wiSIrn/qifjubv/AiJiAuZHc/9EElfMJ1Fl9c1F5XyBA9jo8MRzoeFUZRXgBmJNp6gseAIUPQLeEBpOgczMRPAOnhR45VRBC5RDvHNzB9u3V8j+CSioWAZyr64QV8ILQFrofAlQAGTapABIpk9U2VOO6yRRJf2U2edfBLm2bR3bsw/eP7adyuhYWZW6f6Rilc62jcpJZ9vGbeQmcgt/u/K94/vxRMQEeLZtS5IkSZL+/wftX9QWn2MNADx48B4ACZOMImICPNu2JUmSJEnfbJ9qH6M9nDOBBpEQAR88gFFETAA//P8UyWrFfb5V1XsUd5cInkAIBLe44nCxuBB3d7nEA1GI+4UIxN2JB4jh7nqwczhnuuTzrfpjZmd6Znds+UlETICK/4v/i/8757VOg4r/i/+L/7umLr1DpBvpTR6MIoPaSWZ/cId03yYiRsSIMf2SNnlQiDHGuq6ta5+Zmak6OuectbYp6UHkwRRijLHGWmtd5awV9FuMsZVzlaucc7bdmNl6fpCDGGOtdc45awx6tEvX22Sbh+64yyP22GP3PXZ/5O6PfOTuj3r0Y/bbd5/HPHqP3XZ++PZbbrzeEotuxTpXzcxUVWWt6UnkwQnGWlfNWCOY3VTLNtjq4Y864IlHPfOlb/rAZ//v3B//6g9//cc//3PJpVdeedXVV1115VVXX3P99Tdcf+3VV15+6X///c+//+l3P//+N898/5te8qwjH7vXjlusv3xxZdAu1rqqcs52gwcZirHWOWvQsVpro213OfAZz3zZ2z7y2bN/cv6/rrzu5jvvfSDk0m3OqppzziXnrEk159I1Q2vl3bdef+lff/Hdr3z6/a9/9uMesd3Gyww62spVzhljjDxYQMRY56xBx6VbPeqJJ73i/Z8/97f/uubO1Snn0jmrMqXofe2996Gj7xh8CCF4730IIfj2uq5r732IzKVzDndd+scffu3j73jhUYc+cmNBR1PNVJU1C/3EOOesoH3xBjs+6UUf+OYvLrz2nlpLR00phhh8ewgxppj6GWPqyMTUMbaH4H0IMaWkSi2l1PfedNkfz/noK57+6Idtvv5SC0Ccc9bIQjwxtnIGHZdssuvjnve+b/7txvt8adeUQvA+hBBSIpnYaErsQJKJqZ2JiWRKKTF15OwppRC8r2sfqaUUbd1z6xV//t5n3vnM/bZdjo5inTWyYE6Mdc4CgFmy5aOf8fLTv3v+1fexlFKyMsYYU0qJ83dKKQYfEkvH1i3/OPf01x570EPXqgBAnLNGZhMRgSw4E+OcNQDgNt35ae/6+q//fcsDuZRSNAUfQkxUVSrnqvZDu+icUozBhxBZ2lsrrrvgp5848ZFbzKDdOmuk24VkYqrKAkC18SOPfP3n/3K7L+2ZMcSUEtt11h50cKmqpHYmlaQ2zc6qTDHFxFzaefdFX339MXtts9wAYl3lTJsREVnQJR0BMa4yAGY2eNTRb/nG769qlVJKiiHERGqT3elQJFOMkaWU0rrxn9//yEsP3WKZhdhFi2acMUbaF2ZJZ2OcqwTAou0f95avnH/d/SylaPQhJO1rFzpMGUMMLKWUeMfvPvHC/bZdDsC6yhkRgcgCK4F0tq6yALDoIU9/49n/vb+UUjT6EFMiqaMoyRRDTMwlr7nhb99+9zMfvWEF2Kqy0nFBlQggtqoMUG30iKPf/YPLVpZScvQ+pMRZRxIlSdWUYoixlFL8jb/5xMk7LgfEOWcWWhnnLIClOxx+2s8uX6mlMPoQE6nsrCMrqVRVMsXgQ9RSyqoLz3r+3psaANZZWSglpnIAqk0f/+rPX3BnLBq9D5HtquyoIyzJNmXnFENIWR+4+rdnnXrghhYw1iyAEls5ABvseeoX/3GHV02+9iGmxHZVVZI6GndSKmPwgbn4FX//9NEPcYB1zixkElcZwG7xxHf99Pq6FI0hhJSY2FlHalI7tJMpeB9ZyqoLzzhi6wqQypkFSWKsFWDZts94369u06LR+xgTU2JiZx3JqKpUkkwx+jqq3vWnT560y1oArDWysEhMZQCse9Brz734Xi0MIST2qqM9O6fofSp51dU/eN3jNwdgnFk4ZJwB3HbPeO9v7i2l5BipHWfT8bCtPYakpZTVF5xxxFYCOCsLgMQ4C2DbIz/0x3tLKcGHmKjdkjou6CyqZAohl7Lqoo88biNAnJXmHuMcgA2e+J4/3qNFY4iJJHWMpc7KFAJLufc3bz9gBpCI5h1TCczGh77rdytyZggxsfOA5ZyHVJ4bXZLKFHwu5c4fv3yHJVKENeOIs8C6Tzztz3eXwhBCYmcd9Nx5+OQ819rJFEPQkm/8Zut4l2WGtd0kI9YB2Pik799Tivo6psTZ50yeK3nOzJNsjz6U8u/Xsfn9JGW6mZpjrRVgvf3ecf6qQu9DYrdQXmLgSvnvn79iDjf+8HV7rwcYK4AseBHngCV7vupnd5US65g4O6Xwxh5BLxSglOQ9M+/4yZv3XQuuMljgKtYC2518zg1aWNeR3fPO6FEKlDr6upVKue5LT1oLxllZuCLWCWSP9/x7TVFfh5TYLe+NXpckUwi113LTl566HmCckYUnAhhngCWPP+umUqL3TCSp8+IaKEkmJoZa9c4fvGwHAayVBSeuElQ7vfpX95cSQ+Ks8wQo8efsIaSSr/7iMzYDxMhCEnEO2OAZZ12bC0NQ1U46b8pSktHHUlb//X37V7B2wYgYCzz8Nb9dVUrwiTr5JBl9KuXWz+4lsGYiZ9ZoGGeAR5x2ZS7qY1LqvO1CqFI1BZ/Lje97OGCcmbw1muKAmUe/77pSQkikUuc110GVqow+67/ftKNAnJm0mayBECtY62lfvEpLCKTqfOdaUJX0rZj++6GDlgPOTNYaSeOAJU85Z0WhD6QOQ10IVZJMybeUt5xzzIaAlYUY4oBlh3/nvhJbIVGHoCiLSTIx1S2WNb991toQu+DCWGCjE394T4l1SIl9y1MAdD2YUoq+DqU+98mLYawspDAOWHriz1aVWMeUEvuWs/g+VZazA1OKdSi3f3JPwFhZICHWAusedd7K7FsxpcT2YcCikG1MsRV5/cd2t4A1CyGsBbZ74e9Wl1jHxI7a95yVjzVKSuXsMZRyy+efsBZgzUIHY4Ed3vqvXJJPTOyoAzhvuCDKLpUplPLAj07ZGLCykME4YKf3Xl5KqCNn1YHM6hQWOHqW8KcXbQJxZqGCOGCT11yWs/ecXQfVOkNUU4gl/OakdeCsLEQQAyw96rdR60AduEyeaE4+lFXfPEDgjCw0ECtY9pRv3FN8YJc64DoJH2Ms8gCpMvlYbjtte6CyCwrECtyTz1tZkme3OvD6LcEcMGqsWf718g0BJwsHrEF10NfvK8lHzqpzchaA8VIHmR1Dq/DXx60NYxYIiIPsd+btJflIUufyRJa3jfShrPrOAYBdCCBGsN3Hbimso5I6xydiRNR5aAdNrVBuefN6MGbaJ1aw5KT/lFRHkjq5FNu3OWjaRqbYov70QMDYqZ4RuMeeUxcflaROQrxHnt+JicGXOz64I2DN1M5YyD5fuqekoBNPB+95KzummuXKt28DWJnKiQN2+PAdRT114umdZk91KRe/alPATuGMwdovvryoTzoJjTgh1ehLOf+YxbAyZZMKOPDcVOpInYM550ExS1RDXVZ9fhcYO1UzFpu859YSA3VOqj4Ek6QAfSz/PM7AytTMGOCJ55dUJ84RHiPruEKqipWgJIaa93xwU1g7HTMO2Okj95Q6knNDfIgouAjBUwbKFzKl2qdfHAw4mX6JNdj0jZeVVLNd57U6CnrAaqcbQTKl0OKNb9kUxky7jMPMMX9IbAW26xx9hm3SlO0prgmtXzwRcDLVssDOX3hAWyElkjp3rRMqpRTrFu94z8YwZnolBmu/8ooS6sRE6pxWSSimFFNo+fjbp1pYmVJZYK+flFxHqlLnexfIy6iyc0qhLis/vwtgp1HisOhlt5YQlSR1nlZbrtCFO7X7VK590WIYmTo5wW7fLcVT521vfo+REdEbdaS2J1/4rV1g7FRJpII8+/oSYtYhwzvFOiyiyvWjL1eeANhpkjXY/AxfamrDOecPo/smwYvNr6ds5TUf3gjWTIvEAU/6awlBG82zfyK+x/FeTNDrsQ7l/EMBNx0Si/Xfc2+pEzmEfIUx8gUMdVnxlmWwMgVygoN+V1JNNqSjjYBvYPAeZvEAshXLD/eEmKmPw8zL7ip1JKkNz8INJ0IPsMZqIPcUd95JkrEuNzxXYKc7YrDNFyNrktp4J+4B8jaYwk31XapkauX6o+vByBTHAgf8rvigpPYxZ52Pe74EUZqtL3d8lCrbfSjffziMTGvEYtmrbih1Ivuj8xNvG/TznKepD2Dy5YKnAGY6YwU7f4fqE0kdxh3fRsWydSST573vXhtWpi9i4Z51VYmB1HnR8Ycwi6/3iPgGVbJO5Ud7wJhpi7HY8rOxeCp1cjV/gZKxLjecLGKnKuKAQ/5aotf50v2FUXRlMMX1G8gWV79rGdw0xcK8+PZSJ20y5zlg6rqA6sQTiq9J6n3++pZwUxNx2PDTMdckm8k5D5jJy+L0mBh+BBNDXf74SFiZjhiL3X5ZYiCpTelAm79AHGDDAqI+Iue2nHPuRdmeUqtcdhiMmYKIBY6/ongqtdkB8/BDCJoL0qCS8yfkjo1Q20jW5eaTADP9cFj7tDW5pjaec9aB9TRrwkSCJYyY4ZQHdexFObvXla9bDCfTDbHY/tslBpKjAgFD1PvIJOhj64wNYWWaYYBD/1HqQGrzcwjggj8jKp7a72cPbZCkKsnk63TeTjB2euGw+JV3Fp9InR836I/4M0Iiejk3DD5CVfswK8noy+WnCJxMJ4zBI7+d1ZPd5fY5YpzxDoucRo6YgtTRNu0rSfoSPr4hnMgUwlgcf32JkdSOufs54QlEuVPXRd1jx2DEmaXOU5UaUjl/H9gphHF48apSU2efe8S4fp8LYxnChm+hqqTSl+uOgJNpgxU8b1UObM7p3KwujR+DKpW+3HEsjEwXLKoX3pWDahe5V14oIZ9hezkowDTDzauoUkO542hYmSZYbHTa3SmQ1C578UEuCJHjFdeNqXPCV1OqL7ccBStTAzF45HkP1D7ND05nrMRb1CEcXDmOeBdVer3lBIiZEhiDp/0ntkJifxR8GhFvQodYFnrBxRh496kQMxUwIs++JayJsU379NAqVkpqqAKs7kvW6YE3z4idAlgsfs0KtlJKPan2pD6PEzZco6kkHkOZz7xQ8mHVe5bCTfwsNvx0TZ9SSiR1PrAKP2GdYxxBkPuSTCHUX9wEViZ7Flv9uMSQEjv2otpJB0qllkOATFQBYxcU5M5kiuVP+8DKJM/hob8tIXH23jrnrO1PcETCC27Ae6YqYHSIOM9CLs5YbjsBViZ3Ftv/odSJs2u/H7ObJy3nVa/D5UNZ9UI4M6mz2Pn84jmr9l/eAZM7/QLjE3+YhrLyJLjJnFjs9ffiSVIH1UoDZRZ4TmO59SlwMoETgydcWepEUgeM56Ek2mVqBE71GkpFny8/CJVM3ERwwm2lTqQOY/vkYsD5JRzPkV7/cwCcTNiMmJffo56kDmNH82HzJmbknLtQJp8uewKsmahZzLzDM5DUYUZCbnkDo73knLVrpjrdcCQqM0EzWPrRyJCmD1yISO4uN5C83noCnJmYWWz49Rwj24cZn+msnBM72s/NLnLH7piST3c8G9ZMyCw2Pa/ERJI6lZSL5ZxVNecmlCQ9V73eip2EicVmPyoxcXoBXMRN1dxjd6okI8vHl8FOuEREHLb7aQlJ57CYXwRMcOzSey/tKZUvr2fcREtEpMKuvy+ROqfNMA5YjEO5AU2xfH65sRMuh93+VCK11zxQ1ph2LutQThnKJxZbO9GawaP+UQJ7yT0OAtbZNQ68R1OMb0clEyyHx/yneFK7zw1q7ocQH5cheWEd6mmMK18GZyZVUmH3/5SQqOwqN6r9bmhUbL/Je1SDwIzSO6r9ooa04pmoZELlsOdFJZDU7ucL/xys7zJsbGRV1b4oGfS241GZiZTFHheWyEkIty6H9kcZeMtxqGQC5bDLhSWQSu0+zyUv6MLxs9MAUT1D27RpKgNvOhaVTJwMdvhzCYlkX4AapCgxfRjNVVKVMHAPDpIMvPVoVDJhstj+d8Unktp97hpRajpnLUHDx1SndG+Jt3jifCgrnolKJkoGm/6khERSu829UtToQkZF3E3Syva79GNiq2Y4zuigqTzwPDiZIBlseE4Jid3lnrEI7M0FitQOvswscEwwhiLHcw+ayv0noJocGaz7ZfWxTWfPPWqWqgaZOkdxP89B3mwzBZwXOJ5zzl3krJpjuf1AuEmRweJPxxDZPltuEEt4gh5mkkkujkvuLreppnLB1jCTIStLP5FCYD+0b7rCtJEtsh3PCG/jnm6JwV4Yy/8tN2YSZDDzkeRDSm3a9Wyas2qWk4ozGWBwg+VARZG3x0i1Xn3n7If0DKp0ndvblIH/CyuTHyOLTqt9SIlNaVbNuT8KssPMIC8OkPP7oZKaJXvu5K40xdarYGXSY8yi/40hpMR27bEXk8T5Ygri9quIrNHLnZzpRubAZjeMXPUcOJnsiMXrWtHHlBJJbSSrquacwRRxgwVu85VgoZzO0FmZQl7xDLiJjlg8b2UKKSW290OzOUZ3hA8AJY3IJ5PP1xwAN8lxOPq+HNlRG+ym+QhzGUTc5NEaGd9lh6MkY7lsT7jJjcXjbyuR7dpof9wlAAgod1F9w8eXRVKSofxrV5hJjcG+15WofRwgUoWbGLNCCYnqapwY0mKqZCwX7gA7mTHY6R8lal/n1hjgD60UKOHwRqoayu82h5nEGGx6bglpXuAXo/DDCE8T9miRQvnKUiOTF4NlZ4aYtM8DAZoHf3z8VER5bgW1AVPKb4SduIhxp3mfEvvU15WHmPBHVn736i1w2Y1R7z0cZtJi5HVrvE+cQ6Mo8kSJdgmLCUxoTw3l6t1gJysWz7/f12nO/W42ykppLL/bHDJJcXji7aFOA5WT9DvDjVSVvnxhiZXJicMu/9FWSokDNIEtpRAQ5zEVQAftpCn416KamFhs8+tcx0kXpY6Gc3YApGLumybeeyzchMRi4x+XOrGjTtcXxgApn9ub0FjufBKqiYjBeucUn0hSp+5JgrbIuQFN5ZZD4UQmHsYu+kTxiSR1oYDKNTSUq/dEhUmnOLw4+ERS+56nZqCiHXITGsrvNzd20uGwzy0aSJ0vFb8xxpxSuy8ay1mLrUw2rGzx++JJZd+y5kFwBFSvY3IZApSoig6ey7kJMr0ObqJhzNKvFE9qv7M2KeoeDE7voklFlqgB0NnBrP3QqHcfDDvBECtvD3XSwc+zY8jdm9jMKVZmGFh6QPujofx9EzETC3F41v0+cg6wUke44gy8mFNkoeLW8QMay+nGTiwsDr4peM5bTNBUM0TAUiBZ5ANPhplQOGz3V61JnZMB+qrMxVwjptw2lT9uBDuRMNjwxyWQOl8gtQrKBL0xqZayq15Fo36iEplAGLv4CyWQOpeVeXtrbi11ARqxH6N/o7EycRCL12qkDnv1Fm+fi+1UMA5y1xRXPQvOiEwUxOLAFTnpKKDp4ataawKD3rQ/3ITByAa/K1FHCIf8FI2O45MEBbSJe8pQfr+Z2ImCWLy7BA4/uwBaqb9wTsbG+ZNkW8s4740xf9I5IxMEgyfcwzT8vHkTgBElKJ4ySzXF1vNRmcmBYPMLiteh5xuHbK+N6/dwVKrk3jTqrYfCTQzE2M+Xmuwp900/ChfI6GdxPpB701AueijMpMDiuT6kOXDhbyNxrJN7IuvytSXWTAYM9rpKA5vIw8YJ8O4OUTX+HHqfUKbAl8JOBAy2+q0GNjFsFVDgLUywQSKw4l7KkG95FMwEQMzSL5UWSR0xnxfDUkocVPvd8hDr8oMlRsY+sXhZ8DFRJ0JMzDXIvSlTzC+CHfssDriZgRy1EEBiWZrT4oJ+Tm7k3lSjXrMTzJhnZKPflJrUEfRXASw38C0ecvoZcI6hfHbGyFgnRt5bao5gBuDebzFLweWH4Lnk7z0SdqwzeMo9MYwo/AYDUigFvsQcd8+ob+AcPf+yFcwYZ7DVBcVzrujt+IlfV6Bcm/5TqOOjtJlU5zPEyNgmZubzpeYcUTGm84GUocz0Q2AKq46BGdsMnpdCIqlzVDUgcw7LN08YDwkRj/kabSgx5Iu3hR3TDHa4OkeSyrngMqAmF8r6BOKnwTky+fIRY8YzMfZzpSZVqXMzgSmnQlzlaAGZ8BhtuC2FFU+FG8ssjmpFqlLnqGzA17h45w8pqPLKYx1D+cfmkDHMYIt/l6hzOGHSacMRVZR3BnI/1JfPLrIydhlTfbwEHdjcBI7091ekDSg5TnwKzLQ/jOlFsDJuWRyzOnFAcnsPTriBTdCEAuQEF9Y8Jrk/GvN1u8CMWQZb/LUEHczcOYGL1HgXZA4muL4RmsdE++zLlxYZGavE4j3qdTBzI3Np59WOahqhL/EQ/WdYfQLMWGVwyO0xDQiQJHobTWIAQVJGNGCX78FzGso/NhIzRoms/8tcc3BQiYtT7qWhoAANxtW0MIgfcFZK+vxGjFMGb2UrDRKkNbfe3UqGjGBwUr5hB8jYZLH37SGQHKT9Cb1NnVBNNEWooIWENIfyETHjkpiZr5Y1JHUOG3F8W50hylBUqTfuATsmGTz9Ph/nBVv5S2fHkOScY/lSZWQsMtjyz8UzpTkVnljOLAerAYlBgLjENGdlrE+FlTFIjP1k8aRyXqG4khattU094kQTbz8AdvwRh2NXx6Skzpdd7KDuD1vlNq3Lb9cXO/Y42eKCEkjqMAPPk2i9NZwfOepclXV+JaxAxhqxeGeplTrf+P1zfcYKGvXibWEFY63BnjcxUudP51yHNFPLTsZPHHSqqkrW+Z1wRsYZkZmvFq895ZzzXLOa3whR7+WxKBl47SPhxhqLJ69OnI/49tht413YKl9ZbMwYY8xavyxee86D4M0IhtxzoRnlYA/ngEzEDBWrRP/AsbDjDE6pI3vKg+DF2AyQuUOAWaJAIdZ6/qZixhaDLf9UojaUD6FJTimvTEg84AwxCdRPwTnLrFGqMqVWeCPsuCJG3pkCm9KlSaYBSkuV5AmpDUWzALwGU3BBnoWogdfsCjumWDzm+hS15zzrzAZdlYYqlRng9CNwj7Tivpw5Y8YTMYu/VLxq7kU7qTMSxellaBFX1Ud5DaCl5UzhhuT9j4MdSwyefE+I2mCnPMt1eZni6ifj9DEGT6kPumMO5ZxKZAwxsvZ5pWYDucsEt5/l743TKtzCS2jiykNhxxG8YHVI/XHLxFfhbxg2Ye+evnzZiIwdFjtdqr4R7YJNU38pgPeZ5KO8RNJb9oAZN0Tc50uLbCLPyqapvNrph/NcE5MoJTPLMSHgLaihfMyIjBkWT1kdYhO5y5DJPNplF9UEMCSo/oAuXEfJeMc+MOOFMUu/X2omagPaSWOk8GhvoOhiUIptBdFr3Qb7jjdQ+vL5yshYYXHkAymRA5PKo70GS0IBEhy8REBiuP1g2HHCyLq/KIFKbXBO+BBvobgWjhgkf88H2M4uJihr/eZiIzI+WDwzxEhqsx20B7Yg5KN8CSqLq9R1mFvlhjM1zywTUqrvPRpWZFwQbPrn4kllM6qatec8eaq7L0nGnzU3tRQpPv56M5ixweB1udbBTsDlS2yn+cDnuOOQncKUWv71xhkZDyy2uazEn5+A8yMgyxXf5+Ny8j3uKZiRStLHyx8BJzImvJZeI67PRJVpAMwgLkaOCaBahq38CWcNxkGDzf9WPAkGrMKjTCqQd02ljJJM4bZ9Ucl48KKQqBcA+dS8Aj4o1uVM48wYYLDxr0vUZsh2593XSGSpKTivYTFLKMmQ7tgX1RhgcfzKxK6MZl1e1BF/wQXy3WgNalmHrXKWtTLyGVn6XQ0jhKAM+QsYYdfQS6mMvG1v2JHP4vB7Y9JuDfIkUATFJr9ukdKqZ4jYh9yJNZRkXU53ZtQTWfcXpWZDvorByl8BktQFCHAbUOpEvWZn2BHP4nmhleaW3qYvXvC+b3W1FE8gpVNIVaV20DfDjHZWNv1zrvtgnttXwisxVJdLrmmZtWs8Vv6+Fcxoh+esqePgCVvqhAiIe4KxddJoZ2S9c7VO/TDH5HkZCJeMD0h9OWepyAhncfidMZD90D3Te06EaNjeENTb94YZ3YxZ69ziU+oLDaaaf1y1kZwP5S2wI5s4HFX7mEjtWQVwuuHRaRkF+8t04WpL1XOx/G1DMaOaMUt+XlqJTUyV3wkStweqgEcYwymwo5rD4atSZHOAKHH/7oA2ctqX7y8XM5oZs/QbJaQ+ucUZF8nUgS56KKUVB2NEszj4Fo3snxsc4YjgTqzzJ5yMZGKqjxdPktrHge2nEAs6BFJDNi1FjRCufzTsKGax94059KLahymhEsdw2I8ZAxdJdfyQmFFM7CdKIEmd3ZFzkJbuA0YMqWsJZYhX7AoLGbUsdro6xybcIvVLwIARq5yVe+Ka/F4YGcFeqoGDYApkkHqujDm5vYfk9dKHw2LEFln7x8UrldqTMfhmsEKq7OTZe0lr+HJYM2IZHLKSSaldz4hJ9l8xLquwLr/ZAE5GK2s/WLxSlT2xwcE9Mw5arKkjUwEXuftumGK47xhUo5XFdv8soa3rYtTSrKJifeLdaNckU6v833JrRqxnr2TSXge+LSs7UIoh3now3Cglss43NJJswI3TZVS5apaeBibkppRMqZU/tsjKCGVx2A2xAVTeNkk3kfXIoBfvDDs6iZk5K3tSe+Jp8BAS5ISsNtKHV8LKsJPBcdj7zhSo1AZ8GCOUwk+yuT9cON8wTqYv528CM+wG2MiHS4vtvVjPiM/ATeIUgxjhGNPqI+FGJYMt/lV8omojPP0h236Rwc1hasRj6stZ1oxKFs+sYyRJnUf4rVv1txjeWylfvyvsaCSy5OxSk6QOhA/huXY4GpAkzmksrxiVLPa9LobUyK1qy9/wZLt5Z2gMk0KE5FB+tgwyEhn7Ht9KiTog1Oos7NMU8w39LK0VTCI75bsfAzcKGWz5d60TycEAUWzeAvLoS58Z4tE2l8PvUi0CG4ZgwkGf3wknI5DF01aG2KYDqVX3pod3+BibOLocfpLTMkDILY6G8qvlMCOQkTNLKw3U8DyMkOPL4RU1IITc8Qjziv1gRx+Dh16VfeKAeHkCKMB38VyvL8SN1ji9lgKIauR8KG8ehSxerD4yDRIDhL2Bty6OxFWo9sdNYUYdkXV+UeqU2BdrFK/ZUl0b7847sBDTmuPgREYbh4PuY+Cg0evGC4p5/8YwoKGcVVnBaFvJ27KPqT/2B/pjBqv6fa4LkQEk35XaiSH/6+Ewo42RDX5bfOqP15REcEWogusyRQSXbZriA88ZdRyeeE8K5KD1L7hkrgoxAnUL4x3oy5cWicgoY9zHc50SO3aVc/Y+bl4bYKli7JQ9SdCg/3k4LEZYix0vLT6RqSfNWRsO8iP0qEFyMIGsW/8DN8o4PDuGmNhRG2KIivsrF4vswwTYU63LZ62R0UXsoq+Xmp20+9wRcLjlfYAsrFxhW+6RQa/YGnZ0sdj+quIT+yDcwA9laXeMzpJCeDbc6OJwok+xTamNeEmW3otsS1VU1iTr8t0ZkVFFrHy2eJLU3jtxgaX3Mhtz2CSj3rwnnMhoYrDJ30poSLUDOHwoGCH6/DpUgtHU4Yn35ERtWsGLG0KDps+pyzeXGDOiWHlXjtpYvjMTiKAoIdRgOMZIMuSLd4GTkcRg45+VSG0OVLaF86BxM3NSCvcfj2o0cTj4Dk3aT6+yvv4CGNOvU0XJR5m4xZqnV3ZEMW/NgRwUMnAI/DbnZMSULSaf/7otzChiZK1fFa99dIwcDAcTthk50xjjqiPhRhGHR9+WQx/yGFtBnBuhIy+1yhliR5M3aWQ/GGCNfQLS0S/DyQkGxCoqQ7wDffn75pDRQ2T5D4vXvrhYDxVafHqHOSuGpLJIJlNa/RTY0cNiz2tyYB/UPrloBKCh6Hziap1s0pfTzAji8NwHYupH7rMlW66SYDvVUM7fUMyoIab6RPbsQ27MTQBrpZwSPJbyXXvDjRoGW56f6zmgbgZXyWN6jiG9CnbUcHjcHSEOnk/SkwRFHWxUzlkEGTEs3hp96od24SV9hGYZiyRraaOh/GsbmNHCYJ0flZqpHypcs4k7wWnYjErFQQcPJL3nCbCjhcX+N6RI9qUrvgJ4kmrakAQMHI/ldaPHK1KdBkLFHq3p2kwXOk6FGdtOsQTK+VC+6kRGCTH2S8VzIAAnZ5ukYZ7zwmmraQFwR3uL5aKtYEYJi4deXgJJHTQmZOaARkcX9kHKbGvuKekDj4UdJRye7DUNkAPMxtHvsBu/IBvtYbCe6240ltfAjRTythIbyB0bYGy2qWR4fFXuJpTvLBEzOohZ9v0SEqmN5DykNFscETQmXsRypMRy9UNhRweLLf9bAnvK3Y5FYvDGVcF4+C7D3aR8/5PhRgeHJ9+vsS+5B3RaXDF1lOj4ELOY9M2jRIW35MDetDnV6QHIeCmzYiD4joHIxLWJqU9wU7sO5RuVyKggZtm5xQ9SrYoTur1QCmVWoCSrCl5CvR8EtNdQ/rgZzKhgsfuVOQyWDb+iUAqFwiZ0Ig09eD8W2nPK1+8POyo4HL+KKfUn517631AXChtxsJ5H6xCg+kQbiKtOgRsVLN7GyCa0OUc/oRRKIW2NkXVARGmo2jsZ0nvEyGggstZ3i0/sVx7x4gdAIW+dFEpNDXi6UN8UZdAfbAgzGlg8/MoSUuqbd7E3nVTTU15PzQ1oTNfuBTcaOJzgU2R7T6r9oKNHhMAHkHsiGVovgB0JxNovFJ+a0q68ML43jIBgwSfkXpSsy1ecmJEA6/21eM4t9wWKF8T3WBSn5rIXpS8XboKRwGK/O3IaCEKlmgVeUN9jmbmvcg9k1LsOhhsFKjw7sbmcdTSzmQV8nXWnZrSXFPSFsKOAw2klchD4BT9VPwtzgEs899Opy0fgRgAjS8/rByAqcUVGaHqAJ1eK+XDe+7hEkIr2d4jx7pT05YfLxYwA2PaiPqV6sWeKDj4IGvmqipcalcGvEDe1gYsfBjv8HB5zcx40GaKrCeLsxTaTxlaeGr/GrbZ7S7riELjhN4MTQ0oDVosyfguqPLsyXeymVOIKczaxgRBfCCfDThzeXiI701s+zIxT7cN3+XK6s2bYGVnyfyXqWFqZLd1Vtg1mfGKEZJKh/HQ9DD2Lrf9d0tRJ32UaH0vy+fKd4CDDzWG/O8cUa3J9z/DzyGOMKw9HJRjuFievyRxLUEm47QXPLpE8XwUHGW4G78lJx9TQGCXt5ifEunwCRoabiDu7hLGFsOpz/DjHVi65oVf70YwYDDds8peSJmpi/ZjaOLHHwvdxJJSLtoYdbhaPvq5wcAxWUK15tPpVLkuR5gXaloh68z7DzuHIlTpAGewr+Gg7ZM5AM9QPoEKKreNRDbuXkgNkxvlZXoL3UYAhvwFuqIm1Z5SkE/WKCBvuBaiSKfKNg0eSL2dVRoaarPvjEgbL9AlziAtK0meqJFOVpPrym01ghpnFwy7OcZBUN5za7fVyiCHfsAfcMKtw6J1Mg+YF6wxQXZb5RydmdU6pddxwc3jumsCBc8T24QRyhiG/FXaIiTP/m+r5wPWzvS3SZ0l1+coikSEmi8/OPg2edhzdXXz4JnE2X85fB2Z4GWz6lzJQDiaD/XXhxbphM8/Ql8u3HmYWj76egQMEPcG9BRNAebJbd54lhXzrvnDD7Bl3xThY9MSLK+foWgCi8mZfwNkY0sqjh5nDy1eHQaPXh431cKe3U86eYjwV1fAyOCP7NNe6KwcdktE9o8Fu6/IuuKElWPLtUg+akA9SZ4hhSXX5opGhZbDp70rNgVIxH7JUNSr05RcbQKgsdr00+wEDjw2Up7ruYpb9COXfD4ehcjjkdo0DJd6KMkl3F3GJ5ca9YJlEKhy/JqVEDg7eNE3JedVHPFWMNinbnd73eDgkaXsNY0rU0cBmwvlRHsAXpZhOHE4iYpw9vXhykEzlioo1Gd/wczxCSHsoWIuhvB4WSNpknR8Vn+YaTb1gl8TzayhkB6flPgJrTBZbX1w85xY97fZMPb/qcDdb+PL1xYZH2ivsfkcOpA7yDj0dBhxOCOdPMBTwBtXufrEeHMnM4EmrmYaNV/FAgR4Xbj6kZBGem9JcoqW/xbTQXx2XGao6SyjXPwRJ9fYSB0wul4/+0kiDWO7aExUSZuSMEjhYGKWlozSD4/fxEsJCz0qqnXTVU5FI4szXSqQOeDMH6Y7wuYoBgoX3ApR4toOAAZtSVTIl/8whBBEx1n6/hGHHh92qV8J4v5AGuKAVVFPU1w4jiBhZ/qsSdeDvwAgV91rPTFT0gjuKGvTlDASSxRZ/G1rPnF93COuNlXMf1JezrRuRw25XlciBoxcNQuAtbgSeQ19+XBkQxOGQO0saLg+fXS1RHvQ6GiJuk3NjGsrvlsuJKhy+Midy4JjwR4AukN4W3YFbbuTGYvnHxlTPXMNEck7wwoaTC3Mr1ZmpEYIC1FAu3Q4JM3h1HCh19sxEcmbM+y5CgViu21VB5Mz7NI0ywGe5EE7OyXHVCvmOA5DELj6zRA6O/afkoUrTltMK9UKbUk266ulKIrPeuVMTpG02aB8T4ylIBlv8toS54AfkgjTOA1Tti6byKlVID7mgxMExVKm4ZGpW1r7G8i4lkMXuV5YwndKJqAuh/Q3lo0rjcTjoFo2kjji6fmJMXLlGQ6pXfI8Rc97hTA+kp63QRLI/9mDApyjpMDV1ZXP9bPC1bg5U4cSVHCieJKutupd7xAu8jZCIxtxhYULOuT/n9iVyeGEdY58Eh3jQeg9qEy84DcLpeibusTAl59yHnwxSEL2sTqlfmm3M7EHTwTHfE06jM0C3WBijwO9HML2ujgPA+IxvBGsvuRysOLoyBn37+3gk8+7UN9g/BEVtM+f8jP2cs+ZmyFj+PUHJY93pJZJKHeAJXTVHUJCCNTQsNpqqRUhqmrFcMYPILPpShwGXt1rnSN0NkkB7fp+JLyo5MaGvqdwwF2nZd0rUgXtvQpHFmLJsQL18xyIgkbV/URKHhRnFCtnsqTj6cebOrnzSlSuIsP5fS9BpDiz27zI7yDWtqoA2u3jkKHmENC7mh18LZLHdtSVwlCiFskrazIVTDn6OAatoLFLahLTj9QPiQwrDJWIWcey1LqezO5tmKGLarMRx2P2GHKhD8hGlHoq30woGrycBwlBwhwJo31tyJDky0CiZhDcGJJKMul8JdNgdGkkdcGdGFfkO+gdFlqEI+bgRPf0eRpKD4cz6guojqPBXELuybrfilDfy6UmEMpSzEUD/84CmQREfscR7tiPfGzEQRDSUSxHG87w6JVIHUwDbL0nEBJuRLnCJjw8RVF+utBC9InXgQEzvM++OR4WwhnK7u+NUeHPuMNApxJuI4IqwMpQ7PdxpHN5VIgcN5eoeIYhKcEN51MuAPlDC4N2YMeMjlAZJSl9e9iH6WAnUeVDZljZJU1/e9if6ePE67QLJUjKUtwME9MkS54WtKanqy/uBRJ8ugVOuiGpUSK3Lp8Fyg7E4q8SFN4Elffk2RC6cz5WgDyaoy/fhChqHL5a44C532ZvSl+8jiL66AE9V+/JzJI/F10pYcJc1N6e+/BnFFIeQp0+XvVHr8nuEwtr5hPJ9ONFXhtK9njM5qzam6svXYQrBOnxpKOhDREc8Vjo2RfryeRDRF0rgEOCRIidtH973k8toPjf/iQ+56vGiOWtDz3tbGM5nS9T53foNVT05NGuDbXd7mJtYLc4sYZ5DDuq2W93ceD5TAue5o7rtast/gb5FNZ1KKZTw2I3I5QwTzqfa2IPPMZlKTZgMyKUI8ZxRIjn0NFolAho7R+Nx0Yk+1IFdOH2H/WCF8BdQCplzzojeXRJJHTJmUPRDc9YSx+ENGhNJDhPVOzwLnN/Gaf9OW8pwXu7TULLlN6jbwY+iRCiHlaJ1eN4qxqGklyZuXek+gJ9xMfqUQtmjSgZjcdzdvTDRB1ydmFe3AQN+jf2KuhnpyLuGGj32Gz2CkeJGIIen3qFt2qPzHLGXF/nOBgegmvtBJq5ZozThPPaW3Af3nHZS+CjOCGXkA6tVCVYc9rshhz5ojo1AOJv0/uVAFntcXdrYmF7n4pcARwCnNJW75iHtcFkH7YMZdoIhPlXPAE7FctNMpE0v6J8X8dMQzwBVzX25dIoSRsSYdX5barZ3B4coanek/VmIHgCnY/nreAWO2KXfK3VqAg5QxMFAWHk2hPLLoXIYiLiZz5UQmyFPKnrxCg2+WJXDMZZz+5rxVPa05FPqk1tW4DegHEtf7e48cHiTDwOF1PDqta8+I85KHkiFF6+KsY2DgYIW4AJhlOMxljMUPKhw4t39Y6toTA7IVD4A9bTbU1MwEBbUKod2LO9SitfhkBtSSKkhZNP532ypvAnq0VeyD9sz/m57BZLFTherHxhE+WtXH0CmU6AeclEeEEH+flt9OJNs+acyILVNDAOgQfMJKa94rALImA1+WTwHxsdgVkjmSl0blRv3RBK77FuD9Fw5tq7YQU7kzCdLSIPkM9JSUly1TSwXboaECm/LIXKADuhmv1lGdWpMqY0DoEcUvc6xbkQOx65iHBhOKdqG8ilQHXZHHphjutW7kCK22OPq0okN+Bv1NGPUVwyth/ynhAEQb/E0S/XJQ8rIRn8aCDoOmAllG+nKpwwpMUt+XkIahBtnZNBKAEoSMZY79x5W1p49OoS9UL4uL7WWxnLtwxBMlXyshNjUj1VSsDT3hOVCuXBzOBIqvJ4xzRGScB/Rl1+tP6RkBqeENDfysGIHkb58c5kYU4VDV2lMkxzYDEaoFsqHrWVChR1vK54TnUIpe8FFaSrbXgsrZoPNLuqkC8NtQVWSKfnj4ahk+XeLTxM5NaHsocq2vOLgoQVnzig1J3A2U8oG7BjLFbvBQonDm4pPpI7lvowfWGcObUI5f3MYKFR4dg7DREPxdNvpBLrQet9eZIVJpMLTV8fhIA4uQXkbDe6rw2Xz+4IqVlJfPoUKVA773KJxOAzjArx/WYwDqhhT+8BQ3gw3xLb7VwnDJwWfYKzsx8UhN5dSfRKqoWVlnV8WPxQY0gy4f0CC3SEWEpo3QG0L+fb9YYeWsfZrQ4idZVAMNtHRl0u3GmJS4Q0xpLmiPqktSoraDVQ8Q4b78Ou1IMPL4RkrYkxzR5+l5Gn+oJKRmzuzMsMKgMWjrkiRc8I3XPdoISs3kyJfBodhtsXvGeaEgy8yNeCzVFeBuRUiVz0J1dASEbPka+rnBlMwP/woF4odQ7lutyEGiDMfpE9zQt63Je0uwegmDbKzL7/eVMwQg8Mr60By8OB8EiQC9sTOKYXyxcVGhphUeNKdTNMOPwQaLAMRjvj8ZjgMc4eHX1ziHIGKy2o+Za3oxjY7JjKGNccPOYONfjnPoJ5BbpDahd6yP+xQg3WfLkHnrnoHu9MlcpcDTPTl79vCDLcKL9PUiD6DG+QMHqiRmOryjSVGZKg5POM+ZS/2H8GZ7PYhr++CG3IWO19WYmM+AB9nE08gVZJMMTzwTMwIhrrI4l+WlIeHTeRstQg7MOYb9oMTGWpw+Fw//J0cSVRpT8mXP20FhyFX4aWJ7IEeD0AfhlgfLhZRZXtdvrzYGsFwd3jCytwTHZkQnjBUYceQ34xKhp3FDjeV2NPM5YhhQAAZzNG2mNYchQqQ4WZkvV814rQ4aGTq9EAoV+0KK4LhLtZ9upG5y1k7cKAuv1wfFsMODm+YM/qW0/aULx8XIyIy5CocvjpzYRtHYnouHIBhZ7HLlSXNjQOcjLzrMDgRDHuD9X9f4pzwCAvlwi1gRwBx+MzcUD3AfDl7RkQw/B1eoqSyPEtQDrCQ3yZOMBI87v6cVB8GHkBqu8R7nwqHUdBg80tKnAOESnVDKf1C+ffD4ERGADHVN0qglvIAHQr1tlLspbF8d12xIjL8UOGVOgg29DgyQ8swprcba0REhp44HHYPI0spP+rHjC0FOCYUJu8+ApWICGTYwWKbC4sfd3Z1mmVi+feOqCCC4SfGLP3aANjlMM5CLMFQvr3UGGnH0JcKrw1hUDiMzbOKvh2VtGMkeNzNmkop5RdUHMd5IFiAq45ABYgAMvRgZbPflfgAzmQJu2SqeiaUy7aCE8FIKKjkE4PAli2U5Ym7JOIRX763yApGxhk8txVTv8b8UkqJWOmulxOP5ZDfDDdCVNjn1hynV5Tlogj1gcPgMDoa2eSvJUwyCnuFKrFcuh3MCAHnPjNcjBjxLoOUskrbopqXQ/lGZWSUqPCckoaGkuNpwMGQXw0HGSEs9rozx2EB5hvLrppHvfswOIySIst/UsKQsE62Qk6E8o9NYUYKOLyzjf3Ix5ZpPn/KGBktLJ66MkVq47l9FhC8UseIAVb+ABPXHAGL0dJgs4uKbyrPOo/gV0S3tOrCEnuIrFAu3mbkgJGzSt1M7jIHSjs0BUrpra1rzpAeyumVkVHD4tmrY5qAQIDq/CCjPwYWo8ceV8TAyUnZCh4hLeaLd4AZOYys/R16nZyEthRKSQPMUl++4kRGDlR4dfTKyQilhIZSCnmQnqJ/GSrICHLgrTFqkxOHraiA1CM15OseDTeCGFn+vRLYhM6mx1FRE5QM5QfrisUI6vBK75vRBWckfXojKhEZPSz2vC4lNqK6oGufJFO49WBUghFUZPl59E1pB86xoD/eABYjqZNXtQLZkGblI/SIiXwVnIwoeMw1TDp3HX+DgwdMzDfsDgsZSYys//0S5wne5cFhFV/OcWIEI6k4vE0T5wf1xJGSJBnj8+AwmgoqPPmenDhXnAjnhlZQMugVD4EdUQCHrf9ZopJzwqu8iZOziPr8qRkjI4ux9islkErOLeTxstuNeZOSZAr3HAGHUVUwg2fFmEjqHDsgIyqXdLCC0usft4IdWQCL7a/JoY0D5jB5X0LlCq5Rl6zzh4yFjC5i3VmlRZKqnCucFo4voTLF+56OCqNshaNaIbFd5whvNYVCrb5KSV/+uhHsSGOx9QXZd+Ag2U5J4RIpcrJVToPFSCsWnyw109wh9bMkpnv2hRtt4HDsfSGwGW+mZtASG2xD9eXHS0VGHItt/q4hNZJLcLxeQFmXV8BixBXrPkqf0tBxA5Ro2YQaefMeMKMOKjx5RYgpkezNe+kGKJQlUq3L2U5k5LFmg1/nOqU0XMi/Qrzs4nkqHEbfCm8qdYqJZA997bcDC3EOqB2S3rAT7AjksNct9CmlgYK/aKATNZQvV0ZGIIPF55XWgLHgp26OWHdSTfwfWIzCDs9s+ZA4YAX1nPAY9MkpX7wdzCgkTrb6O1sxzTscFJ6DLvTlgzAYiYy17w1r0nwj+1c/o2oDkjHdtQ/sSARUOPC62veU2+s42jPnSplJ8NmxLl90IiOSMWudHVu95M5b1lFNujIPNW7snGK49QBYjMoOz7u/Ds0YEKwEMk9zhVIm4sdpr0Sy1q8sFxmZLB7y31j3Cy02UzVPWAkVm7BjYgp3PwMWo7IYY8/MaxoyJk+yzpVSlsChayemuvx0AzEjE1Dh0Pvr1AwbVnA61ux3+6XE2r8OFiO0kWXfySHPC8y35YkR0rV7wI1SsDj+vqhNsKXvoZKVtE4Pe2kHrinfrERGKiOb/y6nwdDXWHNipNYDx8BilBaxeHNI7BOPYuPRiz79fGOY0QoOj7g6R3ahHYgFX7PvOynJWK9+GQxERijAmJnPlkCONOpea87Af+0EIyMWHJ64MiVyNs1K1PC7OCp9PM2KiGC0Fqz361KT5Cw9fwLoQZH0ukfBQiCjFSxemVppwVgoZ84YI6PYTlelkBrzjF9Re0iQ9x8CBxGM2CLWfqrUOjf4klPSl3MWiWAElwoHrUhxIPQ7YDclyJVPgMVIZsyyc0ut0xczwpefLxEZyQCH5wZPcj5zKnou0OuLYRF0i23/nT3JAcjN8SXL73AyUJNesR3MiCaweHv2SecSR5CyLh+EkRENsNj+0hyog5AbIdkTgyndtj8sRneLt5SaHIjchIcQ1ZevVSKjnDzscg3kHOEUSvHuJ8FilDfmnawT2YD2iYyDtPDp22vBjHQWu12ZPHXgPIvuPwZWRjkR4z7JNWQT2hdrTiFffrKOGIz2Do+/K8SByF2dw1SmcN9xcBjxjVl+dql1INoPI6pSa/3+MmNkxBOHJ98TUiOqDdD0Bk+d9rp1NBxGfRFZ9t3im9KG7tRjw35ef7WumNEPFk9fmVIzqpo1q3bhiCO2jwzFZql1/1GwGANFlp5dfGOdO3F7xwPDsZOSdTp7sRgZA2DxhLsiB0B/2fKwcNmJTP6Wg2ExFopZ9LUSMvuQ23Xq5OgnGVyoDdSHTxoj4wEsnrAqal/7BxvGODixR4pX7waLMdGYRT8sYX5SPB9sQ9bl3TAYGy2ObgWSc85L1mwQ8ONUpEPQqx4OOz6ILPtZ8dqBjQygt9hkNdW1QAUjQAPS53fAyPgAiyesjOw8FxSgoUMsp67E52c0jPqfbWAwRoo1Xy71XGvKimo6OQDMkF2L+PJ6GIyVFQ5YwTBXHFrUHqSRMp1Jz6jXPHTcMMZ9vdQpkeTAWa+N6ggR10C4jGGPurwLBuOlOBxyVx1TmnhEPQ4GZ8jEBox62XawYwbEVp/TVoqJZEN5qhPHBEDpSK31LTAYOy32uCb41FzuuGhIFpmEHTTqv7eBjB9i8Ta/JvZLr9nSJ4hRy+MkeiTvXwEzlsgWv4s+JWqjuXscGv6N7SNBtRoZeP6WYjCGisMJ97eayj3fprdYybHgtMHKk2Axlli71ve1RbIJ7UnvUbEe8+pxIJCheoL0+tWlYsYTcXjGqjpqM6pNmcAVT4U1OO7kjg2RVEZevhcsxhRjZr5S1jSmvTgx+1ggYx3Ls/fGDmTt3wJrxhVx2P2GEHQgmHrO8wAF2SKeu+2to8b4t63gZGwxBu/RWtmQhjhlD/eeZiwDINv9SgxrXggrY8posf1/GXWASLPjZYJu1qguHJHggrC5U+5Toud5axuD8VXE4rX0JAcFKEbYzBkjqiBbYCjaGDuEePM+sCLjC2Bls4tzGChI0spFMH2c6EoB5GRf2IpvhBWMtxan0mtiL7lXdpNu5XIppUTIOmFcYnSmSsEmqCST1/OWiWDMFVn7F8VrT6raFYl/VdhH2RZu2RsGY6/F01f7RGV3uXvuQWC0EkGFlAEVbKNNKMk6f9gYjL9iZr5Z1pDaBzPoQiGkKjhOvipzk+gT0hUPwzgEhz1u9YmcjwzU5YxhvSPWaZRspTfBYBwWi/eWWkk2RqaHEe4K6g2kbizYhRr1b5uKjEUwsuW/s08k5wvqE4RkWHM8LMZkh1NCKyWSs6nOBprBIQEqgwQXSN67+PKtxcaMS8ZUZ5eW9qA5o6QKOAVoMabYMUiOsxFivGMfWIzNFg+/JoXUg2ZIAmGgKYrXe8aIIXYBSbbK22FlfJIKzwqt2EvXirpSdv11hJqSxVu0JJX0+Q/riWCMsnbmm6XVl+mCPfhRO0CJvGMHkonB33kwDMZpsdjl6ujTYCjbSgWnACF6tqU14Y0wMl7B4gWr68RmXKkouod0s6xEByb0JVOq08/WFsF4LUaWfyPV2r8pv38BHujl/Q17wWDcFoe9r4+xATWAMpgwvIlUe4GANmFKcU39VlgZuyAW7y++N+N54/7yO0pJIpuNXciUPP+4kcgYBiubX5Rj7s5d5Ji//YxSgJI83qIrmeKalU+FxTguFsfVQbt2FwVSfAjfWUohe2c+iiRX5zOMwTguYs3M2aXuC4IfEfk74dEk6dO/tsJ4BhGHXW5kUs7iPgiyr/gEumI9tbokT9D3kEypvv9wWIzlAhGLl5ZaZ89QUtWfMWx/czh7MEm29H9hMa6LGLP0nFIr++Ge3Yb3crmnzix/n+b1/A1FxjixeOjl2ZNNjRs+9Be6L26teiylcO9hsBjfRcTh8JUhDowPxV+A+81jdf5fGIxzEOPwHq3J+WV7w71mSGyEGvJfNpaxDiJiZd1fFE/OD0w84raygkkp3P90WIz3IqbCvren2IgOBCBsTSNjyDUpOZKbUF8+JlbGPjEWb80tUlW7U1UdEALAityOS5KNYsiVNhnynzcWg3FfRIysc16uSVXVnLWTDhagjCtzYLcZBJUGmeItB8Fi3BeIiMWOF0evHXPOmrN2HiSZKiXcX1PjWVrnN8DJ2AcREVPh+JYn23psywOCEwLmOLjBTO2J2Zf/W2rMhECMcZ8qNdkpN2eJ4LfPVHr35YKtYDApFION/laC9t4h57bcKxuyjniEPet4FQa9ZS84yKQAsNjvrhSUvah2aHTPCq7ZtXXEXPYZVx8Pi4miw6khpMFhDwdj6koM7xqXBbBK4NthZLIg1n611EpVdqfaUHClMm6J4C67Rz1llVB+usQIJowW219MT/aUG2bDaUryKZD0lt1gMWkUi8PvaaWkyu60ESIOTNSvlnVMZpshvQAWk0dxeI/WJJX9YowZ/JZZDtnOsXzbGUweRaxZ+welZmIPHWcjGDFUc5shzMiM5codMImAiMOO17JOJHtTba7pdhG3Q6ox5DyZVh0Hg8mEVDhujU+pD3zpxGPGCpJRP2AsJhMQsXhvaaU0aDBQqrlLxNwtS1Hr8qN1jZlMoM0sP6+sTokNaE90YcQ9IsDAGNGF9chQ/r4jLCaTIhBx2PrvbDXTvWJP6gG3yFJGAYSJbTTqJbuhkglFZ4s9rog1lQ1ZECrpzlCNbE8EDFiGMd58GBwmm+LwhNtDIDkXmEsaN7h3xGAdxrDiRDhMPC1OreuUSDbgUcJfI/OYheskv+p1sDL5EGe+UGoOC7eF5SwT/KdnrMEE1GLzC0o9aGx+gxi4UCi/3FQsZAIiDgfcoYEdeyAGIMlp3uK2SHY1NlATr94LDhNRkQonp07aB47Wco84sr2jHiOl1glwmJhavL94JpK9MON4iJi3EHDXywHEDdjy1E8oHzAOExRZ62elxUSyEQrm+SYDseAuwVY//y4/WC5mciIwePgVuW4ClWa+xzi4buMhj/z8+z8XPRQGE1WLA+9knVJvVWdk3MgeDZCpQol//vOvPeEwYZ3BcauCn2NSgC8LBwvEcu2BStWt4vDSEOccXyNmeiznxqLe+ERUql/FyWka0txQZn6L8JjHUlx9IiqrYWDMks9mP7f8GikT8s/F8i44US3rZL0fFz94CgKoePxrAhxipQ2HcvZSa1DTWjzskhJzTzn3xwFc8iUSJ+adpS9/2QoWk1kRqXDA7Zp6ydof57A4/q1wCxwJCo5ghag37w8HmcwAkArHrlF2ldubygMrmMH3xZSpKzFYIKX7jkMFweRGKrxKI3vRPi+c8Y3hnBjkfGR8BWZEJjkwlZxePPuQc87duAAFkank+X0QxxSJRgTPpBjfZp2Z6AAwZvE3S+hCc9aucy/jILt+TQSYmBAPwKkY87vhDCa9YmT9nxRPztJrA4IADupgBFCI+KdRKLHD1emNdKoyxXJ6ZQ0mwBYb/aB4kmws5y4kV1io4Mio+odBobRKM0Jm30DJFMqZi4zBRNhi05+XOvUlz3ZSSVVtpUaj1LGyCQtOkox1+dIyMZgICxy2+1tpMbEPeQCyB5sZDCBYtgGVoyRTXb6zrnGYGDvsc230iexDHk4GhUU6z1SXX24Gh4mxYAaPvzZ5VfaSJxLdIEkMYcINmVrl/O1QQSZGgFR42i0aOe+47GJsKKUQn+DAXVmXv+0Eh4myyAyOukuj9pi7H16GJdgqeBPW5cLd4DBhgszgeS2m7vI8wMIetsljuSfp88V7YgYTZzEV3l5iUs6Wex469tNIbhLKdQejwsRZBMZWHyohTa9uSl9uOgwVJtNiq4+UFJvLHQw2cFdQqUFXPBUVZDIFI/Z9MSV2yAsTSDKW+07ADCbXxuA1gXFe8oDj14RKBr33mahkggVxeEMKkQ3ZgCRjFnAjkGTQ+56LymCiLQbvKTHNG4YDajW3gs/3PgdOMOE2duZTJabccC9nzlcu9xxmJwTe/Uw4wcTbmEUfy0w6P6BCjqfcE2TU+05CZTABd2bmnZ7UWXRuzScEJ1qHRHT6rh8N+d6TUQkm4tbh9UmZs2Ztn3/I4HfE5wW96wQ4wSRcAOvwTk3M2nke4jvz80+59XDMCCbkIta595eU5g+S9ICjpOLb6Mvf5apMNbqx9iMlJmWbqnbSPGcghxW7DrMN6MvV81WZanVjzPs0R2WnOa/gDkwggxYZ+S4mX649WJWpZjcWp96ffUpkf/KA4Hp2vOKy7dWrb6mcNffBl2sOQqp+F4fDb6XvW9PugQyUtHmbyVI756y5Kfry731QqY6XCk+8kTUTB0xUTJg2cjRYJVa5GTL58vtd4VDTV3jSTalOOtDOD1iFS8Yt0v2Ieu62cJjYVzjkUtZsJqtqbkBhkDS0hlcMXImAvajJx8+ujwqTe6mw5z9LIJvoo2kMCqDgIa7AK0oJwYd6oHDWBqkx8oylMIBM7lDh4b8vXgfZ5R4wGVGPXX/FmprntFuzMbXeOwMrEEzyHbb6Q6mpJDlI4JF5HveQBOprIu9/tTEWIpjsO2z7h+JTYnv/RHAkhSLWP2Dt3xPK3c+GM5gCVtjq16WOA+EIzNyjhg2u28Wl8y1U+nLrkbBGZAoAh/XPLiH2L0tcUkMk271Gg9VXOeRNqCmUSw6DFUwJLZZ8uKZPiezLrC5yXSPJDl6SFOAE1yFT5M92RYXpoRW84FbWKZHsX9AEI9mOD0kWnvA2ZPBrPrMBLKaJ4vCUy9QnUueQ4Rr2rJOAZ5AxrHprBYPpolTY9x+lTuScMU6299hODyZ4KneV+6KBd74AsJg2isNOvyh10oEVPWAW3CG5cFSUs2rOuYuccx9Yp2uOhTWYPsBhw6+WmJQDoTgG3D7BFVqspV7HQTnVPlvuC3254ABYgUwdADgsfn9i1HkNcMRl4T5F1a40Z2081fnXu6ASCKaSxuCldYkDAcc0j5F2KmnO3eRGqJp8/srGcDK1gHE4/p4S5gR7/OnZQrvlrDpb1qy9k0oNjKctgROIQKYTEIfH3lRa5IBwRM8xKgsylgPslrvJvbFjXe59iTEOgqlmhT0vKCFyPjDLO2Q1XTfovciquU0biaFc9DgYg6mnxWZfVHom9ms7RXNosbYymz7DuPbOdp/Sl7aEFUxBLezLbtOaVM49vZFqgOIRb2CeQW2U7XW+/cUWFtNRA+zzm1AnkhwgnmEzVjpz2u5gQBslmVKd/nEIxGBaKhYbfXpNiMrOc0rxSgbLmEd+rpCboJIhhK9tBSOYolrYd7QYdJ4whbcROPFEY8NNKDVG/8GlsJiuWsHz79OWduBgkOYeLyN+HvmBnyIeyb1R2Yr3nCpiMW0ViyNvK3ViGhzqTFjDo+KcTTXWOKYN0pernw5jMH2VCnv/uawJTCQHBG5zarajwQE2jYJgH+1PDOWPj4IViExdAIeNv5h8i4nkoHCbU6Nisup9yDVO4TxgrHP58iZwgimtg33xbdqK84GxcryOBSzUbFe5hxjKzS82cJjSiIg1OPiissaTpHIg+B4FAuI+uRLDVjlrI1TWGr+8E4yVaQ1ExDhs/llqK1Gpc8xZNeX3vg5zQAjYS3P3syl9uf75FlYwzRUxDvL8a7WO7DwvKaqv+r3qY9jh+BW0K82zxMgf7Q6xmO4KIFaw6/eiDym1kQ3lnPvlb9rTEqcfDdAv99jJp1XvXAYrmPYKBOKw7gfuiy2mNp3HnBVO+XRQvYe2sy43PRMwmAoLxMGecHluBSaSzeR2FUPishJPcnqVWJfz94YxmBKLwBo86keprjWRbK7/E/AlUE+UVzlxrKY95OR1zVmbwAimxiIwFdZ6yz25lUhtTpEZOaDoN+BlqKReIoXynxMMLKbJIiJO8OR/lNqTZANdPsNL9LymVwyaxeY0UJ1Flb6s/sQ2MBZTZhGxFlt8/IHUSkwkG+MBPqzZ4T28iBA1t6SDdtAcY/nvUUBlZMokEBGpYE7+V6o9mXTwoAP6ND4IiqjmUY4t2baC5qxZa1396a1hnci0CYCIiBU87JP35TqR5IAxrN7mL6SWtzYoWoQO5GqNHFO58FiBMzKVAiAQC3vk33IdqMq5gzzFobe/rfKC7BKqdWl9fEsYB5laARADbPZJr61Eko3UCjDGj+8Lr4faHpCKPpX/HAM4A8F0Wyzcyf9krPsxWoHiVKzXJdWZW7m9u1SXuz+4FYyBCKbeVrDtR1eVOirZN6SrTsPlEPRMdu4pefKnhwBWMB03FnjKn0ry1H5rz/o+Ymc5JxoZ6+XZO5HB65UvXg5jMC0XMQYbvfXmUsfMAbF9my9g0prjqa7qLXIb6Xn3mTsADjI1A2AcsOc3vNb94iE8bOZqyslGjhtaTbW72vNPRzhYI5iyG4NFz7m0RK/KfnR/Rgc/TZBHupwYsJhqzllVNbMuqz+8KYyFiEzZIFawzUfuLXXKyqYGO8YGfAYTdmygqllVPcs/nwY4A5nCAWKBQ35R2FJlQ+IVb6Mli+RywsoWSu/L3WdsCTGQjtM3wFgsf81txQdtVn0OLJkXiL60vncIYAWCKb4Ddv+2Fh8aQbnCT5VlYsGW5aIv+VdHLYGxAsFUXyxmjvtjLnXKlEuDHfJw5mAjX8o/X7Q2xAoWADrBBi/5d6GHQrnFfiB8Ho04qwZfrn3DFoAVLAwUC2zxvrvK3/+U8l8ppdxFLk4Sj5FkameqtfX1XQFjsHBQLHDIz//9969/yn930CBF9MhPe0oxRt8K5aL/WQRrsLDQGqz/v///9+8f/5RSyhVTxXMx+NXeX/uhbSAGCw9D2PVD1+W4JmpPqpp1vM55ELSxnJtix5j8Ay1/xcceLXCChYjuYB71qTtK9DosNS6au2Iz7Tlr1o6DwPaU4prV8YYPPcqhsoKFicZZmMd85vYSAvM8J4KEJWvubjD7xg7KenVc8fX9BbYyRmRhgohxBtj3yytLjHl+AxQwKHOyX+yosdbWL49ZBOOsiAgmsrY81m6cxaLDf56KD/OcTRaJ7cl7LRe/bBOIM9JxMtMAC0REjDNY9ux/lOI983wGoN5hzLQvJBnrUMr1798ecDIrFjiKBTZ92V9jiYHz3FL2R1Odysq/vmEXwFmgExY+Ggds/LzftEoMVFWqct4Z1l8YJ+1Cu6WSZKxjue0bR28EGAtAsHDSOGCdo7/zQImhjeQ8huoP1GBpt6RS6VO57RMHLgKsFSy4tBZY8uQfrikhpMSO8xneReBIJqZYh3Lv5/YRwBkszDRWsPR/froieB87kPOX3Gz3R6KRyB3YnnztywM/fLyBGMHCTXHAhid87+7s1wSmNLIoIZxFZ0uhZr7tWyesB2sFCzutAzY84jv3l1h7MnHe4mYfQxS7IBl9reXqjx+2HHCChZ4idgZYfvhXblD6QOW8hAz7POIwOzXVXvPV79tRYCojWAAippqxcHu+8+91YZinLg7xlHAy+ZAf+NsbdgRsZUVEFoQY42Yc8NDX/C0WBuY8z423iE/ugpq8Z1n9i+dvBVgrnRd8QETEGGOrGWDLZ/18TVGfNM9Gzmt2JLg559yJyhBKufvrR64HzDiZfeEHICJGRMQ5YJ0jvnlbKdGn3IEd57E20c3dBJ9L/NcH956BWCezYyGoCGRW4wC334cuzUV9VOWsynmNGKmqMoRS7vrB87cBjDPS7cIQzC6AOAEe+vwfryg5hEQysft5xpoIZ83KELTE/37wgLUA6wQQCDoKFqKKdcDS/T95bSkMIZKJTCnNO2L7k3IesJw1hVDK/eedvCkgzggEC2CNE2Cnl//sVp+iDymlmFJK8wwflwcqMwYtq//74UOXAMYKFs6Kc8AGh7zjF7eV4lshxRhTSiTnEdt8cW4fCFKpDJ6F13795IcA4oxgYa2YSiCbPOWTl9SFdSuMXE57kUwxxFJW/fjVey4CnBUsuBXAVg7AQ44969I1sdWq6xjnFZiZ62bRBy3hstMOWQ5IVRkswAEgYqyzgNvhJedeszJHX4fE+QRkzkZ7UKlk9CGX1mXfeN7WgFhrpH1hDiAixllg3QNe8+2rWiWHGKlUVc4Pk7adqjIEFr32qy/YbRFgrQDAgh1ARAQQ5wRYZ9dTvnDx6lKCjyRHPm2eKXrPUm75wct3WwyYGYeO0nFhTrsIALEWQLXtyV+9iqXEEJLm0a2PWVP0qZRy509e/cglgKmcEem0wFcEAgEg1hnA7Xbqt6/zpaQQOE5QVRlDYCmta897zUHLAXHOCGSBUPdinAGW7fqss/7VKiWHGBNHEIpR2ZaCZynlvgs+d/LOawFwVrCAWdyMAWSLI973q3tLySmE1MZuA8AJdsXOqowxaimtq3/4lidtaQDjrMECZxHjKgNg3QPe/JPrWqXkWIcYU6fENApoc1QlO7FjijF4lrzm+l999MidlkvyTDdT87MAYqwVYO1HnnLGL6+uS0m+DiExxRQTRwHVBkhVKmdPZIrB17EUvedvn33JvusJIBluMmuKmlWqSgDZaM/nfOovd7HkFHztY0wkRwFt065JUtk5McXgfdBS1lz5nVc/eRsLwFXWqE1Tc7WpKgsAm+79km/88/Y1KfpWqw4pqSqHXvecPZFMIdR1q06a1tz0l888bfvlAKRyVrAwWwBAjLEGQLXVE17z+V9fdX8rMoUQqVRlB44UMXgfkub63st+/JEXHbCeAcQ5awQCkQVZXYpxlQWwdOuDn/fu7169qpRSGGNMbNfhz/aUYgxJSynh1r+f87b/edRGBoCrrAGky2YuAGLczCIngFln58Pf+a1/3Z1LKYUh+BgT2SEPIaoqGWMMPmkpJd9zxQ8/+Jx9N18GwFQzzogAMgsWfku7cVVVCQCz9eNOPf1HF93cKqUUxhBiJDXnnIcMUwzex6SllLji4h9/5mWP33ExAEg1U1kjAKTbBWBoExFjrKucBYD1tt37xLee+cvLb12ZSymZMcSYqOxEKgeCJAcuk2RKIYTIXErx99120XdPf9FBD1nXAhDnnDMCCEREsOBcBCIiAMTaygoA2HUetv+Jb//Czy57QEt7Zgwhxsh2ZTNUKkkqu+4XVUmlkimmGELS0jHc9pdvffTUp++zxWIDwFjnjAAQgQgWpgukHQIIADHWOWvRcZ2HH3rs6z//s//etirm0q4phRBSTIkdlVSlKpWqyi7TbOzEHtgxMcUYfO1DpJZSiobVK67+248++YKn7LXZDNrFOmdF0C4ARLBwXkSstc5ZAQC71ua7Pu1F7zjre7+/8PIb7tXSnpliijH6EGOMKcWUElOXMaaUEhPblZ1Te4wxBu9DjJHUXHIppcR7brzsL9//9Jufd+QBD9l4uQCAsc5ZI3gQoIixzjlBuyzdaJtdDzr2Fad9+Sd/vWJFKzKXzjkzxuC9D7X33gfvfe3bow8hxBBjCCHEGFMiNZdZmfzq2y//0w+/evrbXvy0fXbcdKmgo3HOWSN4kKGIcZWrnEHnRRtsvfNjHnvkM1/53k9+/Ud/uOCSq2+49a77Hmj5EGOMiVSmGGNKVM2ly8xQr155z+03XfWfv/7ye185492vOOXwg/fcYct1F6Gzsa6qnLMGD2YUY4y1VeUsZreLlq2zyfaP2O/xR538ole87YOnf+ZzX/r6/33rvB9877zvff8HP/rZL3/z2z+cf/4ffvOz7//f587437e99sXPOf7pj9t3563WXbaksphVrKucc84YCAAB5EEMIgCk3VjrqpmqqirnDLo21eKly9deb8NNNtlk080233zLrbfZbrvtt91my03WW2rRvbHOVdVMNVNZa4wBIBC0Cx4E2aF7Y61zM+2LZqrKucpaazqKGGvEGBEjxjpXVTMzVTVTVVXlrBUjPUPaHhzZ26xGxBhjbNfGWuesdc4564yRdkAgIqa9gQdRNtcuYmRgjfSOB1U2NYAQdNcrIHiQ5VwRSF8ED9YUdBQ0ARGBYDY0K3gQqkDw//u/+P//93/xf/F/8X/xf/F/8X/x/1lWUDgg5jMCABAJBZ0BKoQDhAM+PRyLRCIhoqSpeWnwkAeJaG7cn7aPeawKis/0svZ8kmrfAGa9uV9DlWbSeJDTd8oHm28H2M3xOZ5NqqnxfaB7h/sjHanB/Cf2v+q/9Tv/upeG/v/+T/1H9q/df5T6r/Yf7P/h/9J/cv3A+OH+2/wP5meXfPn/Q/v/+Y/az3lfMP1z/kf3n/Pftv8yv8v/zf8N/i/g5+ff+R/gf8p//v9x9gX8h/o3/I/u/+f/bX6P/67/5f7D3b/4f/df+v/Sf8L/6/IX+sf5n/5/6z/d/+v/yfTz/qv/p/p/3/+Vf9n/0v/1/1H+0+Qb+i/4//2/6T/Z////ufWb/1//1/v/gz/0P/M//f/E/7XyF/0v/Qf/P/U/7H4ef+V/+v+H/yf/3/1Psz/qn+z//X+4/6P/8/7P2I/0f/Ef/D/Nf7X///9j6AP/P/+//F7gH/l/+3/z+Fn+Afu/7R/hv65/jT+yfzD+Mfx/+F/v/7Lf4P/6euv4z9K/bP71/lf81/a//l/rfso/GP8X8yfaf6l/S/9H/Repv8a+2f4H+3f5D/Z/3n9wvm//Zf5r9yP836p/mf8R/s/8j+4/+c/cz7BfxX+Uf3f+0/5H/V/3f9yvrP+j/4X+b/ynkGbV/ov+B/qf3a/f/6CPZX6D/jv7f/lv+N/hP3q9sf+2/xv72f4v4V/Y/8B/q/8N+7P+K///4A/zj+l/5L+5/5P/n/3z///+38Q/0v/T/0n7s+jD+B/3v/Q/1P5z/YD/Kv65/wP7//pP/r/q///9rn8t/1P8n/n//h/uP///8vjF+Y/3//n/47/Rf/D/Rf///5/oP/JP6Z/qf7j/mP/L/k////7/vG/8n57fRX9u//r+f/0mfsZ/2f2v/7/7/s1Mo2UbKNlGyjZRso2UbKNlGyhN0UtTO9yO5HcjuR3I7kdyO5HcjuR3I7kdyO5HcjuR3I7kdWj0jHqatNWmrTVpq01aatNWmrTVpq01aatNRNlsW2U5gNIHHv330sCr+SR/yNbFAXe5P39tEr7sLpF/BXH5Xdj9JMVsGom6+wD8+5rcMruGAU9bKciSMjYhsQ2IbENiGxDYhsQ2IbENiGxDYfEanO9u6P2Tef/CIDt/5qsaBICafeQL7zrblRdlmV+808/DO7A6k+w3lxcR7NTM4G26RGBDPirdPY2tFi5NOohQm4WrmKvp5jURYVrdoCH8LsKQHrx/w7zFdwCe4fVI1vfjTxp408aeNPGnjTxp408Y1Ko3WkFKbi0p1///sC9r6/1jH/N/D9Xw5f99v6exqw+YGbiFlhjvHeIE0ExKnC7oLGmENhannS4p6X5umhm1N2Jc6FPQEwWstFAJPXUhDBku8zcPzAQrssf4PMoc4zcKLttNgJoWQzeH9lgoKlSXEFRmnZJaC/13N15/AI0hMUXdWne8iwGw0QFo6E+dQwgInOBFw/408aeNPGnjTxp408aeNPGl972mvrlWie9/qZhO9dP9u/49R8tBkPf/+BR//iApB/T6C/MxAUw8+kT779s+IP30ABuWlQOgcwf6xxAJ0ShJCpI4L8Qi0GH6Eu4TDFTu1zv9Yvf2mmxmGaM0SsJ/YEwV68GewEuG82HQGp3Ka1FUfDXks6kuHe/TDRgC31i5Zm3D+N9cslKp4wzqen5UiKzSA3SOIQ31gbPnYdcDTYH2rJHjXFLTxp408aeNPGnjTxp408Y1KYoQNx36Nv82fzq7cJWwCsGYNuKa/SJril/30wtC+1/a6++Ndn8iOBt/ncMXWEDENT/M31bBjnKWs40tvWt2PMyyQZ+e987MdFoNEHoTuCdW4cGLncL1d1siovHa3tRY/tEHijV8V6bGOa2KrFaNTQvNdWTkY4MbTcyBv6T88BI9cFnK3YvjxwXm4+Oc5IivnUcmVpJLgT9aMtuFOnvjQv2nCx/2N/UOHhREZkDLf7P6g1C7s9rChlKrmGZg8weYPMHmDzB5g6kO2g8YFXTaP2zrG0bcx7D3gRrIr/xI6vOD2tTI+Tv0jBiV9LvyBI7AavDLT4vIAW8v4WaN8SyNsnf7Funk1X+974arD4QDu95949H8a3lFNhY6U+hjRFeZSR1yOSToMrl8it6HrYriGPqJaWkBfKKyAaYQkgOXmTF+VgaOuCnzOO5DpBvkigAXJ5E6065gD8gxfmvL/cBk4nAkrAXbxahsWEQFjdM8Q4QeMYsiRzqOYNqePjw/Yn0yjZRso2UbKNlGyjPotpkCfP2W1A81A1l1aeAQMPXaXpg+WvNDDEZcNP/83mKlpy2aSG0bfPWv9E0z/8CWf/KC/9zyxj4acfLVOj6R0hPeUTTiHW1obucds8d6bJ2+hHMvjykeaUeeYhAS+7cUJu1uuf/2bZTAw1AhuTRWIXJvu4rATmgShKGT4mY2r4//mvn7e8JC+jjalot7qUayCTpIIRQucCaIv37+ADN+/Lfx0iuZS+dSU0x8Kj6wRMxGZhmYPMHmDzB5g8wDC8Fn1qkqf7fwxgtR01dr+UxxjXV5HQHqMy2YbKfQzRYJSsLJVYY7dGVQMf2/g2/IWf96yW9Ix/6wf8Q07t/gLJuftSA/eD17N5OkY50wQM/SIJRH/nAlMHP93aCVdhE7tXLfKRaJ/JCGfDtBuPcoNStZBhURBLsJ70uVeCTKuY5Yuw9Seqq38KEfNcSiIrqPtvAik8SBvYfMsrN44Z2sQ2IbENiGxDYhh54ZShMKHyOrO8dZccPL/C1Q/++spemwcuBgBM/qKhXPyKvfi6w1dWsRpIN8yU5LgQN6lTwyw9IEA+S7C+GEyJssbvnyeuNKP0+omJxgQDxc1mJdCD7YTGIZHrOAI+hQonktnGHa7Jzu6K+Ne3UmGFwcEpY9LeEUNYpkbTjc85UMdYoKW/2lRbg5SY21JDiln8XTA7W8c0+TYNZiqQ1anHjCiDA9EYynpXqYDiPEGPklfjKFSJlSCZuws8a3vxp408ad5d9KvsyoPTz0b1hckfPgpjizpScCq0/Mn40HtfkCcqm8gpCyxA/1JooqWXAMbITnvIjQFKVEkcwig4NPdOEMHEyJ+OyaSZIucCJpKTVNBz16frdYmD8gvxqo+HSbDT4csJhw1OKplI8U26E9VqODqMKYFRPU5k7nJcfH9zJuExWr9VidFs0s28C1jSsSnOc6FS9av95fbSlSU2wZagOSZp9pp3crzeQ6R5WEH51wo8t2E0TBCbBclJ0e/QDWG/lvG++YPMHmDzA2IGu4OBHtGof2MLyjIm/LKPV5HicVxUs4cxY/Eieiz22xjO82doxPlN0UHMsHY9e1T+zNwxW0hh9lDIaI3pnfnUPxB63C/vYYnOc6rnkGAqQAU7mrfX1dGu5NjJwE0+1jfOgLHgNkL68D5ZIAkMxXluVATiwbGMaW2Tw8/MPNJB2khzmJVf+l6rbkuvugHKMDnf4sCAY0w+SSLKOJNsSrw1unaMaagbUOocTzMtwUp+jFOURTFkxHFTe//c2F56b5g8weYPMDBaHNzaSrBUMV1jlqoXCf1/c3IJpTVrmtqZUkeW6lT6JafpPcfn9kMwsxsWsB1REnV4Xz9Aig0nRHTGx2KUcrt54ORtB+zPSLjLDssn7Toprxj3dA4n9pXhLHugaPgBGcAlE8auWUJNm63B8+y4lrpLYoTEPoTFjD9p8ol7icWGBje2dwVcT0mTy0Caa1NQfzQpBWSCiboWECs5V2g5e/INSuSX4x3WAeYVn2HAmVp0dr8fWdS4eGbzyztCvqMHHlh0qVfGixu2jiNiGxDYhsPIquHK7NtQPqeU5Dks00iH1QlU2iLbACAHv40aKoKJpN2Au+hQVu30r/UPeunQptIMWVEYbsGQk8hBUeKscjDuhyr7KuMeBG/8Z7NsEtNhao67nZwROuT2rb0XiUfbyy+r+YOootoMnTb1qVb+vx6A3U4dyFxMN6FUq/wL8kz0JT7fD+4qKZjNtj+O0/gV+ZZWVTQEGjxmNqIcljGEj4p5xdTT6LNaHeggRSmEGqL9CNaXffrlmfxrgPwNp408aeNMs4LB9MdcTGeoaznE2KNV5Djn8+Ko6m3kAf5dM4Yv+qy7xxJe48nL2YAz/79jZSGJDh81lWR2CgDPA4FfBE0KjS89pi/Zlg/xJT1yVJT3k4HUv2WL3FA68qDJC4Tp2pIBPupDMEMiObFcaCDzdvi/EBIGJNZsV4K4nm6Dd8vn2RZ5oVsH/lB02xgukNc3dHPhY78Gl15krHyFR1NSiea7lt/LoFOtn98weYOg4qphJDUYepmMEO1y+5WceyqEWJ/lt0y5qJGycygwrEbkIONgx2wni37fXaYVSMbXJCXXVXi/TL3+gn95qaYRT6UvFvuqUpRlgW71MCTapXDVXsD5jpdMJMjwCN+jx2HY4zu/yqlzeKRxI05wnmaNi8kYgYRpugmckjfSCyhxSjE4oyX6RHlbCJM3hmQF3tUYLTGAV0YhPmJFWFhVPZ1EhdFVzvs2MljQZdHk32WrwytMo2UItVfng4A2ybz4zFN0mjTF/RHGkCdD7kRp8FpdumevQYkODS9l6Olg7vqsrxGwM7jnhEnGTh5uqs2VKX4K42e59vkqE5pwmy7yOfvp/7aASO6H/9n3UQhCnZyWqEZYd8wLzuCMMvvU8B/Gc+NzZqAUVKsa6UzH4jXbmevC6kx1+XyF9DybxbBzcOVG+dKE7LZ26B3wgWAgwM7e1DXdd/cm/EfmpWFQ/6WFjbq1arPoVz11jWwHjW9+NL5mO8JW0yePN4Ml/XjYZVbDpJw+/Ko9pjAd3h+ZO0FL/pQMwcx5/vXu2Ten5uQT+vV1Ncr+NSUiLwPuOEPAgq2/p2irB/6XS9NokQ+aiMOoHxLtOfbEv+cuKcfTz8654z5POkYJDViq/QDmp7/YqDA+opwWl9XKB1Gw+tq4sz6jiNMNkSg5huyCbqGBK8vnhP8zj/FAbSjFIR3RbmBcUvH1k8XFdIGic33yf0r4o8/6Iezny7JwW234If435dc+4+6iamE1iYHnPCj9pZY/0bRMtp3TitSmHHXKY0OYJLOueyTn+9cQNxt+z+RmHiZ2WNNVcCu0ENyUGoOFGaLjTftqPBHJM76U4Z7kV7lyWg8F2O5u2HoKWcggw8MV5+UXqRzTQmOPAxC611QsxLCp7pZ7LE/1oTdyIrc6zKMP4oso7EKPQAWhm7frVF9rGCPCiVD6Kvfe3A/Wa33wSws/+6LD4t3VQ1iGxDIziCrnJeylUDoL+3cA7OpnAuqPo5+z3PMmLmVv7ixp2osiox8gqa8FrKTXpfyH+EIa7E5I3/3K6gkmrhq6VEJeHANXD/XdDzoG+XV/jK/HLcIdk4Xgmp3sVICJ9biWZKgWDGqFH64ux6aBNqQaTMmnEGG0qeSbeOw8v/VST4P3BHR9ZPTXd9/z3MM7K4gygaGTK5asq/G0fmL8qlE31kE9UjDlTSvJbOM4btq+KgWt/98yTIsdDK0nYQVSIUd3rUCIfKtpxjUbjYq1YzF90/ccrPGt7v7OOhOVadCDYWkOe0+7LArTMvgF9+8e6WOkjcuUrUMJJCWpKAPRLpSm0ACJa6gd6LDtDdqhCRztPGPJ1y4QBrOzTfpqr1V17+2NgLuJJKlKGyoHKxe4v+/rWKxJW5YSONCtipx1HMB4bkPUeQ7oGN2A91tTMeO2a0Toyq58S3+W34Ww74flsdmdRBaG2uhE5yNdILR+xJcXXKYQUuERVay/8LN0bin/2D2Ene0vMfYqlaikBP11ZIzMweU1OxCFdCWa/GkmBXpAFqXe+hyyuIVgU1LTdBKRhn3JzsWmsQvq5vxJLhT3luQzTKunPQhyYOAb6Jwkgt6d4lauVYxePU+htLZ/AmuxBfHyr58835Dt/d5KiTIL9ZnUUo5Z3yxyjXeHYySFOmIeECMXwhBd/XyxEqmE9kFt3dtchhN5FM/S1qpXKT2YMFLZP6GOGWqlw+pSOt3NAS23TLMWRFeURd5T9B2GxAwx2cnSwNmtOSLvh3I7g3/1+/2JOWjxp7M/lyl2NxbeCrxZtMLG8G3VZnrc7F8lyUtp07ZOCGwsBKar1snue19DtPeMHN1/ZQ4v5CRVgV3oqUZ/VBf6UZ/m9nICtEVZjN2+lhc1k67HzJlcmj21q7bX37mG65HOQy1PDicWOjE6oHvqJl91gbQfbg+w6S1NPLueLRmtPEoRlPJ3Lk4VE/15s+LS4EMoIrmCKTnOggbv3rMH2o9xwRPiiIfzMWawb4+adY8weYHZqjRAfcH8/+JZuVyDavLbt89JD4xqUp88FbostHiUyKGM+K9hthizaFCcN4pYdDo/Y98WZuza3Ay+9iK/ngyYZ8nWyX0g6FRdpm6n2/d3kX33qa3V5/wEcKdKCzCcSL8es52+PnapTh5KAEykdMJnzW4h8/KKqaaKbFvErwL+R7I2b7DXt/fOkNRFzwAGkpdmlDkkpFhKOW24MaAP340yzlFoUtXMTrMGR5AzHkwmOX2r76qA//M/37LJ9omggc0DTw/OKLZEFsIRx1lzBLOlDjBLYEktkwDQZ9g2CxTos0C+kFfswxgc4pvvScdi30janNplchkcHGznF646qTq8rq5uxrsubS63Gp1Tb/tFRBCYHUhUbcZMEIOwq4apUlZHNqwSlWoTaGvpb5cxHqW92vtOn8btQNyNiGPPOtNH691bjYcRpDMod6fe3QaNvTTXrq7rH85dQoaq1Qe2QT4CgANjUs248u9J34Odbny/F6Ex2gRy5/BWMk61bvqBpWJzsb6QhZTcpEXKSLlcmFI+UiUxeZzgb6EAOoKPGDCiWRwrRfsrRDSOiUr764qL959swTYBufFaJk2W5b8vydvmDrx08bhsMWaX9cU5cWGQ7Siy28Mx1j6RuM6M/JAsvpCXmcqYxZmPo/WQg83liS8L9an2o/jgDAFE0qRNUe+vdlzKg+IRkCtPqur1MJgjRKRFyki8lIdJMg2B92LRp+KQseWtzlAPikroh6E9EABWx23DMSrSB4Nr2hfeSqZtg+OV/jlzMwdglM3He+oJ8Z9Z+EFVeWVjfIJhDA7uKz3Ma5+38YdEr+3P+Zp94IRO9z0pPNvlBBo+kbVsPSxXp6+5GzbbUaOXCQ07WG5w9rBEnG8buE4ZtDwyFKSI/diYvnyM8Z4LMhJvZVW5AhSm5+4YHFSJ9mmAXOg1E0pAZQ7iIfMz9QlYheuPEMedimOYI7u2xJWTKrbLzw4L64zJ7K8/Vwy/cS7B7arV0bh+wsdiLA9hAlEgWL0HmliCsZx71t52Gjf2fnijkjEG6KnzqkJ8UtwN4OND+GxaTlP24Rojv1KjtEfc07VwZXNNNegTTyEtKnY+QSrrZ18rABFNbdnQ1jqELDLnbTQX7M4ZICZtegpHLDkcGnCv7fLlT7kki0rKuquXz340yQjp+9zZi4EtXSel40Q9e1SrPVAigqmqy5u3FZSgBSwhgoLzCnhK3LWiKlQyBJtdFymYJFMc+alLBiVHsYa/ho4p+VtYoApdJrnlpxeQUoGYyYK1RyJelM8tSrXhwwZLLXr2klnVTKmA/tFsNI5USInS8e9MpVVfug1TbMLcHPA1NLjhfnJB5HIHFdbQ6bXdphT7o+YD3F4YBaz/+5s+ui+Wr47K2DKBFWTjj0ZrjqevQ4IEhjdZhgWPiuoisX6VUrdpqLx1IB4D50dScj4lWbLy08ZLgK/ISDZRsoHDbKoANNyry5TPfVowrZu9PvxFbVn+xeCtuxsMCl6OiALXZ5jd1Ps8fhOPW86/7Fc9HK2a4PMgFSEwyC0kktSIoAu5QVQk93DeuOj50K3/rLWhYKEn20GkZ2xIR66+LIwI21RhudWhrRUboNboi7btbgbNcYxFgH24o8Bv2+qlXMWwDcKSH/7MtOYQRVDJp4FiuILf6iC3zdr59vZkheZbbtIkcFkfx3ElW65L+Ss0mgGvqPYMhEHwAo8Nz1YlxX5ifyB1uP8IVUsGkKF1xnhGknfATcHKDGZ4fv2T3DyqnxEAP66wBebdffMHlKYBgXKe3SLWjNKmv0NGqTomY2J3h46hz74ve7nzXO9YF+J9IiQ1sz5Y7p51bqNOC4VWW6uO3GYLXbzmGJiuTrhYdFSMOpiNj00r12ofR6GgqHT8L1yMsFLoSWsIEVyRMWH4GbCjwPisg8gF7DM/DIkbRa4WjCXgVzednUEtaEe38adqgQb12dV3JuTjUayXM4Y3NGdu9atp1vQJccdbWrJOqr0d6h4do50rlikdjFGHcY8VEBn6fOKWZ7gjzAHNZ18Pqf/8XUe6jgOIy2Ru0R9hj5ijatkJg/vAmPdseqF6Ocl5cJJ9ugp5Z55AnBgVpoWHuIbXO9neo76dtb34wuGZ+JTHgyzrnY1+zb0NeK32/MtumUPVH0bTO01dVZoeWcvB7ue9MMIok4svK/lQO+lWQm30fMi53arbRxDrzb7I8o/seq5BdP103gFPOL8aRDvriX5iKynpFohg4fiumVO6u/xf86a9lBb7mVam4A1FZxbx8q91RFKZB+if4GQR8g/8cyIjbM8cOd2h4P6erC0Tu2f3eFC0x1rb0DbU3MW3wJHUWIMeyeaKpXFJt5eFrOACXdFMFdWL5CM4ZRsO9eS/FwApWpojpNjWslKeptbvmDyqgvwbxSrLQnA8QrIrtQX2CRGH2irLns9Ci/kAYJZGhQ/WCkVljyPOA/MRg1miiAIQl4y0iXQ6wfE7mwYNhx2pudC/rovOO1bjw4mzzNcdgSUPx5xHCfYWv6UQtSYXe6Af7zTcST/wT7gHKqIdCpb12/aV3i8HfWJKPA0knaYK//9I/4hBYLGP2qfysx/NM+ndUc2C58Lhk0BBWHJRnBhtCjlrI5oWr/m4hUoVHQLdZtkAHmDzA+Em7VfYDv9mNM7JWqP33qpLXy75e1IgApEs7Wkt02Y0QY98cm6N3dSi/y2LZwpg7VWpkDUelxbl0soHS8eChcfoIeOOTS9hjRIHgULLDsnbsWviV+As5+uX0+xiM4OEAtY/Gx9Pe0CquQuRJl4AT88lMtUAPPGAv3IBxZlOyTacO9sA2Zw5qLa3+Fbr05/nYbiOYD5RuNeC4a/Ts0I72Xm66P/84litcUq7F2GWmGf63lvRA/Zs4nkjFfmEaJynmYtO1bSWbvspvRiPPpcu2AlvyHHx8NgEg2rnWnjTxpew0eZyqYgLs771WAGxCBHdDmMqjBFY1SCTSa0D0/yTgb5M80TyfKV7VuIDGpShB39EVEcAJ8/k3i6pBt/uLOjKFB4jI2LB0E2qiSPwtq591cV2t9KO87/nQ2b9nZjXcfgvCTuFPXYjqw3AdqzMQFkRLIXP+sTmUaeVScTElo9dE16n2aU/lHWcSJHPfRLfElZuudOrow1SqrbXdUCVhFPqy2Yr8pk81aoxCYAM5Sgi0qsE9mo4HUxZEU1Rs6/3BwIECVffB9+OD0AyFAtH6FKRuK/2yZShaZ0DMXoDxDYhr5K5A7k8/QeD5nXXXCty4w0cZnyScKXuwYpZFgZ1+EydER8svQvxHl5NQp0u3/n7L0LRaXxA9rbKOGMTEd6xYRfvD8UtdIUXLtOyU00DH3Oe79AIUU3Xj+pO0jijj7TyRDorb1JaY0wqlrGAzGHALA0QSNqriyElliB2xBxIXoQ/xFK0LzkHIt9izRuFHbxa/mY2oI9Z9eFiYPSfiE1RE+sGvq7NZ+upW23RMApYRvDcjKAaP14Yfjb4blP1/CkAietAXdEB1CMWiwDSeff8n0KaTcLEm7vB/nt+49JFYhsQ2H7cEwBqJ7Oa9CvL4QxT2IMZyOOpzaaA8c9ZymgDEWn974+VlBSU3+uCyDN5fml/ZRYfgq0U/jD+vuMIXKoZR2//Mg5ofthZ2T6CHAD/h3Zaot9Kd0ihAifTdQuw6gVvfXYqAKb87KaXEtq6cc3wlt6cSM6bSyPgL6C/yWcStLrq22UC9qJRXuxGrDj+qHK/vgvGoWinkmkJ33JIn0vfP1SKPVCJyj6+0q8W9OSUmt+CEm8SoqhwovIQ18luzM2QFznxBz6cnm9DP3EAPGZkugqzJFB9QKH/Zrz3h/ifHvkFCz9LOH4tov5fTVNlGyjZRsaH6NvB4V/OJD+e5eTj65M6/XLPfe75EOZi+AaoYF9dcY03o07bSGicxf3T/GIlmu2nI7lyf8E8y/GCL+4ahsdPnqCdqqBJn4KJD/NuCg3X9P9GNW/8KxxXte3V8t/iJ5NVCoHSyVie/aPC0BHSqTauKH1LukVH9bi1dTdfDR6REBT3XGwOEVMCP8M+FB2mlisWU9Nf9j50iwZOiynKRA2IkKVRDzbFAQwmDgaDjOD/y3BgNTn8Kfq7rGq3PTyoKUFQgaSfvcLWdTxu9K2xfxdY1K6IBzGgWlgJOqeuVLaGPKMUtmyxxDFf0wfgFbu9aI8Q2IbEMg9KsjWJbZv0RlBlgpzjf0PPhxgP2AIm8LX22x+qKDdRsne8xFgvyACxQFvAaQ54vERx12KAzDa4h2gCXjA2YPlka+BpCL//2dZgd8j2oV5GfLFuNpMy5NE1+SSzdFxOm0h101yDo8YPixQPLsFR+mJ6bg0J7SviomBoVxCbM0uuBvvhAomf55iRl2XRxpWIHrDhi5Jj+Ir4Xa2X63og165l7f30OnKZozWLlszlV5OT/iYB/uAbYdaSExllUisoiBk0LPHWm0VqHJ8P4aevjIzV5Vzfc1bomJf07ni02OPd8weYPMHlb18/gIgG53Yu1V7Y07DT+URZ+lk02n9LMLQkx6pfHMvVQLsYV+vAvtWJ0k/jMhGv4YJCIjKxzI3Ouqmys+V77oGhXU03yT1+GvrQrraIipMQLeTz4+RjdIrYMQkZasyTDNs4rRNAHUEFrRd7IP3mb8UOuEUqEAIGCwWqaL1iRhzeznoDc/87wV/8ChdfOQLf//PdgqCxTtzWvROWUyXqXIOP9V3W5YbcRBHF/R5XgLBpBYwAQNG7govUmyOZg8weYPMI3UW+LdhdTF5E00TZ3dw4npfVqXgofItgbT3gckGixO6G9bGiC5vGbfmeqKTiQKw4oY4VlZDs3bMGWm0zZNuS9+YejDxEq0gtCl9zlVGlEsp8NXdlxwDu1iw8dP/Y1WLKoZ7cmOJCKQT1DiC21UvN1cQqAEj9mbSMj8dywXHwBr228/ZpV9kjGh1K4I9U6Cu3CUZ18/5JuxQ8Ae9S9gZQKU7R3afrJ+9YCDgGJ9gqnD4RBifxIdYxj855uAq/aUU0+4qkJMORu9rn5EeNPGnjTxp3yw0grQfYTsqFfZRANwv3SMJqTy5xO1/8cjw3WJF2CzzOcm33laf9sUwpP7XC/gJTbaT8WZ5ewENcP/z0ifb8yNf14qOOkcpbCTCQWvpyLCWcvwNq0LznDrHogCpsfCdlgUY8HD2GbRVVqfeyXSg4V+8jt2FJabDReLxbLbJTuKXY7Y8n8m6yOG6QhE7lTFvj4Xas36RQY/FGYWwYVb86nuPGbFppyPJOq1DKZFieIt7IgyHOwkjzTgpci1ltyO5HcjuR3I7h3SGQmcW9+r7ALFmj2e+z7Ru47PpoiUh8m143MJKxtYKYTG19HEApuVBNUk13c21beBdsdDcRQBIN/T8/V5rSDmdPNFdJhBo3rY/opv7Qn3Y4nHjbKH2b+aP+kMGU1acF1k4x0bCYi3keQrTU9t4p2inyGFHI39+h9QJPg6AuPmTHh2OmIscZhKJakDqedqZODYJwcb0Zxu+YknzHLA/XpAIR7dVFZAFhdf5vLcoZBLE2IrV2iU50TT12zCbr0ODw81qJUkiOb1w1R4bjcI0sOKjukUi38DaqX+7bDPi6z0HAg2Gt+NPGnjTxp408ZCe7DFMno6rcWv7VAE76mg5DyhZbybvqnYczGIsvjscHmiKbsZhe9muh//v82KVFSTfUWnui1nhAicQa2xCYJhRSMMJTkNglqk8tC+kLyuL4AvFBOXpvdO3qpf/ZnutT54lz9ml/J5zQTPGx/dEB8ZHbWNFaHiFCPYfOPN1/ypP2RWvvJILPxeuRpTnNu2Pc6P+VyFpbWII03S9srAvWEC3YUvbXVqmdQIAZbSna06/9bdSMBw8Q2IbENiGxDYhr5Pcpszx0BM6A1XqQagj1ciTw1/b+l1tdfq499AhPck/Sq5MsMCRwr/v+9IiKJ3aszD6nOwxXRHkU0FtIpTrl6csF05CTaKj490IdPl6mj5OB/91ePKsa/8/z/2P9bxsrVJ2/3+3bWws+9egXVF0Vjclvm+yDTMHGAlCRa1ZXj/A+yLvc1MAZR8NZ+VcT9ImWULW9+NPGnjTxp408aZsnrG3hZxdBJ+7qG+9ssAWo2XC50A/rmX7b7bpB6T449o/FEzU20GjiGwU8gFA1IsitPINHmIV9WV5W9osdeIjfXcAEuYqWQ+s+fbcHxU61H/u7nDZf4tmz3WVq28dxuHZck84bf6TJGJGl/yL4f/5Pr/+09PxlVVvTzzfhFIqLSntdbCkGlrDMTrFgE7JbLRwcnML7ATHMxGff3fBs/XMXd+Z3vjeK0yjZRso2UbKNlGyjSVUdssnJYyDKz+BxYkjON8zxTBOo5BsMuW0lNvDGLHNrT83M+8OO9tmrJqiQ1fDjwtNC+sJZiCA/YGirVHS+wvmkUu+e2Zf3s7D2q6b9ZzD4aKdzBbf2ycL6TXD/G1LjhOoB4W1WzrfFQArxI6qIoBQg0xmhAuDYwr9V1u9f22YxPkdhoEB3sZiEsDuRmNgEivl6BI464sb+guxsPjLbLpS1uwe1G5KJfLAukJ2njTxp408aeNPGnjTxlA0rknhUHMn+zlQxibs6+6Bb83KuaZUg0nnp+eMvn4dxfQuxputpyj+ULuI0Bh5hLH5RlR5gOak/jJtj3NtAprKspi+I1m8if3CFXh8g7cfpDX+qpzqrb46gTWQwT9fSeXH95z24jBelsaZ52cXPEboIk4VlNkS7FRKwl0TzF4mRQsCu7YwObELH4lOOkWrpja/9c4//8tXlt2YeUfflM36sj+asp/42Zg8weYPMHmDzB5g8weYPK3dKfTg9P5GgXoq4edtVaMCeQXbQ3AxQwG69/V4LlUt/yFg7oMDjNbrEPxrLaTzdVJAYrcH+L/GegrXmyj0eWnoXciWFIy0BszosLXUtHMfj9fxMTNbF1zYEB8ZrRs85rGulbU3hvVZAtpjXJd6/xEdB//6HB+e/+lN+r8bf/vBSC+R7tKkkO41sZ4hsQ2IbENiGxDYhsQ2IbEN1QBfWIraXDtZdjcSWCpbgAFsDYweF+IKCNbC504/iCstwgzLQHMau8wJtuZraMJPXasNX56r3efoQh9qfQOAgLNtsra7oRk2in98EIOwAbL4svPIjXy1+7+yyR91eWDQ/r9cZ9yWCnEfZ8sCOSeonjTxp408aeNPGnjTxp408aeNPGvVPcGhGsJq6vBE4b1MztFo/dJXDh7Y5V+mH9BSF6TqWNIVLeyNYrZln2TKwfrlRc/iJtSjKM22U6qwi4bdfuiWf+fJ/eq8z3408aeNPGnjTxp408aeNPGnjTxp416nE10BvSO+NPg8dmPb/9DnyVH7QhQtGHAXKrvxaEX5mke3xeoVIdDK0yjZRso2UbKNlGyjZRso2UbKNlGyjZRso2UbKNlGyjZRso2UbKNlGyjZRso2UbKNlGyjZRso2UbKNlGyjZRso2UbKNlGyjZRso2UbKNlGyjZRso2UbKNlGyjZRso2UbKNlGyjZRmAAA/v8NZAAAAANn/iNCrb83Kg5ZVEZ2+ndAd4AAAAAAAAFJS9CPtJ3JkFJQfi0YAAAAAAbP+Sh79rilKWE0CHoAP5nG8ACsd+zIL53KYQ8QsXnVL+bPcfw4rgsE53n5dTDw3i5Lauy4yhoj77Cmf6SDonQoP/qiXjtblU7n3aaYG6sFh5S/FQz/8vobGfq6y/Vp1ot7hcBeMAFxbxvhuT9Yn+znxBUeUqRNiIu3aX/a9NnWygT2y8HUYdUCF+pB6aC+naJKdiIZ5aBm8LEHK+lYM6p27ynEPrOYEyAxGLGCxgC6Ni2bt+8+LJPyxQr+FXKvbins6sawV2+B8KsvrbrQ2ng4+VzlT36EvvN2reI/yFvU+6H864bI4X8tntbCrQVueXRtiMuIDo5eGBvFRIWQhHDxZfOywC9dqAMVoICUMNc3DpaXR1FMYkcFDg4W/phZsPO4o/C8bL1aMci+zrddzlHLe9lnIGYSj3+T70SZvUr8ZwR/7RKuTvI+XpuvWMeRk5on5VXIEe4v0gQJc52nHkwg0QU4PrC3L95lRdxY0EE4qZFMP9nVg7F69tFIvuC98WoDggF9PH7FYzIHcVgBUj6ch6wR9YIk8HeRLzKtWF3TOiFP9PLXrKUaIf6gVSEl3/tIHYdmcvmf4hWjjZOA3NPUZC+p5W9S+O1OTpslC05dyvNcwFipzG5QkxpshNgCjRcKE379hglxAyyasnwE1HoxvftRJ805m08Q2ygpvjxAsLZhDzGZXGfe7L8pGK16nJtaxFXTEOqizfyCI/uFkXHlJXf6DzcAd5yKq3zbXd93PTlw+EWGBqNk73EOh4QiwfL6B6rDO8u52NngfJASZRSKnyiKSeLQbbKdfJyfflnoTuspe2QEiwQVudnGDnVZIo19WLRyslkbG2lc/FsrRKrd/eKtnNgAUSspUP7IjgeP9RMOTw1bCh/xGThmw9bHTZQTaycb1KTJbkpCsw4kmPwNrXlVxJyKlHCtce+DWHnqK7apvHsCQM+zQGg3zC+LMbsUWo/DUb1IBrKg4HlP6YAtjPiY9TEH53hjjDVzSOm+Tf5zdb0bYxtFK5dECpBAjI1kQyhw1UKeR5dlmQFtBRTXCYcLmJ4UoiALtk6QHeUOAnWkgpzOtPB7qKFSJoe7W4H1jNq97CKPyAheEtdmU9vcw9cvio7MC/4gHwcc6EGZ/fgLsXfeL9MmKze+bbQH8paW4e+pgLDQ5E/n4HPWXJNXwq/Jgj/DSktBAHU45I/GB2Og3tXse07kv0UOktw6KNzWkMVJfpWuTsc97QoG1Zu4Lb4GBAr0YP7zGWcTAP1ndOZ3RXzvnzVkNWhY/SfOvWU7LXgTScXg/+TWtA7xloeZ+GrkXPHDYskm24xWGtJmDOmz79/Jiw7j1PMhj6riyTIkP43mjrbuuMav+ACphrh+A4VrVlD7/YPWMAAAAAA6+rKxJoe5XBnroh0ky8CRjQOFZJVZ91qT4NbX/K/R4TwrD1iWLzP7cAX2tSXjtEfQ2hgh852kKrs9TT9N7Q4+ab7whjYacsfNMN2cRaQf/95pc6yJovBhOQffSwUljSqX66Om5OkRX4siZc2NsLuhLTMZbKZvK6lMf3+zKrwhO3hpvFVZSC+AwOqwyEslTMQsHM1jAPxlsmd5naqXhzGr6A3PpjQaby2k97agRJnn7u8kZrj0xwd3cgcTo6QlndXZu70ZT4J6x2C34MTLa3yxQbglHd/i9JrUMB0yxJZzWD9BYn0aNcnnaeROPbfXsN2G214jF7oOvRbM+6tD69/z+eFWR2BIdT2fd4UZhwRp4PzOH16IB/mhfvSLNB0tYPnXwX0YjT+8jHfbOFtf+tW5l1r1r45ABDM+ufebouOgE01YTDf2zopwooj1CgkTxW+QsKsbPpqkiOkdWnQuPrqPH/Vf7Rjm51wCW6SboyTsjXYQ8EHqAnl9JgLsJnJ2ZqLL/+9A6zV5h+NvuqOd5EicZ+xLWUgUL3UOJlycySR3mZQcmIYQZD2BPgCnYSSledFx+pOUmJaT+/JdnvxeazQx4lA1mKVGhyOlcajphfYWuRgyIRSvuHOUEs4LIzaJQcmtbs3BPGh1oHO0JG/0vH9VOVe1K9mzuD4sDDR1iBLE6N+i7uDmqVlmKaFlpiV0DHfd6jVIAC4pe6xBRhQds0MT8iMRClGXZ++Qxw9vP8JBFAdAOrfDI1uxE7z9xattjkHx3tlFW4mdCnJI1szGVrCk4wO/GK6G8GY5jlJ+lRfiG6x9AmrOex390FSKT3Lgk8Ypy6nY2S0cCGi3W6XYW9tEq6PksJKNwCaHLe/mRpt12ZB/nbtZH6vxADzNrzVrf5QmF/nurdGZ1HkWEQuCPL2neiLc8SdREV47XGINv/RoNPODfdYnGgmMUXhXE7DL7ihybHa5pTFowbAUYyFzoitSALxaBZPghXe+rX8RIe9DDL3VaxrqSBsQsMv2//qpKkpI7s3M3fvan7bPzWDJAPUwW59ilydGKu/jDrWUolMaPhm0PJc5NpJ17gPs911pvGhJ3QbOYR1E4A2uk1hEVfX4j5eWMqhjvpYJYyIOAnpNusJShAx54EmPLRxgnIPMNn/oo/ai1/NEaHPfOQtrrfbaojS6jFMJ41H3tU2nqh2kXzXVnOC39zqgVzZq9wI+OiSrhQRSRK/GMehu1OdwAdxrmHlBUvBEOQUdJiDCaR4aAKELuJ1nK/lGge4zmQx61hYyJlzRz6eOjNv0C2WhtmcTvDbdWIzgeGvkykznbcC8hqA0bL8chQnVNHmd12EZEa8d5iQWCrUQEB9GWH7ieypZwN9jGZfs3fLEOxM1L3Nh/xukR48POQqIBskO64OyWQvEDChw1AAyl/aDeG9RpAkw39sqaTvfo7JSNxlzKN6ydUVs5USeX+b7apX27glaYK2cfBSXTRJXUdJ4snuhkI1lYtYJqujIUQjCSGQbCIQNQB5SFtQER8lQC02+jlzi90ORCbQK3Db8YWuCD7tWLwIKccuAsA5Sb6VqWxdvMY1Wlm25PS5AEv3+rx+2O0v4bgr7JyvqdXHs1Op3fU7t47rDSgLDeCx8d8nXzn/kDBm0EcUKDUqJPj+bL4aO3n6qBpf9kAFYH7jrlJOmxzOiAcDMLfGu6Ybfxkv9VVjU8UpSHXyjUKCtSHfVQXETHe4eH6rNhZyX6vYRsNV3Cqoif7zJ0npuDZM1v71JJZBXmRkCxsnOZ4NIE6ol6wsW18M2Qb/hGLMwcq+sWUSJMvbvEyxQ3LHXpM+9exg4me4zeC8OnGWI1p9dIySwzIgXVysKHLaoonsE9IP3z3IDPTE+hwel8YzB/EKNGDBCYS90SBuBg464ta+GBJ+UOeavdCNQVhdofoJOKQ4dj+K5zY5SaW26w8At2p7WHt07G/x94+rvtCRlZjouNpIAljEs5GvxR2JsJbJHEsvcN4Yp1Z5FE5saIjqG/NTYotWX1Ix1k9tvsDVr8l4QECn35rfwQRCxmDm2mPUMzX/hfqJbhMYjikiaBkNDlCozQ+rnxyrJ1726Ar7ujkISbODS2++JjvcsRVDZCXbrhCRBRYQAAAAAb/mRDxVVYsb4Xe/OALB7c7ejHZCRLCidyyc3AnLH4pfDQ9JQhfqcsbpYYpjvQxpViToLeaeZ0e5MV5f8kHQwrKdRGPuvccCuIZgiKR4Jwc0E7uT3taucYB3W+WhoFaeLlz4aT+1KDGN21UCSYVmgX57q7JXeGvPRkKJzysQxABqdAXbPjvnXRT0o9pGYImaI3WYcVwxSg9lwKW8uIH1EdBIJFM1kMyR8qcpKCAy5yFBD0yl4sKTuoizVY4M+4st597ufZwoQwv+mPqTn7wQRXlRDeVxlybyE9n6jGNikT7YgO19e35vTNB9RZy3dYjHad+xNdujwHTawU+LFhOIO8D0WDgtR0ID1cOSWR7F0t6cLb7WQyM1oV4iQOJPE2Dirpfs+hz78+ECyB7LVQyR07ZeGmTmgkWDIscVd0xMVFS/1tgnY+NFDHn8SJBHYDJHfKqYV2JJjKeZa5pdivFP8AhsWswjM5calk53NWjuBf5CJxDsjsS1mwqdIcfBc/qKnWDopzexvjo4ZLg5inCX0WzRHD3k8BQsAI4bpXTEnpbmHIb2XFOe084Q9sA82SMlN6vsYFbYOfN7Sijeds1/R7qWpZgd0/AJtYC5xJixizBg0mL0eNRQq3lSlkTZffiXqykQsv9hVcQH+zxu328BfuaizqKBDCVrLRm/VlKE3PExV9J4k6v0FSs975Rqd26hPvYtiMCkJLnVLERmie7gfE5svKY6AsNmV6YFVW7+WRcbSuM526sgTdrMXao4SLP4ItdzhGTaOxGFSJNc0Mmv46tHKVda27CTGomKhchFcfMswWM5gis/m7EcUo4TZWZdyh+vdEJhSz5G4RvcAUs60iJ60y1c+Njy6VpMkrMKpA2ALRyAS5VcyiCfGDu3blUmytvoJg7nPpeXoQ9omfWB/1SZyWX4XcjbJfxLoPHFD80ddD4Bi18p+BRq6PXRj/FAjoZzK74jPYFqFoPCdHbGX2VT/7/cushjOWz/TgOh+b7flkFq/TNHP70G6HUx/KNhi1GOiMiBHNeRNrJGK8BOe7WXCrcmRvv7mnPR8BNxZ8NCEFTdM5NY8fwAznhkBIFf/KMdcPzL+kOOyE6yzgZ5UgHiGUkx7eAmmXIFlOot8HhdH0cVDCj06qSpOjkRVlH0GyJi5l+aVtww17zK0t88fdB84X2gJcn/bjLFL9vWpF+K4NsS/F5fgWRdfm20NpdouC7gakCWMgjMjv1raWKET3pZ+7XllsAMVR2aYWySeeH9S6fxKpdqQVB/qdHBONT4YsaIV7+joSd2VKy2P297bR9FJJ72021ZwDmfy7dUVRxwIF6GIRg5wbJ+olKbz6LkQazcr5r8JzAAMPaSm/5gSxB3QWzYyoQrJv+Me/YdQ9SqCl3vKyScA4NkkJvsx1E4mbIFc/q9JVbsifvNNu++7KztMktx/c/E5kQ+a1QCer8HNFWZNkxwXsW1aWYJFap/MNk1u8t0TIq0ibI1mZl35Sw1oCXMubcqlie/MRck7Sg8IiHGGwZUItOtYWW2JRreycb1qBWNIv1kn+wBBkZy/ksMkVlpYsztkVIUKI7Ts8eL5KVNFfAjKasYWBD61ZJioXt49l6iE3CzXkHjtpmMIJz5aO3peVGmztGd1UfOc3yYqAjhwW17BbuaQyV2IgKNs726PBfxaox/kVXiVOYKfKt6Cdohi4AgTXUy/BpNRH6JdiV9vpy2bfgMCKUsmH8LFDDpAAAmxbFwh3DRcKlfMw1jmkTQcj45bxxBdZCncjh3F+sVgfWqABV6fKiXEMZh9Wk69+9CgjSuMMXhOrnuXMih0TrC74C8RNimqaEVfmkaXLL9QbgpnaRIJy9htafJzTNQciVfdh+Fxu9jXAN9RLqRy81A5XtYFVJhxysv6T/vMRM7x49rQINilh+hnNiot1/e45LbvQDddTn1sspoqzJ/ie58HUR61JNKaV37rQcw4xqjl/vwY49T7c27rsQQcDgoaarcFyghXIVspElWV2ODxZI+pQkwYMqHjmI1O7XbMEquNj94OWkLClZSE9MJ06tneAA0UUZNAE5rKOFbeQdbesh4eHmb/U7i8f5sMPaeyIYRBM9Rc00O05VKMtxx17iAh5I0vPw2IJMk+lEVOzuTcSqbHZDGgWA7on57Ahr45vqNz1WrQC94kl9F08gyYCBU1glREtkLVH0331kbjnSWrZKhNiZ8LVmwbaTagqfs0o3stTFJx0EeMQm7qYcHuVKo+M5q+nMq4VLioi23Pn4O3NCTFneaXDveeWe0FPZsghhQh2PAU74rFUAQZNw4IIBjIzlSVjZ96qw6YFeMOdFS7i9nHTc1G3C2XQ4nQ4aQPHwcer/9bWSUWN9NoDdydIUFalbXXXQtzVSIyySnNeH8KzG7BBewL3Oxo1Ul+z2T2QMHntg6YwKaa6qZBEN0NZ7Zaudzp5im4rsGhWKRdTmwJ7DZpU1mi2y3jYh/f8wVrMkNzeIX9RGz7OK1lEdU6Uvwv1Rpi8yN/23yJJYiFjPwyC2kqjhEqupVSz/DWwZbToLxy4+SFuW6kYMXURFxznOXpWaQFpJQNz9y8xlOPpDqXGL1jm0Jfxwmg4Znip6ZGI1r5P7uSBtBgxoayBPXBGU5o/ESKiasQ+xr824ji/m7tfVA411N+2pvl8kp5zbV3Y/ItP8YoH3JfPduW4lCkn+CXHyDjCllALU0qHbOJwyR1wyGmhhYXk7pBMMyTzzU2nVQ3V99u47auFX4E876f/JE8FSNkndD39e+f7bpZ6VK9LhYqGeZzijImzDv+cnDXCNUiSbTi9Qtz28ZBH/G+Bq9j6O9pjeMDCji6lXkois1xAQ6XJF+1XDhJ9u5Jgy6Xpr3ENANi/BkLpABOoaIFkSMwbP1TmW1aVegQeF4Adz+7c3ip8vRRPHfWqlV2/EHWQxuL/TyWITZipDLt+epVapoNxwgGoyjUNiS/y0ZCo1HbqktqnPKVkKtCGcDv8Djt448tgmeykMuX79Fj58FVztiKR4aqyaW5fq9jMBreYIdcHnN2+aICRR7Zam2oCKDyPKqvAL5vi37N5p/VtrVRxGezupDjM8OEIz8kSDi6oMoLlEWO3PVg2OvCDoLhwGTVWcmGazk4HKXHUDB2NtKX4HVMinzQ4V4aEm9gH+Ybc+2f91i8e5JvzMW+htNwDjfwRRf3LUibjUmeVbKJ6kWJertHfFoor45lcBWwv2oZ0C2SoRjhAWFSfiLxAiWNEHMwf9GsdIB4E+Jh5/nKQ5yuM2UkPpxeS5F3qx9r74ZAB4wMhaxD1C0hXnGk735w95WbpNbY7EJyU+WmEEzPjNfiEuZepYheNzh7k7mh1I0Edps1cnphsqYqPThriys7Zc5Ldsx93p9DnhC2yfDdHYVMwLcOmCGS9T7IleIWYh4piY9Yh/3ZhQHNeOJqxmQUsrw8Bx5zMuF3R+uL9GOg86ZvtUm3OB2ABygZei2tBe9vPaWqkH3aRgBUi/QRnjRvQ03eXqkpD8MN1lRAs9P0YWn3MM5xQuEHWQezPqKUSsn1hQqGorh1W33DHH2eGkePnD2gaZnGF3W04KVZF4T8MnIH6x+zIEbWvpdrHaxmcfFc33jdh2DEL9K2tcPKAAAAVG/tPwSOSZm3WN9OftypTENSjiJd27d2qa0YhC8O9aEislvm+4Mc2gZ/ZSwLd+pu+3SVy0wai8bXpMSP/4zmTEzsOY0GhP04mrOf+2vCtMri0zwv4jluw3Lg09Rz7GqotquNh9BRG7tjewNdCQaFxed7zhZ40q9z7tXHlY8e78/uMrlGt4jtjPWXK1FDZYKILHbvR66EGdaRW6DS2UT8ZdCWiPeNziIAAv5QHuK9W8m+kFPQhyY0mNxAbqo+fkCGdAbohTCND6nodUicMiOhx97Up+FG386zmLPyEyKcb+0rqV3vR2m7w+qknJWHj3wm1FRe1oeF+QqH3dGpk35OjvfWZxLtReikCdyK4tjMwy6uoL19XG53fkXJNEpUMQmBIEkJgmh4XAHKKN46tKY2xQPGNU+d6zAuS3giCUkgEWyA4tNs8WDbvGtTFm7W/R7A+pXfD5vr2rUVDm8pEDpFzmhFcW29vUBTSmgMH0KengiHFn83B3RKBUq8JVk7ZT8V4w4lOIY4sJlf38t/PSvw+cw+hhSUwdzQap9YxmdtUfUPUQ+on273t+hccdGRMBmVeTyZuV6JEXpooggfujlRgyDISBhdigztiEUYAL4BoI3SlWTs45zesOWWcPbLaOGWTevFJmKYRUWsvf2PbftaHLjhiqgRlriIBOfLeFmFFrX/q0wo90XnxT9J14Xzzf99jEjhCbSR/+Qa3Qy9dVwGCLstHBMAU+5iOEBzdln5L2bDTfvTj+Pb06CHXHLvbHPdTlUQ4xoXfksjyAMWSUqQrHhFfcAvH6zSN0di+IQQxLUmI+FeaMZSP+zspqBPnapJOf4eSlM+cohU0hAN3wuaZQVo6RGo3IGLr4yfFapYklEOZbU1anzbozb7hXLPhhipmOsBma4+Rv9SBo15NXKZDJZXUiDjpuF15DJeHoovjVfufsBSWvlj32d9XLgIyyuyNBwCwGydwc255/1GCGdACXCobEU/tHWuEk2v9PuxyfcLegWZq1+aLF4p612U403DpCbdOLq/bh7rvbRNrQrNLainaIKwt2MWqh/zR7UElojLG5pSpmtV7bvDpNnLDCj31EvihC/Y6d82UDjE49DC8feQCTwLi7Fb1sXjolBowcTmK5pEjXEnb/jwg/XqyzwP0d9Zu8xsXfmTe0wkteowBBXFI0okScsJa69kEXl9NUl4l3mFkLcXcLfiHV4hxEXn1urv65fQW5V1Y2V0cbH+2MY17HAHf9aVt4hzVCWNvzQsOshKb45pbZbZpdUhfR4HnOBwLLoZew7iNc2lp2JKlFAJoYX5ArhzTw/7dr1Naj3vqrh/B1T3K4o3PyTtbbqSL8+K48K5AROmalcfr+pqv3XRyeO+LeZ+hE04vY7ynAJhkKPjBRaUQC6UcTB7l4W54aF58th2M8Lg3mr5luwP7ASlt/HsL+BojRyZ8xVnymNkNj3WJrKKn6wIoJfYVW4lrc0iRpuDITlpt6ZJ4YGX1gp2wXojBfymLsya/uhyDSUdURtRWxawVUVPJoipFk3bw2ZlErrqdGemaHI/lAKSDl9Txgkk/5FpjV+Upg5MGGo3najAHe1YEm4hPd1jFzy8QVz1v9G2fB64j5Xvuav1VsfmA4sM4ezi3In70Wf0Lja/QEtb2Zim1qf2dNL+Lj4cUNmivbq8uDP9bZ8gGXH32m84XjBMGNbvPzVvP3N638z8vB7LTSfhnT5a7O9X1yv0p/WcdG35147kUtwteWAm3uIBXCU6scvDJsc+/nX0jrMF9jW8NOBoqsWxsoa0RieXj6X1ftkMaNtXLQIw+vU6G8vG/3Z59KWXK30xLuQqrawmtiw+2tB8bpzH60M5z8DY7wPrJACqscnyB0Jy6uS8ae4TQrC6cfWkSHMgE4z7n7UqZKD/RSjouAYH1jidSbk8MNdbpRd4qazG+0YtXwMgRUZr1AeAaea2BMnXwCxZlZO2Tofmc/NBYgwGJ9rLChz64ezRgxoP5TcbT/pllC/MyQ3kB0lVNe+64sPVKMttowtB0V60duufvyoHqIx9Oyso/2Hbf5JJxuB6kOX6o7qyO703ctalYiwp3sO6S+p/qFCQFiI4c7BHJplqbgihj3jwako2mUMjTHK0fov+I33WoRZrDjOq54WUAFPNPSDpBzfKhruWcxxyETRnLead42Js+E1bZOa5Z/ctA/8ZP1zLnZk2Yk0fZfITQBXWlmymVifBAB+Gf2VL15Tp8wMxzyS+PscLV45hTCyJH1+vsL/yQt24oJvobN1ssL+nfouf0U9NbAsdW05ffbBv8f4tFYZFxG0LChWt+Fb83wJSRC9GDqBV5KtkI0CLnBf6kjt8mJNtCJBuzWjP4vuK1q19gxMxQnNFc9ffraYotAl0ZY4Ou6FQuouZM+dVGetRji2N6NXbXv0wkXK6+aLd1VFRSp/AOnlOReNWSyN0Avbr53ayQNrnwuZIFs9oHu9n+xnRcZd3WrsSqFACdRaX6Lx9JwhDZTUVsqjHJffztoUxDh5k5BFABxCm1HQEubLmwcPHnm30Ok/n0XzqGvxy7sU6wems0nUFxmIktoXEcK53kdAJA++914O427cGZFrh9q+eBIjELlZrQaVP5AaX2jZ9eA7iePlD/LxN1ofriyU+ErH8NQf1UlVkYgdzCqaMoDlRu/pD0M6XwL7TxsYoJ+qOYM4ii/Mj2Tw/hR6D8CKsjz1/bWLR80avLRRLY6MTIxu+BhGFtZW5h2XVP19hys7IRl7h4aK0g/u+OZUzxDgQTF+2CDO3VgO/FkoJFkKo0scqXCoYlEZUv3XPb9794C6VqzObS7SEf1x4XQ3UmomE9WJfXNTPNoZaBLD61jPcFolH/5hDsWX7s4XRUXOEgcgsBR+bADZx7OUnLA6b1/LH/lhDbRTQPNi33N+Li5gkwpSqPP/SwCing3DTcOoiP6BapNEMSTFQUPHzc7zdYDTRckJdWpRKc/029/DsNt3dzOcYwm7vvXVtXkKKu4xbOWHEXNkllh/doCdB1G50fwnRuJIzI+qlw2j4uaN4kw4fJAdaDYZoHp/BcDpfxDcPezBHQfK5pqLEJJpFNwfqslwJQVFl6gWGkoq3KVBQnMI0iwUDnXzIoZAba/zFptFhYZW+GAX5FmnKPwD2X46yN4AEwDYMVmn379MSjsEaSO8fZ/oK9nHApwsBNt6UbaZ3G+YNZ6uTjbzjRMyL2JjNtYGbZCUgjWAMk3Ua2mRWUtWb7sd2jQV4x84YQirLweYbL6MHj5B3OARFwL7xJh2/H9wG2nggpHGKx/5Kds5mnnM2TbwTwgVB6eoOUysecke30L0h91srg6FAGSWQ+6ph/gFjk9LDLLZiRRuhnQIonOAZdSNIAF9jcYXTuqtI1W+GZQnfE8P0bxlKBppry6Wqw/Wrku2J46X1ocOtcVJOARfCIEaRskBSyVcpBJbuB2uegHGPKCATKqeJ+Z/VLQf+nn7RV7LHa80osiXPUOpdsp8dlTTi6luX51QLqJ38qPSBULiFCJFuMmL7PJ69JH9ImOg9YKTeiREXjtv2WfA06GrhcQd6BOXtnQX2N7MSD6WCNHny0kuWeICvVjtyAvMuOQ/dFilcn1ZIp+wL5Q5OUeuk01cH0PcQeU8oPskdz8NhNeYBfGV24zBPhH6hSyJJ+S+QlCIrIqUtDge8qYFP57+H/KdEsT9aXi/45metC4GngQOTUo9BB72z4FI3GzTOiwmKQQeu8MElnepUfTvq//jB7kgXhbmerLLZnxVOXEJ4YzW3/HpRQvoWgnRUDdkBISvIR48oE0rI0IGN3E726BbnXWdE3njNio0UzeKBK8V3N7wyNtz+FbGFaC8FMyLTQiS5g8CjwwXvGhvjXvuGJRsW5S6sCiBOQWlVPX4Dp/kMAUCaglJMAi1gNN2EMDTKQo6/oh5AOLcTEIX0mzindRc4oR5wiii68f/WKr1qmjcfwwUjuj4gcBe5QMl1IbwAI+x4DFblxOzt5jTlG3+89KC/518zwWOeJ55aTU5l5fV3O4NElnCDXEf/k5oTRFw80cZq79/8h8ImSB11yIAadZNr9yaKDboo/76y9jjNrE6xCsVEfcW+nGXGU51RAJui+gK81ykMve1O+W2vkyc3qhs7zSKukZPA/0UEL7sfiOtW2eskzoRPZ3AfXsa4fQSv/Kk1QGkzKzQ71U7qib8xJn+ySlfQZCxfYXUiu3YAAAFl5ZA160qVvYUShtMl0m+DclrangBWBsYrfEgljKLPu2mA2HyKejSzFHMy9UF2BYJ/VxVE6UQoAkkTk5mkjZBo/oJdDlYC/dDB2pwKNxn02SGeV/6vfBE9gE2LW/iyj4qYOIBtGxsvavM1SyQIjnh3JMVCXO8x5D0Syszd/JUUaGVw3lhII+Rf7ovALuk8kGm00Jnoy1FRFgiuQr5g6c4tUHeq+gmxilrwV+C9WZBZ8+BoE2OCIhLEh3j8nAK/tQ6e66oOSYYoNC4YqcwdDk6H+ju6CwAdTxGm+aJxIKSFp3ls3krFyj+M2f6G3ZewRl4RXNX1Dbz8OH8X2xrjT364ot1DcnC3jUw8qV7xr3iaOzMAlqRwDeOI8NzwnvSs1QeyhU1X2d/fbTPfVwI67ChRscFz1q4wOJrO9/JcVLLL3H+VdqXiP831Q1H3BiQT01h5x5c8lVwHwiT8oEYHFKSykv0Y+PlUP0TtbSc8pwL9H8eckgjglYrmRXckKvJILLcDw+4CAiHzklWUMWHdeI91k7OLFVkNAJew9DUleePnwtVbd9EMdTLPVfT/JJex+pJsCL7m/RxBQu7zpF2C6uZQNrJEjYJc1gYu3Ftvc3J5GVt7BJcSQMB6vCu4vbVboN/nL1F9XBBHERLmAeBrNy5yWJop+qZaZ6GAtVMzOGXoHYdumH+dQmJTN4O4DAB8AUjRvIs293Y6PhzjmJv65ORvP20sUthNpf3pykQCiMPcuyR1woVK1083dYqM+ogHKvD+H4PXk+tOn5S65xr3Vjc/QXBkPrsxu3DChwyCspwxISoYNt9YxS86Whba7aaGGv0Nj+8P6ojQNsmQJNIkj+bS4Cl3/urxhmdzeEb/QLuwe6yXGKHmPsNdb/FVNWGebqHAlLsPIp0CMMzi8EM/lpyfn6FWt46tsK2jVxcG/W8x+LQIg+9Q93OWRy5t4EMjGHTnQG+mdxVgojDT6crny2jiW+5uS2kP+S4opve6sylDOR2qSQ3HvFV0FHZy8YwIS52HU6oKXm7cjGULj5jwdoLJdggc8IoajDcWKU6fNaI0Joh3y8jbrOAEZwtjB8scfOWt9vp5YsuHJpfd6Cw5l2q1serhpfAmPOXqAmbCsbKIRiHmDbYZMt4DMmy8PoeztqgPHOgZqdaOXXp4BxKd9Frx/nNHiL9OWbNH1ttN2cGjWKrJmyS+pYHqDJ7qgMepXTTO5YJEgWNJEoes13OVUqSL1qUn2gpMOphbcvu461UmMSiE0KnKI8vYOPlVAFZcufse79OjQbjlJc4EJkbttkqTR3R8g8sINda15FJufHil6+KcboNiRRJyxdwh3UuT9slSGJF867+NALiWD/cKBKiLpftsjqMoz8/v2sCXpowTOH+AFcCMxtF72K5rQQUNPi60FpRYquUgemCHgWdgc5t2/pVtPDE81hnqFwhE69ZWJDVGEdl+WV6ZL97JEzPU0MLTWZciSd7kz1qu8nrDgFfaPxDZWm7uEkFYGDtasFFkN70dyNOtCXPkeWMNqKDz569UU30nXtqB2fIzFmE9n3duRPGgwqkEQeD+tEbBWAEnWhQoHUh+zKU9R7t4bmBMoAeiep9oLd1ENbB7W5IFSEzRAb3Mex3urXvvQqGXm9inZQtIONicR5OyOFr0y3Natg+dePxtAreRzGg8m5gcf0kRppnkDnO0rLZI1hiOivzfihTXbcG04/iGdPM7XfAvTtAnpgs22uI7HwK5cwWcsWkMchsRz8NiVpOqH5xmPpcMaroqZ9joiO+EQrFqU2L8FuIs4om3Rj18X2FS0T/JGzmuA6S1FIpsPkGSUSpUfyo84OxOC84zyKU3HPywmZumX8IAJQbjOZXbEWtrmAzZYxIbD3F6MIG8KfKc+kBNwjsZjBMpzgvMWH10Ge5z09Xobf6cdBMRjQXwhBU3xNrYz0XCj/s2tEmLXpvqRlUls/+GS8697AYNSMFUpz0Wq5qU6369Zvt1DYE7clZZAiAw1Kzj/LrjsYVjdlWTSmsgfrStW+Kq2FaFbuFJ8fOeXVP+eL8kSR7MWuXlvC59p9XPWDfOYu6WO+8mNPj2Gmssa0gkWqsZV5sgCuevnL0Tv38V6K6CnvAp34FGNQ+aKYGLO1vHUI2B4+ihIDUwRTplcNiYh8HpsVWWdLRFXiyTNTLKAeDyvY0DPVpLkN3RteWCmhfvLY5jyOAs+nD5LIHWwIo2MfwOmUG0VXc3PdXudHfNgEJCV7TCUQ39rk6/HjPMKqffsqmYTPfaYVZMjQ/D3XjAMJFEDhK7OXcbD8brFiHVC74COCDubqxoHC0kutjYYovmrMJgsmTSdlAnuqWyNGWPGbIBfES111Fr5kd1nwDCUkCJ0G32om9inGvBU9VLvJSg0SS9cOcRa35UPCdI9VS44BgLLKOEg+J9X0M0d6dfSzVMmfOpGkpA2Jno59teuJszvP54NK4gZbwm94FRYt9dWEk+4t4EgLXAzuqk6BqmI3njk60FGkRbTMsMtNngdFf1v1KpOLZwkzJrjLR1ffohlcizfDbtYImndJrmFg6jxiYYozT2pDdng3JNXEwE618F5/lSyy4viYKHTB4gMnHXRm9wRL5G2nP/79B4IF1yTtusKJ35NqrzTCQrBDsPpz/jLBZ8um2qxIunf0FXplsfIov1Xu3QBOEVjyLbcVdLxUwmljGJRb2P7bLCNHg60Ti2HkrzcDCLHg+GcYwlUVZymnyjp7DsQmg7/L2tk+NoA33euJq3yWkhaNeh9f6byGj5zXgn9EihaevKKkoT99fzMpXaWK4lNYY4UX7UmjyH8IdpnwZxp1JtmnjgzVvzMVKF1B2qbwMoT0MEY4wKqgYjnUX8+/9TW7CLVGv4fR529hokxP/+MxHZqt/3Aj7UIeUkgJO0XK7NDXTKq/UIH5dA//P3rH8ZKYFIV8WcRjtTrWn16mfWFCRKFLquSpwXCiHLfzMluA0Q5ElFYBLSNAf9vzOuw93FgoqyciZat3V9KrWl8FpkOV1MDw2L0sLYoP4+9Xj5T4R36eNcQa+qqoerdzUEtxNYo4XMqsW71lkdHe1I2Prh7ALL4FmKBq4grJ3Ey2ruJox/soJ5kzr+xMumf/h3iUG8TDG/O1upAqW/vQzpQcV2KKb2QE7nC1xNIyJOm3c5ap4m36v/ow7sBpt44az00tO99lNwlr7EY18P9+lQ/Dd21X5OAW049KlG1QEUMr/5c/TpGlTW5KtDHvSCvRCxpa2VNPT5nq1ONHR/2lY2pk69dKW3TN4gn1AJqA8CciTTbgNH5iioNdAO6PT7BQmLlTfqAKkFUFYZ0vrE2gL0VBQtPolHDL2z9u3V6yHRKcoHRfdrqscaICixAmpMJWm1e3ZgegGPgXL6GeyJpzNBc3TwepuGbbWTEFd3T8gnq9eiGfCfe/OuQ3myToiHO5zEZtqn7C4U2R/WFRLLwBV/kEXs/QurzkP9QpZqUbXK6LVQlq/ByCA5BlKtn5lhzchmFx2GXk2LrZtZ5UkROLeiqDsPHlOKfcfsaF4KGlEnAsYGVDHPds3BWv+Txi+Znukl7omuJY7KV+gPy0hjEQhCABdfeauo+/xJt9V5pFcXMe6AE4H4c4rhMNI6YdpBKX88g56BhfzvnKCydwaR7rC/5iE33PGDyy1xntix6fKRImxzNnB+kHsjwPU7O5kf4GGRz0uy8NG/RoLaCSG60SZNoTY3CIO6APEfeOIyAB1/QjFCPLessrHbdmVnomTgJSmYS9Ssqb4baPuv0/WmZ+THwwN6yNtdV97dpw6Uw70v1VN8pNw/DJ4UnXYu1wzAJa/Uj6arBuB+9oeAj7li6OQDEur7IyFa5w8oSZht3Sty+K87IOsbxU/8sEZCk5iRV+ZYIzYxMswvcSgoZTgZa6yREJhOtksHZ6B877+eDjiV2Vbyc2Z/ZOdJXGrwfiToepnfXO9uqbHIfx3IytFJmSRHyfgq1YRuDXqIh0srSob4ma6mnL5msxmFiSnSNXTx3Wl0iFmyhUswswspwwXstkmHw3TPVXr06dif5M5dz67J+9nrlB/eP9rzDpw+etQJNRDaI5aDBGtAty0o8mu3ZqLcmsWQy8sWqdLNsX62r06KyDCl8ls2aNw+hadfmzyJJgNGmj/GnXGOh6l7EinSm7M31f7O+xA+KmvbUqs+d7zmJU+pxHa0wkgxI3rLYxk+Vy8ErPv1vv6r01Q0NWMxFrN9xzcA8vfGM/7c6qPZOyf5fv0GZbU9uMXkH846YoU9azUfl6koX2AZ2KaDIbSqU/MiN1cdx/kWLuXkK208HTUDwYO4SBfX9jwHoMqvbE/1kwcRRoeadFgHZLVRhDSN86z2OWBcD6I9lXHCR2KLSdwEli7kkEphTtf83XEuZE+M40rnJiq3SefR+PcMyXMkwtbWhFdI8layNbCeeoFq4XJ4nLz8pP3t23NmsYs8tgV0xnOtLETKMizS0th1W2phjRBTh/VWbzEZ0A5ZbUYcKb9Zi11HQL33aS1WJarCrY6K7AUab5s9aTSJvj99/KNCntGmtkT0ubVw7vg+5JP38vP4anrCJlz6wFjdbT+9Kps76NnZXO/h9Pk3kgcXPkYRCXuaOLulaXXVi09fNDHx7ajtYJMJsZhJ6yeO/vtar9op0q80AIf6AAAATUYirA7tUYKv41js7wunMrSHatW+MaDYYjt4Hkm0C+sv96kwn4UlM24VUvaonIHskBnxIlqU7j+hKIgzKORVvROtzJZz8RX3v2G1mth1xLeJVA8bMI6KXIoMsPVRwWPHrdyvJHr9P+3lkRqO5zhOUr5taPTRLfHNPrQ3D//dCi1aJYKuI66RrAjiuZL3St0SIC7cXLRTk9fsPVbs2JxDurJeBMOdN9NwnB9+07NC6b/075pqsOpTl0nGiTew7cIGbRGuIJYVGC+WhKOhV4DrXla3jq3SELe9YkkwoWX3j+M0eqFK7dU6ZZzjhz7VAE3SRqf+cbQ6n3ePscJdciArfydSAh1hzlAu6J19QvXrp6PFOF2ktdIPDAjOuzt8vRhIOXuFnBDunBKH8hXYhyhtf1Yoq1LRn8FRQGX885XfCRmqDP6rqog2/6wEuiyUc7v4kt7rQr5w/i7o5c6LTIkHvJk05ac1kJf6wUyQFZD4MdBZLVrTMp5jMcHDDJ6WCW7QGQtFjBvqFZ1unZqIWbLf+PiySBR/euufF/y3LM8WWMDe0ZjDMK1IMs8wz1mIoWRiFOt606rzXLhEF6F9BnWvHxpUu0FRrWApbTTXqmjE4t5aSO7YISiDwSiLCEe22nx19sP4oAMzAn4Y8Ck8Dlk7Ul2xHW+BWLqdCzbfVe1PlZ9J0f+sMUpjFNGmIxMNEtpnuvz90+n6ljVYuT/sBNvNGa35JH3dQ5sbwMnAgE9J8eF9vcGR9kWO+gWKs/bOE5rs8pzjrlpcObKuhBUa5kzAzkmOZHW0z627DAIDimIyPmTGllJxvqRvut/+ZIbm4N1/uXRyVMGFE742GS91m7IQamjIBkR1KROeppfEoH0kJBCehyTqZ07M+F4sM3drxR07oT9mmokSwMbwhfcfPJBKtNm/IGT7odNtA8R26G/A7/tcysFuYWLElFhAhSOjTEY0kuTIAsvgncDu7z56MbaRPB4v0YWuMUNLRO+1IzeOyus3pZ5EqtbdnL2698XZe7Q401jrRPapt+Dhl7bTbzdcUYqiH9uY0M9CDw6foYafxCf6Xgqyr2obN7NL9GqF+8zgfgP56ik9qeHv8Zy2VNP5Dh965RrEPR5HWEXkXHoRaD/GFnqd3rw3foESE+aIVcVGutDUCAYJGZYOaz61fuqaszvCxDPZtJ6A+gAQYrpKM5xGYv8/S7GOt3IiYqUyDXmRF8f6mLzxzNDKAGKyOESa2SQl+p4ZrS/qO2D7IosKeXcaj9UdT3zmtUIDUjVZompI2fIbLh8Xo5twaimNGLn4RI6P+L+vV28KjLAoPwHi5JSz0JjdGvhh67VFSiAedjH21l3Sgd1usLDoyulCww4MdRXSGrRLwt5ukcUo0InLUP6NGglw5uMHblfrFefOkv3FpYSlnInwq3B5M1G56ni+HxR1tnkmg2HrnKyt1kHR7hHpuDdHwqtkpeso74EzMHlWQLWG0JVyChmE0YiLCp5CLPzAU/x1WnARezKbOtRUSaCMA/MfcTlaIf3VoUpKu7JbQYURYqwhVSKnBJ3XD/pmvCL3mB0wgEOar8sc1tl3HdO9yp7VS3wOyuMoKVMf5ekONQAqLBehuNHf0VbWhJVPQ4ZsW+SEii9uLXrYQ6txhJ8dy08oqGqAMmv953EyKPfurz04eWk/yulJN89igT1DxJRqjfdNi2146zg3ekaEywFYhlODNR+YKyh9G8KJSxMXAbJybZWz9SlXaweRKBbTjYuoH+X7OLnEBUK749VUVAyKQ/xtbHsvfYHo4hOiAfOQk8F0oZw+W2yLvbX3yBciDt6sF5x41CxRqiPA+iwmIunvVy1GkOGG3wV+IkghKYXwiPqoTjsTajSOrCii3c5tbJf9+I7Pepi2SiLFycILzgeBw6pcetCTdZ29gAp0Ec282kNW28btFxdDcG3p0jC+EgQwLNTZJ94Ebrv6O98PEBCh325Cguu8S7RM9hQgCgddOSqYZ8/uY5aLMseVq9uYZi72mo3g8af7NuvWZ4M1e0BYeaYhWQRYg1MO41tx1/bOVwmxil6Fjf23zbPvC/ONEXyGePkDEDjr6BQGnWrJe3cNJHIpfDCVu/yUx+y9KfpN4FEqxp5D5x/t9R7W8Ugis/h99SyuvwS9+EGbzTQEiHmN11+c9hzFfQvjkEQ0rjAFyL24tDLCFALv94yKaeVg/iYGBlz8nwzJf7mj7jnyF6+N9VQfYzGPEC6E9ZZnZ9IL5FvICPtYtgE4gqBX1/HEMxrkwA/7+sVh9aiUNU2ZcebrAA8oZZw5RV5uV3Z7N8p5XMv9P/9fUqoqfHMmYTWDVbiLCtlyTsveoNNVfXkqY/ffmSyiVHCE3kOF7yolkkL0LsT7XKWPM16KLmV0pye/bUOsWbf0VbpEsnAqVSQlwnA3HZhNoaDCgZ7tCgGj4wwnv1QmZwMnrAsaSseZxZTS0+bpfDXTG/ZSCrmIQpOaXhZfXje2W1eaQ8FZDk0V91DmFtwOKn4RRKsRUAysRzG2SEBDdBtBKl6JVu8XMg9HDK4Ec568pZUen460X0IOEWYxdLZYNr2Op8IMB5He9sN8AMHgbchu2h1qsvxfYb6tGsru2ifdYpybFtv/ln0tQ9FYQlYHvQD5S+d2/t6UbPOWCkv8Qu1a83Vo3EJtUxWcDStLAPDVvqfQyG5RobaXAigrw3DKNcombNNkNOe5mJmhbAoLPkdoMJyQ28/dHesNfSj986LvhU8+jNxCtWoZoAgT/zSUkDkj6752ESxFElE857IOYaKlikdr+edS2reo7eDEPJ1Mio1+3Q0GByTorpu42EtjG/Btm59igILjxLSDSJxxE2HkwSnrNcs8L2OhCD+r96/XlXJNalkelJvLFQ56Cdd+hJiAw6ibrdO6VHIuxJcOp5rZHBvYmilsKA33KyaaLB/7zVekCuz3c0UNUPZTToSsbiaLsDm5I1UNO9r1FbHeijPrlUe1OsX2TEIqJwhru4gQ5c28X+XqUzCTpDnxb7c3hHF8aCdd1NA+Zvu8qVF51u3BDRuP07MBWJZSM1r+mMb7Rd/pUxzgwnxgQ0QgL7tzVP/KziJCZ7s709skm6HJCCOU234KusyCJGlR/KeJ4ukmWIx0Fkf9mQoEKPQHA5nywXspG7wuAOudx4JfL4wTMYr9WCXcwUq+J1AxYnBWw1S8ea/G/5cSYYLzbFZnfszi36gS3+rBzwPOPDpFWmKifwV5ydxG/xzroLLZycX4TYPYlJkt1rE/RmAYMOKaFyQxvPyYaAKgPtOb8kSApRQQjmrIA2YtMO3L/SNNgJkp6rQ1N1K2BaWoPAzkQF18Xwy6SEr+B0JP7D3s60QDK1T50qKRkcm+YeYzmaLarwQ0fh83q4jDYqS7Jt1Db7em+p/YAMZilhEPLWRLNVf9TxSkPsc41a1C2ocHDrhLryIWg7ejhE43pdKr0bT2Vrln9f/8RfUeZFd/inTnIpZKskvx+ZMujKqcCe+nwFeMYQx8yUZgD7w93p6I4WRYT2xHtZy2l6c+QTTl1OWB+NDx7CykVJDRpZERDIMd16Dg7OpqNAPO4rN/Vu0bKJt3V/Hs6OOnt6bNarNI8WWn5ufvw7+WkXBg5u2yEdK4tPEmlisctafXyYN1JEYyyb3jgQUbBhktHR4XewyhhuwUe8oZ3AKURj9LBihm4rAussY/Az8K6x+JsV9dkDKox6gCLzw7FiDJzxohRZwEE0k0SvrBrLfDteP884iq/K6KZxNTtcqlJ0IBybCuFVe9nyRlCelQimecnf9oAPqf+mg7OuClsQyKr5SUnJWx6cTY/g3/dIfo4ym4oAlraUdquH6FGMDe2J2Mu19F2kCMhEwV72kd6KKjtTbx+QtALR/ui32ohF8pDPMvHJ4QRL+UHnPmLTwVtmt8ahspSaBmXxLnvqKgVERQWTGG5CZ0vtA08mEKy3xoumWOdeOiGZrkO+oQab7l0oobF9/I5LKVdrOqsb4jmY5+Nc4uf7PqkGgsNvhejoZN73hV+7aWiS/6RfLgpRVZYgm2uDkPHas3GL03oFBE/Hkl3n8lPko2WM9IG5YJiAtkTKbsdWAWvvFbNeG3GjWQNFsz7Jhu1YFeaTmQebdTNdQTxrxoSnOkLKEVuUSjkFN93gtET5c4f+k/8Nles9afLnYrQ7siWyIrv0oy43DBfBiqmC3D1TgDbqJ0jNvJ/bdeMxOgfOMVk2WY53hpHD9cGl+AWtFzj+J4oWVLIIr/GcKNuiS4Pl6KC4o4suLUJHBLAeiXwAd1r3IoFqd739kLtCTQKpXkscJFo39c4bdHXRMBR/1h8ztqNqzcDzjhqRlg87DLQjsVnMhBwWJLo+EfK6i8WXjeApXgwgoTMjuLKEjFyLA0sUSNhK7ccrUkIYAHRYWgYN8x0Qdl4WEsUUM06LEuVDZENePPtK92rg5cHLbgVwqQCU9LsjELcE/HPHxSthoW1WQZuNi3PZK/E9omM4cVxV4PcJ5u6qCq0GwPqWBIfndgShndmjQbWrHzB3g0z15ti0HL7IW539RAx/BOP392PAD54PjYk0LRNhqUChuXV71IxB5p1lhAZdhVltbjKpCBzAlAMDtHTO53ObHmMI/Mhmog02TNtSUMF1fIq4EgJcC5LOYsuiVzvQCAFltXO+4g2WB9uAAAG+DwHSYwRWrxKjSLe3vbJylDrX/DcOP2l5ypBw/KA4SWRX4mTgC4liX3mEPl+OTXBng05Obw8OPUVhmhY49XXC6e51L9JE1oXjrNIczEibY7IhGVZfPDUUKioquHzhWv9NTKn+vzZIf4RHNTjJOs9pg2fCl76MWBJ5hT1i/3l3tt34MU7EQjqNIxjkN1HbjnXQDk0Fo9y6zsJ8nvrswIHdInGyQiF59NMOj8ms1RNs5oH7Ym2NJ4gSFP1pScrZB8TxwfmI0gGlwqPLLxH6W6EfWKTysBsVsQwIpRx1HcvdCSx4bdezcmZZeGq0uuzZoyovg3c2uOP7KTuMrPCOT2HE0RedSR/b/lfCuSgN9QLYeCzyqH5TL9DodwiG8cwgjJI64Z+51FVGL03kj4FlDy0Z2eXtam3/prT94EpX0jbL0K//ReYwrfhWdNQCfQVtuSyuxmJU75R2ux6XjzzU2UgRUhsrm3OhN55l7hRQW9BNMlXczqUPQjh206spYShUvCRD6482qGNzbzEnTGs05cVAZ0RRTYmymq2d8h+H4L++ObXDcNFj1SEHZj3VN/xJWiipvjzG/z0oDKhWu5SWb5+9wBkXAN43Jjvuf+DQJ9Kj6oOUBR83OXcNP3SiMAcLGJkwk4F63CILhqS3F1MOPtJjD3bvuV73C28sDu4LmdlYLYS5FjpJrIquWvdX6GHz3nqZrteJL8+2Nx7oXm9rWvvId8VX8CWi57tETmiMTZOcyMTjW5cxHH1K/OTE+7rcsy+cmSppSoIdIjvscvd5DLQJQJiqic5DIy+jSMipoDcW9HB0YuJ26056i0SkK+/OZO1YCuMehw6KuiSxE0ax6YtjkFaMugUByAvOdzCAU4Heo4Fo7PaLAwZXt0SznWrMoUVW1nRU9xUZDTuQJc2+zIA6/YFn+bU+l4/yeoEuGX9sZGUM0w48i2/jJ/FX5WZHgoClval6deYlzpEM2mRB6XXuvgZGEdJTUvkZXO0i1rnwuw4vz1A2QU8BDHpMjzfQdQBB4ecJ/3SO7TnVhPPeWRQglJETLWi0+vDbvuaEN7xLmiTOCWQ4uTCW/5Rsu6Au/NwT3umpIU8rAaiGsB3cu6g6Kwkhsc7QY+Q7wlwymGjeElMbfKo6JawX1IZzrzC5zHQbUDWPXaJC+8KZXh4CUyRzJFZFRGw15QH6v+evV05khI/esdbMHtBgxiL+thXUKaFo/seW+QqW9XutK++vaOUjDinSiS17rQrWSKPvpoxibk7pc3TW9eMEMARJJG5aJDU6qa7be48y3vAT/nhmpS3bGwaPFONZYRU8RXPpg8QP3npqqyJxS6d7MYXICkzey3YseRWqtXzWhEHvnk18Fqj34MN6WS1itHo9BeHpdCI3ADmDyfAc03INb2CMobq0/crSDX3YP7JLGsr8rAPJmgpqo+2MXwXIHJz0M00twFaqjKJHOnSria3onHrd0eqdTTrO4DPu9Ntuj6Jpv1/7FMaWTOh/XcWHkZEa8SjwmUwsxj9sLyQXWAacYp0FR1EMtI2VOlneqqs9mDspvS9DGcmjNdvQgCdozIXdxyDW11UKqUb59UBTRfUBSqhkpbl3wbHOiD6CYdcbbsAjB3e/2+0dXxvZkmhoab/twBfXFft1RqEXaw1XJwAVjJNms+03VoB8J9Ydac7X/42iYfVUBoOBz06j45D//NZl9Vi0PY7DWgWqU9vJcnnat2bp+kOfBtNbY4wtHA4UY5B54JodFnIaLSD+mPJXLy/jQoQBy5AbrnSGgHUG/t4z0Dho1x4wsstjg7T/9uz70RRyarIKdE7BZ8lqVrjljbPMMaQrE0o36lAwy5N++OrIwx3ubXmD0uqcCz5am65e1amX2E84Pfv9GqrOXZIYwlR1A/M4tD9MclTsLkJ/jrrSkDA9hFQ9/BM5JANulQDMS79EhIYy8PcJf7dmwGgYPVF+g2qVmvJmC49g+o+fSCniYuISagQCBRPb9B3UlWWnngnpvCp0ZeMvvfgqbHodkD8ALkF7Hzw+Zf4Uzu5x9wZKxB2Y6zWRWXb0BV4iCfFNHVj/DGty5Nl0RXO6DXzx45giVcn+owlwKOw/IfqjMTTEzYPPqsV0ZqIC4XWz4OmRhp++3GOdOpEJl7DE9MOLkQYeaA1t31NSf3Iqw2FPwAuvMlGWvamUmW6mqaJSLnQmbp5QqF9ZMHaLzGURP6T3zmKQJWHtInpFlvwN+EKOghz8jOPMtTbSo5D7g0lGFGIGV2WHbTI1puRuMj2Eh7Wal/LLozqLWTuCpWiT509A90ZHC38ZVSfH5CJufhFwbP9qPLkkaokOAHga77ylo8QA68jYEsAHgJ4DeJv4OZ6ikq+cgC+ENL43jDiCW+kOSGxxjypnIOglturBG0PgXh67lFIGFIfWn3uDcKnjCJUdXOAHK+wYf7asXO93ut67aiZU3UFWgdw5JfczrHOXQPM5bNlA3sqDsVzHT9FLaWxrCLlAkSLefBZ+NazBGjiZME8HryVoSOUzmBTGIJRHod2L5cmxoVQrYHYTSkBM3b4hpLRd6d+p1toMzpnx+XrbKu6H+3d8rtA8n9kwahm/MeaLnHkE3J440d2CLQDGnHAVJO1m/MhIaTP/LujdH/ENTxYkyJvN2a/YNCLlAlZsEXUVpB/ZNE559lD90PMPedErslk3JvbYlCr1SDEggNmW6y2AnO0xm5OjesJVGCOTimyqthBTIJQ+rgHXkZSck3JnHcYEx+FI76nYidd2HBgKq3uR0stJkfE3Y4Tyhj88ZsQ9vUvlOnyK06Ie9spJb0xEl+7SAzHOAi2P2FrqikfDGSvsb09ReGtHytFYul+DMOBCzDQDDTV0yRjXTmjnha4Rm1pSa1+RTqrIrv/y3YKsjMqaVnUgdcqNGXeqM3a4cj1W7uLyLV3a0cUoYc2UkyfkRyQ6rVzp5Mjy0l+Ddh0eFdSEReciFTtqu8mippdwn6nI17OLGdXzA4BptnLyre4v/d0zbiuQctnITAH9LZjaEmvCssKColY9JzFLC5+Ig25ScEifD4WMNf6NYB2YQ7HKK5Tky5pFUr2ON1vKy3o2hlujDyl5H6tj7mle66LubMJDoPdVu7hqfLOHPWtGaybjRifk9ygvZs4776Efy2gFK+9s8noSNJm0DgjvOLQeyNejig9RG/ZQb8G4+M+MAUsjyibdY+/+e8oX8KWRPMGR7tbbJ3D/uxObqRq2rddzGaXRfiHBoj5IPMp7whyk5pKrXUd63L8wEwvNI6A63DXkb/6bYsz4/S+o+c9WNBgB+cgniW1uhNpbhZsZvKJ69J0PWjq8psRMn4LVoVDeid0XI9i8NPERquAKregOFtM4le5bjqVr/eeffV5FO+r8tiMXEjwTfSXDFLbSXi1Oeos2tNdSKhnR2zcazoS8+CfwaSDX4Kk4Si1x4yeF08gn4plANh6reccG0xdrgELfFvX7kMcY5iKsSHekAw32Rzk8rXkIy0Aj2ZNCBoUvzohQ8xYrmHkN1P17ZxCmePY/hc9DNC3Wz7OKk6FymXzCY1RQiPCjL0a5WKZVW0mE0CKcoN7lOrcyjEnogv1w7yIWzFplIBfXyAAmYUUwTiztChKm8Q/XKrwy4o+qNtmP0RQQDBngurutiv+ze2H23t9vSMcl/ylXlcUs2R0/CQw8VXzSG4fFVL2wqO3e63H9q/t3jjeynBZQV66h+HRPwsosvIMKEnfBb241L2g6v9iST913/BcPMwUe4u5m9D2a4C7qxCYCApxZs8GLkfy3yH60lfl/3blp6kaHIg8nt5bs8d5L1x005DrAAAOf7CtTE+Ur5XeeURJErqCpJ+SzIWB/kn3sRvJ9MSwwFaAANcQxRmBmQivlfXFh0O+yeDnqOtJx7XnGN6QwtLNDgd+juJHMhNn8+wPXuGeOuXa90ByjSdSh745U6+u3v2UJuIJYB6rDNkrlzQv170Xc251Io0TPHeKqZ0GQwvUjWTcroWokE80IS7vaBmh7bdIYekGyuZ6HGLAiUs4Ix77uEGzSd5U6C0UxyPwEeuHAihE2bR1DZ2MtSVrkXqx//VplQW5oNEfi9Iibc+vt5xvUnqjFb7XyqA2L5lp1Rkt4JnWiOIzcytF2lNdYC+fozZqtUlPW3XJZThM/jZFA48haMgsRlcpJED4AWH7sdJkKzci1NV/87hAhmaz1DqEzAqS5ax+VjMpN9a3hKL1Prmigja45REgLQHjznXsZDphiwEEIrN2iyM0AAbHGT7NpEtmRG5EGJxISYqbxtWTagjTK7D2pcw59CGD7xmy176lahtOtRNFHZXRjawQDlHVszMND9Kd/j6M8cwZ9VFU7qdzEzcl2deRMkS1S44LILOinkvrXJ6Y0YH19mQ7NtCfM/sXpGy+pBrVEc9G7Xnkh/N7KwbV39RPcLFIegqjpfDqAuLqPMAu4XWztYPwMyQfdFDBPS3BphWjLYANsB46CKe6iTCVC/VMHPEzURE4b3vJbVM4x5+3XIQirawf2bftxjurNwF350pNxoyRapbUU2jatWGM3ut/gCWwZRlZVtiWlb5tcAMdCAXQylN4Nsg/+P2q1+wjBDOGezcro8/leK9wswIJAtHRrsCs1XPtE9Cbt65r0W1CSfE7i7iZ0KgRJ6mMtx1cxg6YSvpxNRYMya3ysgVpHBRdyfmc2S890DI4rsom6xUHqOtdJqw+RQeJrAD1IpMKLsEMJFA3oP1Xdqjr0y0geD1h9erl7DSmMeWJ9xKWZvpQWB3w/sYG43N43twdehLD4YqhwzZwir7SooyTI5Lw5Um2kcpZIuM9fCXx71Pt0NzqUPWw5a2GxUF7MGqjHI6gyAMB4l3hKzJhpPjsq2yzw2OZ3Imxn3gb9VwGluyMz4uggiErrNktEgTh3jJtB9Hzy9odqC/Sj0ESaMVmqHN6/7u+Wijhq3g3HFkRBbIjPWT3RwEGPRIje1EY7M0WWL3uSnKASQLKjlwxu6fbrobyd96HZ8bSFl6X6EohdudiK54DJYA45keZwdTbJItNRZTEN9Awkx59Rdrn32zMC/ya8gHxEYu1F+dpwb2rjdwEZhrXARGs5eQzsosCMxr9eZxDnE3h0wiD/E0yy+AKDir/wGg4Gg5RRpC5Fz84MZwkwDzdEEXZ3Zrorg05NTFqxRvv8LLus1YDEdTkNqEwPLUhTFB6Fa8Js7FaegPCeU7rvxDfCyikqx2D9+EQHoYxctjeEBdbdfaZbCd+sgCWMuTWoLA5Se4J0KcbN9Ez8eyKoxJ4lYpk+XUxztWDibGQhSbzG7D/mqntZ5G1o2i17RUY7Fc6/bx2C69xilsUHYVSL540ERr2GCzQ/fMgx5fZvLSzy/WasOjdMJK8qRDWjYM3X5f/VrLjKA/eoLZDmwapJSAPPB1JfUVmiZssVQ/RcVElSFcZnhZhGw/i57rQ/mZobsbFoWYDlG2ShI6Wk6QD6Bt5NdJg7UGF9wDWL7iuhohFEHs/GCN/xuCbIcUctYKZ5oUq0VHJbHglEFtNH75PIr5gSGDu0xOsUcIa9+8b5cnd+ArYbpPEjQhIoDwQmeuYyA/yLxj93y1JWOIDMsSLPuj1pkEOBLApMuwyUkBcGBSDHmlZdyK4ucaqRLBKOyittuU0daH5A6EQz9c0oVUs+mZ88KAkKahVnqQdV8HHphRnBjvzKAnT4bBMQ7KS3aHlb8Th5Y4R/XrNAJFceKXd6wAMoiFDE3GYctuFz4fuP0W1AJRs0p5hnScF9+ncbIGkQxg5gRE7xBfOtaWdg/Tss+CaukGK5bxzBtnnSHHsWvh26fVEga51nscifMd4J0M1VGdtx0Qip7nqD/EXGeRl814ZuKug4oIS1m9A8dBFjU0iOQeTH7LHv+Bn4pDhn2NF1txEP2R63L81p3/t7oMDBw53sWhmvAgifkiD1LGrd56E0smOD3cLcfUTZRIuh1gvYI72s2UxZv4hdpD8c6xKp+1e4x0sA2ibcl9F9515wD9UY9h62V8rcQKEkRmk5ejNw4aT8gOJI7h9YsmP2DSGqe/85TQ7sS1Ddt8Vw3ifeE2EtdiuAP0S+uHSTGWDK3OUscIYA5JkadP3T8nkHNT4xIcL8LdzaL21+RHZLTRRzopNDlfMXU+LnqdA09dwOxXURBKrd5dA5XBUOsQMwdPx4v0spbwd9tWH1QvPnlMZC4l3P911sq9bv7b5gcBnEkoJwdGJQLObBjfQFLM6f5rKkynacCoIQzgHl496UNLJqmh4C/YOb4Ax4oO7jlsGmQvJ0znYgQDJl6V2XT3VKpWXNDlcx4290FxIhM8j7wLUNmbWZJlFpU73kTnc+OhnkmFthLq7Gy4cJNz3N5osIp2ifKATdDw6RcSExh2vdkBOHPkzYCrlcDVGyDc64teoLtebzibc8BoS29cmXFlzDHXhrSDnJj4xtuVER5niXrT9VBgK4vkNeuaQzmWcaYzih6wxTlrHoy545JA5rM/JeDlhzyxmlhJAJVmHsBzTYKN01lkfv894J9+6U+zTnkN2YTQ7U0dZDa4Xs8cQY+Zp9QKIK3DV8AcIgYXQfZlrsR7I8AovfUiGBQ91x/okyU3qnyzcmhT2D5G/HBvqd7Ao/5iwc5hct/WmAKu2FifMb5z+qAccy5iX18RfWfxNinxP7cvVncUYWzCNqynqy31P1JxlQT8Efb7MlYmLuqKB7fb0PhNRV9VWxrgY/VxssasorQAGl3I7rL8TQVtt//ObTHmbyOSJPEoVhOVGB25NOEvs+375MJw0BpLSXYldsxS099zIL1u47rPVGVlpQVGkBQ+4tGd2Wm/YXRUGjC8urLxwAmHM/bceTqWrjD3bFVMbgBwKvhJQfVDdzCWB7zNqsd4D+qLFQ99SDMuDIQNMRK4c6QOuxgWrpSeTWOcuLcr9V6sqsm7QznHcoUpCasqnQZfCdo3YXbp6c10njDW9n1LbXXT9Fh9L9aviin2g5KIxQ+4riyVVsRpBkRrHLSJ8BgXbW6m/kDM/wcCBb0vWKc2sbvvBQZD7EBzthH7aSCNgyv5t4bbtxsF5Z6H75vogCmyk7Yu8Ua5AIlcVoLdu0rKIaf/X4S7l7Mn8ncCWbwPEdyBJzC1m4gyALFZlwnTTp10JUW4lNLLZCs/itBha9Asn/6FDXCE1Vp11akMSGPyMv+2yLgoO9OuwxEjB/Uk+ruLIHrss0k3tV90Byc8xiAugpR2l/XsO7OmER1aFUgVKRq/lPt0ztFIlqEyaFeeAnT/p+12R6/bmF8CqKU42dB0ySqwhulxqK/8UCgNLoXrmEbrXymFB/f3GC2FiolNnH3eyv1WiQKzZZaTMv+tcN7MXIvwmntcNS/TnbZE9DSFI4EPfPyb8uijXayJmvl6jI/iIhWGs0XPU0h6QqhmubjqWWNefPu9BGHg2+Z4oWv0Zly1OO/42z4Mx2a1zv8XNvcnFCp+1tQFf7cUGSJdcJEB1HIobt3kGp+wAAa9ZUigM5R6kM/mb9mYL4uZbht+diqA9drTBAQptfLr7aotiX5LPVh2tQaYf1LthvEOro7dAk64bqOf/ifZQUqa1wosaYT+6bK6tkqz5s067G4zNvNPUh0rt2MGIO6cmT4JzSNkWuSHIZ9IJapGM3I3b6kEhZJ/99s89mx4IqZJYrvQUw0qcbIcNs3qWwlFoYgOE/uBRBLdr0b8wPn7g5IGyCuVTh5gJmUQQs3GDDQj+jM6lHAwQPniefRqdrn5wCyuwanFVmc8ylhRxMNkNxBI3+eSqmoqR2U8aQMe0hpc8DC2Wke2FsajA8Fkk1ipr6VgEbdKRxcgxhGCWC9sqJpR1wPwxnQ1gR3Eb73a6zF3dpWsu3IBgfiYOK9sd5okhE22bCq0ctNQJVY87xYDISVZ5aQgFkEre+0RjiOg91PldR6G4de7hydvO6k4vr9g2pNwwTRaBYLNXteAcVCtyD09GqelfUrZZ1ZU+zMIAmJ31GkcMLxoXmTxTepeS9RWj0MblVfPkEEwHmzExk0FR4UCzzufz+OptAEj2syRZNvE22nz3o9PbDTXYDOW0N8oQj9yGVUYEDGnabNy9toh4SB5J8P8lRypWYMGIyEKDRkfcMnJ5BojQ3oTTgA75No8wQbrwJ1N5KaCF30WyTT3C2R/lfmSw95FbTVnLlcsSzctahxaGaTQOK7d7E7rJkaA2OJ9g/eBIl+YiWjNZvm3umUlAa9KEDItoZ7HuqAVbOnTgWuy5/N8O1zVfFB+YkuFhmnujpWxLlb37KaAnTAuGkJuvPoztqJ0lQeTApPgnmpjWH2aD+d8839Eu+K95YSY1mW19ZR82u40ebKIu0QYXeKGXaeFfu8yCYfuC4DwY7OU/YcWVmEt+zjEDL/iGoeDKobg2uoXJl8c7fD1gsKxzbyM5vakAt41pR3l1/UNjjbb45oK4eqwbEmulNJaCLWv4RxEbmnDPpHkEAWBaMQHGq6DhYwKd1xtzLYrl/+S7zaU9kG8x/YrrnvO3yB2sH1H9bRQVbOtXALGi1UbQ0Y0r/bI430yXAczqDbiKwFvKnbCFMv7fonUd7LoxJp1njFiavidrgPkG8q3dxJMLnacvmWyRxN4TfMFNsdrpQ0cnYAU+eNpKd1eJ7Q14UrfbDkU1FYjPXTw0drLiB+34W1LOwq2Tk8bIODR9HDZWzqKXDirfQ41UTZeMUZWakUK8Ca0EO/qJeEJbTdC35pLnjQahHCE2gaG6OxCkQW7qFXOON4xEnkxko/hS8ZHw0ojzbh3T/CtsLDaDVzQvj5K00+i1cBSUpGhIwYcw2ROqXfZjwU8Yh4IVY1V56HUjv4PT0QUGUWpCiU6BlJ9NL02ulg5+9zl6k0k6XF4jRdmjTRmYJ7dzzHLM+/89BmBMhn+joybRQrfkZy8/rVY66lPJtIkDJk4NdMQkb5inT+VUej/RaHi027HuI6f2QLRgwVuJ0Rm0I9v1VTfphcFfqyO5qfu9OpvOPbWzB4qLe6XfixaUyPg1WUnRw854hfHVISjKKXM/SsdRnQOGzuQ/RVVhOA/1Dsj2leahi2buCiqILZON9FRfu7qqO4euX5HWDc+m33+H8mXstHZdL+tezUBcCKTUm6Mv8rVHkGyUrUqol+cQ99xez00HTHpsphbxIgAi8vxaOSrzkqSkXDpb0FguYbLaEylSAZae2z2kfYE7Ct3ipWY+Qv7DmO+lzqIBEi5aY8ROt+gY/piQ24H1QmHWDUAMvjJIFI5wPtf9gUACZaaHjhfEJPUUh3Bh5uZvXywJ3/P6r9Y2SyBLfM3Opem8iF0FlUw3PvET0pz1dmma0JMZNnyCVi38lCeB5Lt61pweqqSBD7amQDxzqNvXp96/dQS6AHwFyrfqAU1LuXzkzAB/T324WEQPtJbIsYM4v94h9yBEJTRKOz7KiGkJOeXyTOUjInuQPLpz4g8/28oBq3JZlD92yFNPHaPpZHLkmSHndHQNZb64PdokHY03HtLzIBuu1Grf9hLiLACvZMw6FeFiaQJMsrQYdHnUNOa0tNF0GuBUE1+igB/wsVSvRNgKk4zqccjCJyCF+kVEfjB2s0eI2Ra5qVRQZcIyXCteVWpDK8cM/Wt5dtBdijUjOvb4B24SUqlNuWUemnrh3zn68Nv0zH6oD5J0W8VJcdcm8W0hj4VnrTEMS044owCaWw1qe+az/Z9ZHv/bddMOQXmQBCKhJqnJUsXdeBQSDYqHJxh8XgvCRssPr64AK83iCkpC9UHR3MIB1XdTYFLWt+YtnTU6kN7rDHNi0sVRARTZGA+XNXs2Ak884Mtek7wLPnf4RsqDdytkLwZbtnVECbKLr2i7umylTcExbSXyBCAok1ylQrYC/4GkQ0bRrjKi2H3srkNryAO5XJGm62vblaCywxglE7WZ3FW02XAWt+vQEYD612zRzog0li41oYM5jwAHVwJbvN5Sa3d6GOW5/pT1PVaWel+C35SbHpmjnzGDpO1es3AZdhZYUXu2Mn8eWWass2cjb6yYql6jgIn/Unbyk7f3ZoM8YLHRxB01FtXsKpld5F67GT5nxBexh5yaM7DKXOSSNiXsYmeC/PTd0Ba5Va6uiabpNFQsUqJN77heg81UDuySYYdVaSaOa6HdEkyAvGoQT4GXyoNVuH/3ksMbV5dsg0qolk29CqOma/+p3brMez+Hs1289q9TeuBL6ZPdy20xgus3UAAc5GVVx2NhciPsyU+LXUsed3nUHBTomu7vjqwdCaM/f/MT6EJgzs+NFclP3EGAUIQGZJfznr96d0ENxmXq/75U/T3DEpDMfnNjdK/7CzVcdf2lRG3Ft8Us2yxQhpm2rYBDQ3NbhPr8xWFP6gbICQDhW/vu0mxK9CkdwmYbZkhMxV46ZuFt0Yojhl455ObfSPfucVVSWBR0/LMlQhNzQHXUYViHCX8auM9AUXZ2UysCkwZtB09h91iZxyxmySoNuB29149B8DnVnUPZZe8aeGyib2mbkZbIptCOzvTlXle+yiwQe+a9dN9pLf3Ft1OU1VwySg8l9Hg590VNT3uG2U2ozEZVytKWaCBwySnrnoVpfK8hAM1PhqjcKIbhjX5Rwr2bidEjd+MsOitoqLIf+fX1UlJGSXcskBv2KAa4K4EZqbP+pQQy1aTrqjTTDTk5Eeb/BmXatpm5vQJLobcILCRi5IbKwyzA9JdjQf5jlgMgUtVJ2r2y9+XH9Eq/5nA97huF65lqmxA074QssktNMumDYVPM5vC80TaG3b4yQ3jmCe2GhUGSlzp3wCV1useYTs7gNLidsrIfVqkiL9jjnbwx4iK7Y33AbFzp63h3D3IApnjTuo6VY6i1qt03DXz3T3Ser1pHpXpoKVIqELD+IDKVDOPGi9A1Iaiwv+HpnKxO5xPgpatoC/cqngJADH2i5eY9nXHInHt/lfy0LmqaUM+LFmfMpLv7M8kBlvMO9Js/IfdpFUQt7J3lcla7szAwA1ksFX7L7YNG9wO4NjQCS3mIY9c+ie9LEloWL6MI4SOsdUuQflZxJIyrvmOpYX7WYdVUO/mBkVUqS7oplw4LpXqc8m/17WtnOu8KerFfA0kHz+bD8C/Tlf4quJsSn4KqcoEanSw22vEUgFnBMMFrxer7+/3OxQwJbh5dirPtgyeSkzpGd6yWShs6V3yXW9lR6EpX8/GKtBgh6UmMh4qAzNbTHjlt9Yy8qlXNXThShZ46TSFvd3U6qO5ys8Uvn3yZv6nMxLWiBNOXrbUUGdBrKYI51MFnYSEpbIAaoRVNJMJ/UNX1xBO2eLM8g3Z/yCel9gLcDqc4fLMGcjU/omL6HsVyq0GrUylcAABotvWbZYYbshqtJ0xqqR2fCsSlaJdfDU4y8FsoTijeayly2aTDAp/nyD7ewWLxFfJNZKakDz4WOlOUo5lBGRD95oLW4N0JvLqr6uGlV6c2SxA+fhNeEWlJ8hxBhpsyMVBfUPbwi5wO9ai9fw+z5dfV712MM0WlW5aqMJ9Y9whxoLTAy/I8uay++cdbfCrMDCGG+lXzot1735lZIEMydAUPSLRAkf7D9OxzrKbD8Q3AbeQ8kilTAB6ig0vIuD/QuyYqG3FCUcik1XGqD2g+R5M3HX5kQAWvnNilM0fLAsgCbEGICcRIDnojecODW8ti7G9ZCrUUaWjftR1x4mPr8AbZ7XAfO/fBB9isLrLyt3gKu8Utq2hxR//SRfSHxyasWZ7DIRH7h8PIxPYjLoBWNblJCjaKBgORFvQeybqIccOV7zBp5+HcprEvJdlvjJGd4foIS6kLs2+kOrwPP3tcYLhEzcvIwwb1bUG1RE3OzdNWcYZrTlrOTnKnzr+0qXI7jszClGMac02HzG+0opk5yN1bJK+pXeHlTVmPF8VdMefmY7N5nhSvJsPBby+5WB0Z6+XSulvh5xDPr7mbWoXkDv6vZ3/9VwT93wMKUM0kLo3DsAyTi2adFmNRlAiKwaHTqSih2snOyAdpyVm5z4/adcx+RTKM0YY/lTgTai2WV7/k7/sldqyKDajk5Duia3ZllPs7Ib8jFhz4yD2u/HR4Ny4cJ3OtMYvcVLk/qu3iHthwtkougjA2Rvov3syyVMkJawUD8H4FOAEbkjzHrzTlLyAB5RxHaSa215WZsFL7+WBTbdHU2xvN9Y32GlSzMGMM005xkF+2i0/NozqaHl3ALfx1LZag1NVmX6jTLJ/l4TO3eOBnNlsFpxzJdpydFd2ilVMD80DlYatcGBX5p1Lag8nYA+nyfpWA1Fa3aq/W4+OPkYlVqshnsxsToYhEv++XHRX8z16SbJBZvIOn8vzN8qBbmnbVB+8zUaG1Wzi5pE+SXFUAR+Ag7fcVV2wGUkZLf+Cl+oJWYP6bSz5HTvwMTlxjag1bi/G5DR+VTT2Cp1svlmFEcxwql+/PG3a3MrwMd2e17RzLtYTjGJjNLSJzDsKSrVutP/gWaEfmvE//HWuxrI/TnSMN/mZBT71h7xSkWajxPEuS9cuFnEH6eUd+xoJUQFTDXmeP0qgdQCdfcr0NZ4EEROyI3nGesbz2CBS1GxuYmT0KfOI+UccmoH1Jay91/p42ilZ1zYZ7cwia/0d2mTKDx8MWhUHfj5/AHQ+xWr2nDKEW7PEvY+iI3rVH8HguxARBP7+ttNhTPtRwg/eHMTttN8Jx0l2fKDT97hxnzlhWLDHcfUA/BxFa2WVLEDr2EeZ4nD2J8Cl3GAKBzHQCq6N+xWMxWybGy4WNdJcxR3mCY/fr46sJmgIniW2i4x0ddSo8xXmOPpBa9aAWrA6ZQOtZzlUgV4tBYxkV8uo2n/duwJ34K9B6N+I72CD9DfD+kU+ZcwEQ+0BUQauBqixJ31RzeEWI+TYDaBRvw+EIiAXLQ5lvAvA9/FWk/2gbsSIJUm79VNRNw2Pt2ajDIGRhg4W0X3MB/euhIhl5t8aQGfD2PQR9BXhtdRl1wBB/q8Ozd9izINmrTjDzaQbA5EoM33l8q4flTfzFBJ8zM1XfwkqVSgv2aEilM+ClTeth0U0FefTMMFUstdlxZDvW23+K49bQj1IZ9km/nRfYKT4L70uAWX1DzRSozWRAs0j7xdsYkHlffylNmHWDSvI+R/cBZLgWEfoq2mAAWrvW0Bu/fZ7kU5Dji4bJCs3AocxETbrf67GbDKsHZQnTIvrplJ1Iop8lRB310nCNSTBg/Q2jKstU42Wbljc/1JTpMiz3QjuCHFzTQvabwKMVHYq+GoJfQnqSRFgkt6T+D/C07BZlXXwaVQl5ud78noat4JCrApbEE4dvtVf/SOnZwyo73g6TZ6JwjkFW3+4K7mGXn2v0EyBLOY41ZhP9R6kOAlnVfANGpqZkB8aIZwnbsj8OSAWA7pVaz9z/6BI7eDVfJ7Tsd6B5SPMh4s4SBfn/KyvtnE3zsYAyf9ioaq+XnLCxa+TTtxGnkiJ90mjG0ZzVqZMoP7aXc3LvdH9gyL/OD8h4VjFExvK2q0aZWQxbYW7tzOQh5oVQTm6vbqCpR7qLKpCzTroEtB54epYS2yoXq88yUBLV8lC/VexVfk3RpuHUajzzKn3rryNAoc7jrbCSNPC4ho8PxcYkoTplMujGFBpedwEJ/cNnPh1gooeOMIVTqF1e0IP2HFzHCsHtfM/ep3KbFHhjBQoUBJ+7oPpZmAmysoFrMho01ef9qqfqXf9CfDr9ZrUgFNOKmWu5ABMf//RjrG/e+gQJzZ8A9L4upzQ5ursth38NHHdgwW6ig3kCIqYDxD6SCVcrH93EuVXqHEftT14Ds0hmNLeb5a0A7CDWKop4l3OcanFj04A0aANYfOKaWRQc31MlzXZWXMlm7kzg54LFXYT6QzrHoWW21MxKODarts3EjCDAgyHrwmhagamKmWEXSxD8DBPMTCi0ZS20gKT1xXo2pmYn5GDukcPfuQFvdWCjkouvdLD8snFqvtJRmvs7wbBj9AhdJMdHkotXxzrXEcTexmX+qxv3ZRPq/4D60S5MyQO/+wliNqhXA5LyM4gmAEtFFUXZkZhqJZ8QvPcF8sSitrJDrJ9BT0ALQeHBnP3gHrOmdYyFUtscJEz4bwKIanXeAT3suN6P/98T/3/oInrN0x/zw1+hCIQ8K1T1sJmIl6liUnBa5oHu9zNV0FXL/5A7gz9HclZ85cwQeQp01PlkKrQWtOzXMOVTEoXxjeMR9i0bJuekAjZB5hCikS2n5fQH523XckbgrJF5tIIhXR21CUzUrsVRgYKAjruWFJLDXSRuSUhsp8JJJxZ2QvAS17ELUhkOcj9zEDfFhFm4G8xHJsGgWEh6Whdr+0HPRdomGLNN66DuwjGvAkmNfCSD67Q2cPuMDUReLqwor1qz1WplrFGwjelvAIuO8gExClsvPqFJU122JaxIUCuviJvGDkYpQT3R7TD6Yf+TIG7t5MnfgMQKwY81uT9up+iTPaEr6MK445oX2jf6QUJF9CTNMjk8YicE7QMmew+kKMY//7BZgfOni5zvnE0Ks2Ew6LOfCec9OTrW8a4K3HOv4fMVznyiE24YLxGl/EGs1oebQmYisjfzf2gS+mdG6uRKl6Xk+VzudMMwP/PjwmjO/9CZeZ+AIl8TyifioXZRtpW8dGQeeTOu94ExZnoL6U/7MdIX+WHZ8EU4FZP7UDYJMwb5wyd/4BnQihy+tIMTU5MIE42JFExrLNRT3O3tTreyiqq/PB2hVF1jtOp6bXGCa4ePEP+yZDFbv/nPsIGFLiefSk+5PoTH/XRK+9QdcHAAnacwWTtfTM+VbNfeS6E5L+470al+WOU/+t5OIBYXQjFPXO9P5fg6JZYwKDO0ksX+/v1FC9wHElNXuZmRFcSjNKaZVzfKG4cxnFs7wK5G/QKcOEaPLgGysOC9Bc6nThUvZCjYf44McsHi/OTE0hU/fk9pHio4QJl9k4mCBqkwt1lFfn4uY9PT5o0CAUxNW30phwDwSujd0P4ZH6jKbW9XM/LHUXbqh/2DQssO1s6Rn61aqplaCNSLRF8kyKqXJFw+vb237DJK1IFe9Y12PJuFPCKrqJ0FNTKcH7stOfuquwWaba2UA/rT3dHiJ3kdzMJzMcTz/m0uw+Tlzdx+d9qFGygmuP819tNVZHleDdAtLCEb1tBTpnmnfdD70v2kvN86r4QgmtjcILHJEjbCVCkAAVCcDcO8q81UrD3+pn6igd8+uGM5ydSudTbs7puYzWKqKxaq94DjqLme1ww6ymt+HqM0RD1fhLaCUeT3P7bq6LrZjlBiD1YDXojoeEUVK0O8QgppLYexrkrv60HzyT3hYrhPxm50szAsMTfBH2s8XF8P0fw1s11oioq+cA/+dGevXySSAIzmyAr2B+GtiGMcMsSjtbV8/uNWrRikaw4XjUM7WVR8BW7YeuCMDd/YIG5DrZsmnbKPzRzO/EYyDcTEqdSE5gOXtEuxAdITmDrDioI7dsaWAJOn76aGwXJc28G2XMk0+xuKfKyJJYWal3yKfNzYyL+j2So4Iqvvth9K1LmjOx3LM1hoFaLFdL1Imt4t3Pj5IBix5LpoZlq5IKTWlqXsqyIf6qeyzX0aGJET5SUGp7qYdo2aXO+akBIjZl+4IhEfzm+RXasI41+cg2sIiv7RDrwkNoQbXRjRjWKgkInmGuHzAuegkOHNJ5pi8Ig1GSIxLebwTUNrVQdR62rMdSZO4zSlAibSkRK2aDtggnIpO3aZi4UTo9JvNVp4jNIYRM5m0m6ROZzyqkIjtvHouYRWHGvpnwsfP2e85hxWIRoc8Rv1pj/ZLEW+3ikDBSbcmMq8L+w8MrhfU/oTdAR4XoZhWCnDeD8WN92qou7CW54Yx1ykUJI6DQnv7w5bOcrWIPNdvg6iyOw2NSgfAdgzze59u81vgoNxTFi+A06Q+5UHpzrBLv588nG2nOKS4MCz9wKorPirXiVSzlUL0ZRY7VjK/ngo+m9JswsqBcBS4zjBbfGhgP3NG3EEeZIubSAjqfezsXCLmSM4dNJO0nHAeCZFVr00EeAB6BqR4WB/4Qk+FdSccSoGDzui62GSpUlKK56I1RIPLM+zLUru8An0oieMquVU1fi3/GyIPgW5z5SVJ3VgePny2lvirkNqHvkmsJQY4/XRFSjire7xnRRSjWSSrBLMgae9cml6KHqVVFiGtfuS/2/E1SK3/oTgkrBlQg2p8vt1XBr4w0NHsnkgtRBrnkRpc8DC2Us4SFes53IiDMOTQSuCiKV6AF5BjnCIBBu3s0z2oQ7MUIg0nY7oyL9J9mlAPcQZ+O3v4tYxWp72AYZNuHJOOPG7+SRuBJHajE3CthzLTg+oAWwj7EG06dCbS9FrXuOJuNYLq4dyfXuJ4wKk15mlh7wzRZ2s1dzVFbz6nmJ4Mbw8X5eeMn2/pP30iEhzykgLDpIczM27eUUBeB6l2JUttsP+DUg/jj0W6GG49pYiowgkbxz8wNVl6Uku5HQfA9wxoatKLfWhvc/AUTV2UIoOWg8jy7Deug5o7KcsWDs5dOLWVFCqVKO38xmOoctT7pPCmEMNwcb9TdH0aGFwCRxAPLIqabdEuR51G12hHJjYpTYBMrDt53uA8m+LTYpiUT3CpJ/ZFylVgXR3vfYr3KYuPI/7/t2UaHk6OFPnUaNGjblQJ28IRDqhvIN/l7J8FqHL9+t4taOF/YLdknF5z1m6AFkLaBO5SlWkavcC+nhTDjaLTI6WbN4Y2nsoasrcJY0EMo5Nk3ApRgiDAslM5UHtGj7uINWBoos6GZNxEKJ6HFdpxs0+yeQSzLmOJBbce+AdfK9ufvOYj2rMLgzXwAIdojGge0eDT88ljkUnwB675TX30ohug2bdfkDDzOe9qVRR6Lk1jPsTRd2OAiZTuYvDNoDcjwj4brZUU5pdASlSFyOWoZS1qz/V9fVeOin01H6BL3ayiz0fiPRLeXqn3dfZW97GsT5xYUtkO1KhSRRdpNGD30+Ti6NuJgh5kuX006CinzSeIG7xN9Y6RROtJA1xJYBO3fGh2Tl5SusJIALlFTkbU3uTezEU9S2QTw2xHjqLVgBVwIpOTKGCD44GXq3KUQh9yNpKF2OgWqsAPUBKCgtFI9K9QAxZ9DAGUftZ5JwslmUcNb5WVNSQUxSjmfkgD34v0rt/fZfdur+4BcQ9EFAGNLV+bP9WzXnhZgZDa+utLrOnoLWcM15fPVaipGFEh1ohsdXJJH7wi9VeyKpL7x1+OGrCfU5dG1K9Kyur9+at7IqcprD8J3I2qv2zRI/uK0919i/I04R16yHkaPQ56shZStrdjtRDXU8x00HTq7wPDeYCuQDvUaEE7WcNuj4+oXod+e694ZVhxUdSygfUGbK2WYXkdl8tNnqcycUrxDuTpYVBKBmsvpGmhQxcn4xUHanAdcZIQ/zcESVBk/q556rw5kNNUsm5QadK+43RRJWoU8eGXHOrc1wAKGcBqzh+j5BcQeewIJUz7eLrEr2yuVCuYJEWRUyfe2wtEh+5AxiDL+FzvzHKHZvWR/J/oH//YEsoROvf7mgKXbt2PJizEhWS1gvZ1XcRDVdli51pphcyjRNaOF/0uBrU5qacV5JSBtewFF67x4NwP4D6fz8XV9i3bprtsN1AyM1+Hm2nLzHOe0YBcBMVrFVi9mNbqjW6dpZN6lFDl01YiTKyEW+AuDxfxguJk+i4byZttQ4E76nrd48rnA6WlsNVrnNnMaVDLzaW43S700PbaI9Z9/clGd/jIblOd5iwT02KZR6sYgXYUoe3ImjB279vALdsiFnNImGH4W6wXF1K8UPYFKArIqRTYG10XbonS6lmMpfPCraiwbQW7wo/8zOjKS0PTGzy89dEDN0qMpRDlPW+IznbSsfY8RSQchQxAL+NmLdk3NUKGIPabyZX5lbE+bzz7E28YgIzUjaWTsCWjLftLbx/jrLWRnFXu8N6t7xLw/nbmDi1hvhvk68sCm8VJoJUp0ywZzfhDzUjWSDgIl6VVm/GyplWsar2QjD53oLob/2CUYxlKjnaEfkPkChPIvvIg8mcwfhYWe3/g2ATjfIG8FrCj/wdaCEUpo4fkjMCg0Cq6gEeQ1SlINrGf5KXp4ojorJKTvnuYXo0JvwJ8Zy6v8AZMe7ZrWCYm2nSE60Iqr1nmWam5WoM5vBChSzBzP8REzeZwoInvZZC4hC/eGfB63Y3dGZvBWmjD7EPgzgcMhppKeLQxLjiy3KTmhFZFSSzlpSCOzIREOndk5r9jufJB+TuTNJwPLmoRXjFVuMpR6x1TboU/uBLuoxqtaLhSAhIbFt8vgAr+3W2RDcWuD4Wcq2qI3HlSAnriWcj0R+lvjFly3hMQxUcXYDKS0ZbDjSd7W1JGGiVpktZ6GLYNeKPyDfGbln88WFf6DKF+2Npo/buo9/hXS501alDLHwO1ICvA1eSZ+AcopGL9kJaW0B0lY7NJuvDV8kT/pNbFw8SF1TlDYvxQ3071jF64rgFGf3DGyAT/rDsY4n2RDhw09qInLXEJA8fQHUgRe9brf4825IKVMYli0Mmci3HH/9OYzp9NLbEn7HP73ZG/MJvZl4SuFDyX11cgp0o7NzMufiRbyhGZXrz0ePw8KU6jPEVLgDLQ/lgl3QlMrSXhBj6E3SbBWi6LHEs2kZ7BopUV/wHg33BSWJCVvvI/vmxmQLU3FgKOxA6GLXYn8Kaz5eTV3TCF5cqxyea+df6TmSQY5O/h+zFnAPuOjVVfgYJJ7q02B2Wy7grSQO0y/awRS4w4c7JIVcNp7q6qlSwNM295MIVKut1n1g+vty/OAyOxH/ZyddIH9Hofa+mS8AHCkjlXoGnNeCniu0QcwgMCYaS22XcfVWwvhyAubndWJKHriwfA+zrCY4ALTu5more9ap00sf5YDMFKLvfWo0O0wJ8HiqPNocRr5g9kIVm+63IjvFXYiUG6z9MwdLykj8AKaX8piqDHM3jr/2zBaTpmuoY0F/SsbhA3ozhV3AvnxiBSrARw7n0Fak6kgFwXEQDFP/B+SBMuNGh5QBPtNmYmuRH33DlBAaym69tftjp2+fC4Hfm7tgewyaGuq8YieFZ9qiUqJczr8f3oOkog5iMrrMSsgACs6EhyWThtRKAtSaOPpLZ9rcNrD4laI12q6pZ6zIjGfiIIZMmJ6hWMqR3Ig2icqIQwgKCUo7Nckkk0MnThJqOXRjcJ9yVSvdwIAzf2LgoyUjkKKtZUVHLjpQsPhkQ8eNsdU3G9m5H0R/r+sm5Uri30aVFkOTMmvNDz1RQxxHUQrOcfJyd6P7+YkkM0B4u5O7z+KYFK1cGnd+ZrsGzLNIqPRI3K9tmGZOfUGjxNGGYm2Frg9cuoZTcawp4EBwrwuWYe9SmY01AcSNa8oZtGLcGk/L5N8471rV0FJyCn5Snmphz/3j/hlzg2FklSbwc7lIGAlEQsbFVtySwgpNXAY46K2ptUJX0vdKYdK57dIfYg8WSWaU+L+N9OAZdvF4ScX6fTRrED6ivnghb+6ZuNF0udKKHF9V3xPokRbvDRH2xP+gLALK/kgfKDwwK2bOwBNnThlc231SGqtkNLjOY2+zTTGOksRFS1ebqGPjCHHuQJC9QnZmcaz5NmH6k4aFhW/joHJxDcMgDuDTDCS9vLf4wtb3qUdStK9fkyR/Iw7hYZ+OgT4/Q3xXVa6MxT+TnR1moIDrpkNpQamvGMtHN+G2HYpsMUxIKSjxVfPi+BC7CSez0UVD2GpYvo3miiT2PcIDlqJxrjH3ce93i0Pd+j3TafZtW/AUPfrg2F4FMXtCz+0RtNn6as+yB/e/qNCWgPj2l9Ca6dlJ/V9RItIAU3I+mL85NBHOb/9IQJxrbuu+LPtGC/GpBq4VPoTOpODcAhDi7z08GW6Os6x0I6MMlRdUHXQUCoqXleXw+uq6fq7BxAhmQXOnWkswh2puTPVO7SN1N/umRnxjx1wgmdITZYJJ1zZetk+iAJK6vDd7uslo9ieVvDDEmDufLz7uiqCVmmShHFAGzwYyRBRGEc3gnn1AJwBurcH6TE4Amy2974eBBRiMYJA/xF/osWEfTbS2MIAgjKx08d6Gjs4C+XIkguYDwDo2T2Un4jbCet1ljbcc9jKi8Jt5vnCchZdIEgwSti9VHhc+JMXhi744D7DDD8HRdN9PHOr6rqJ5AkcmIWyuGkebJUXRto66OXF9Fm4rWnaTVVOiXo5nEWw1TegyeB/EsBvGPJ8rXicDF9zq+VtUvbxy6B+w9dQiu+iU/FXny+ZGiyCak+CRFfzdVEhrrrltd3KYgoGSPEWQXe9dFyH0OtAT9vC0QaYAHwQvEhe0+yQcfbZIYUUr5ziz0luHwgldSUS/EJX/vVcka4EOS7ANNskDiwWvfivERyOet6X3p4SlQp4shZ0l8IPD99FzoYgIbimbQrkct2Ji4kRE8DczG6Vbh9I4C1lf+TjOS0KsIhMmqdWLJaD92BmyW2aPtsMN44s/5wHpNgwC8lk7ups1gKcqCQfZgiK3tK0LGBjH9AeHtoh3EmNtUJh/I5GPmHY+ZKqoVs46Yn+iPnjxXZ1lcqWNbKsDgOvfMB8ZIgIlRR8f8Rxuu8JbepKYClNS4kBPxk6CsrYI3VEAd3AtPFo/Olz86TZQd1zj8JHpIFNj50G3LavEDZm3NKlcDxOAO/okWSX+QXDdXRcj2uLhOcyIIEy3EEuXgEuOZXqbBsloBrJPtTu6iwd/0kxLqVqCrXXFgyGY/pdIqr9TwNsalukYoCu7z0IISEvSF/ib9DZnesGjdswPtLzLQmsooyUGf8bHhf2hmz2GIuVwHZdSeTdgGAcwLz8nOgi7BmEz1cqrJTzncM7wf8Pto5gx/ddW7lOzWlP6NhTrn6edwk/05k+HWDdrk6kPAXKvjNb6c2PVKxXRAoneFgAagL1Ckngg8gRkXGM5Xg2RcMqpB6xfYx/Fgfugfuo9HMHmZuylt6fDyfAJ2nr7eWvPzPg6AHDLDQ6vf7YHlDimHcaqRXiaSeQM1l0104Hc0vR0r5vAJis8hzjM0NY9lV33ceCGHRDJkyQlCRl94oTAv1eLPlQs+8NsxIOLnJHKSiP6isDdG2y0enwNVySlr4iB2d2iD8R7+LHrRUv59FbGQ/GkHLDUnY28l87ssMM0myB2wVNlfanMmNAlZtF7hgnKXmwp6dXxe3NNTW/f0+0azBjA0Yj/eAS/e2kL+qqdQKDMC6tRZjMQpt5mwoArSs+vF6GUGe1McRFrPlGoqWnL6RJBKOWNp5ftTVrVlY77F4lMjz7vKrzZchq/9rCqGDRndB3qDMq23QC63HZuVVczSfm7F/7sKS6XGbgJ3N9himWOSjsX4pFp/krjMdPNAfbN6fOW5JdFRNfP+Zhzf3k8k7A4xQHY7TgpJnPI+oyMajaAvJxMtyh7TPx/YpST2pbU4IU4xouuhwv2TISglzGFzVXni1UWuVZgsi3+VSmfzbWpCForlbnOw3HZO6jtsR425jszXN5kAuwMfXeUXKD6ssNl5B2TROqRsErohoXYKh8PJAiMGN94pMQkAUs3FV0urSB2IJFguhTu7uiXJN0tMDdNmJLQNGwQRIbhBo7o28AizCp1XF0MiMdydCWrFvfyYsRSgaqAQ76dHDpdJwHeZrJbn5GeriEnaX9dTLHFlJhmlWwZ/7aTa2+Q9+2cuOvsXTetUxFzX8NOeyJkp3sACLdFabkp4hcp83Bcz5Dr2xp11NPqjA7ajXtpC34IfKDJ1FPerD3yPh7hV9y8Sn7sRBi7xQ26JQMGY6o2RR0Fhr5kqCexu2tswb97O/Y53WnAK9s9lqsiLJg1fETB3Ydo8hag6z5ISMRBB2ZlmUtxsiNjwMoeQ2g9weNDyE1fALklfSiKgSOMIaW3JcV5Xlbk0z7mioJrPe5hjt93hZcxEDmh9tR0tLNbdQtbg3iDJnXnI2Z4lLm+drUv1A13FDDR8p8uiOgREVnOYqgr7EbwYaStkYD8sfw/uesKCSwxJCRomy3X4xDLkliF2tlplnU3nkXGPnywjyqSeyxnZH+eDOYcXiunC+D6/UH/b9SBL2/yc0zmbPP2fhc/F2IyZq6suCHNDVzcry/H7DUSheWIqskPTqXN0tiQYyOmY/n+kEy/+4l2bsFc0s0InZznM3HizRb3vEUy2blRl+DkjYvJ5T6McpQAabWQfCdEOZFdvmcha94k/XRUZbUEefbTtOYqwEwz8BwKLzI45gEAoCN+U6xsV3oKKFNWQFTIYZKUT4SDh7KQsISOMiPggruOW5Shb3Y1rV8Jxh75QxSCpFrpwFE0yy0/OcWQ0VCDCzMSm6lsn73KBb7ePipvT/bLJ0mOzdkFuO36mlonX67nceI7yxWGLxeZHBdlq7DW+W2D1lCtBNVVHanQH51NWuYbzqrBrxkzJDmKkLQ3t/SntKVxxBYEv6hQih0CaqApdl1Nj7FXTTcrNRL7UmoR3pQ9t6Cc7h/Ay/CNXHN4XA7u62PraWjXoidzkx4AhX25A2YnxO7bJlO1hPxXspIQTBwDEXCypmThn448W280MjXQyvO240D1YaaqQ2OH05CLVkJf58Af2QxySR308xYaHrfwedGFp7hEjHtnJd0BeLAZG1vuMOouPV1hC8K6/NhCN67ICuwR0QHZi2tcGvVD1jvHTuJtSdgQJx7vhagGYPDgT1ZU7OQOGCc7wPIaVsqZ4G8tcew1sqn4CcXS7yGTxhmy039N9btAXkTkuG2/TkACaYJnorN4ObfCYUZd3CCjzkzJrFGbwf+oGzNixcKPc39kIRxyKe9K541zqDl469kdD0+BGNc97XhiAn9vSV+fNCH05yTqjEjZTtWXX9nKE8vrZlfCUGRQZwH7U8PI6mbcXW+qLr3P9ZJQzIAdyJ9nShDaTF5ZLB8cdCcrPazIdgYQM/y1SzF4/dc4pir1vQxtEqCsTqMGYPzuRExbEaAbGQ4Vclvk0EVwpSJ7b0KptknPfkX8J2foC6b3OpFdEK9QDQbbQyrPI+LEDyrPlBTvtkdcLatyNEyIWfFDK5TH3ZlWiSXevDpj9d+Pp0DuPO6cgF/DRubt876xGCBGqkuLUKt2IJP/Qqv8h0SPhDjBuyPZDrWMBun694KzOXimEYVGqJRLTjFoEZDO0HXgbwkrfpHV+IHsFWVzdrXKDpKNvm5PSbPWgCc8ZH6GQo6eMKSFPK13E3CQgz/HS1pDUyheqnHMjNUFKFJrhgiDp0J10UUfu25J6Pg9JOmwM5hpuL0800U/x+czrGWqYVEIveSpnNz9BRoIHJlrabbvAajRWW9nzykzOjQxuO0sv9ZJy9RrPcAxVxIsDLceqHsrgwRx6QS0/VQbEwxx4ctN8uFRiU1Tp+vPjuwe2ZbL8OqX6kISfrD3JxTn7waWiKvXr0UUcRfHLijGQemlRzO6kx7P4LTNqX+Ik8g1HU0ZsLVaXKA/ivYaMhldJFJvXB3FIsngxu9J4SYCiSBBVo+ek6JdN/Jnc/ezJLQx/xAt8svkmFYP3C2B2sYHGU/0UkIaD+HAmWY6Gp7WBwyNkpp/dtn6h8HAyfS60R9yR9oRTgQ3K3oRSojoBHGCbNlqkg+hKGOHLWPs/Y9Nhzu2JqGPlIIGIBkNKP7uyONNwxRSrMbGCbC7weWflI4nJufxxv3StX9mjusav23mqgb8PUhPiu+Eao804SEISgqIsIvzx1QZrf8SsQHez3S6dBKopdfG3AGnlxByoQxvPEDMSBl8aW8jDSrLHJy7x/7K6y2jc23WpHyZspVUyb7uYsLASl2X5azPAk7EEiFDXvPqfCpipK9Vboi5+tKqKa3ltFH23pTIyJO78NAwNF6KhP6WuRpFZ5UukP8lIRsXmJj3e1Un23gdGs3dn+7QlB5An8b7fSq6K5FhE1HNlQD4NbIzglOGdz8DyBACIr6shDUGnF8Tw2Xs6nYLhh044YWS4CbkSkgx5eAK2jJeoOGHNfrAQy+0tN74VxBdSTQeweEstW6Glw8f9IsnkaozWUZcwmUJC3e1/OHf8LgZBCVrQHuh5UdTV4IDpjy8TdeIxkh0VH3Q61fJFpp++pC/4uUHzUSjNIBCuDrSXn3jxlAeoRUrZ79CIewvldT4PKD8KMigu/xf3u+5exQFC/d//lct8al6pg3P27WU6KP1R0FwM4HAwtk6AVe2CKpAN0GGX/ffFDacXvXqxujeg1N9juZY9wvBcHjUdlmGipjckhCi/4vG7/dcLvA61ZKaRhpShOfdZEO+3415kAA3b7JJkHv56uysjHABXYBcbJVD9BAMLAA/DYWkVV6HlQtUEA2UnGzIZTSysmfm3iPqrMVpmdFu+25J2Jg4zmHGYK3PjjfgFwQvg0PGhc4VWx2y2jiKkSoAns1md+WFV1E/M/EbWPtzLO5Fl9iMzYQMcl4x28nPXsZ65XKxfUAmD+eBc0pM8r1EmEKsUertlpDsBAZ8iDLwFGBN5SN7mF6tx/mgW7lxnogvGY8s/hjL+GSGLRrHTYMtfpw2DYA1oPPodxGQ/GgPXSWYfOv7Bsi8ZjLwBCBYHvs6TUIxPIYF+oK8qvWGIszasIc3TVr1p7KmnxW9hCOlNNRnKvJT+WhsGDDv7fKoSi1TnRFNuuoysRAfJvyArQUdigciM6UcsZAKnm+g7jqKmPRVR7wLwi+bh6gLsgTcMfOLP4YVMqbZljNvJ5baN+sgmPzJF4RV/1o82JUQl9SXD+fr6wVe2QzJkgdwACHKSRxsVxFxWrLUTWgwT9x6DccgvvobpQpqtTl7q3pjTHAnzwOviER9r78UpWglrAtUmosEjuTQbPtK2hT1oYuTXVdqrDKaidemOtmpqFu6lZxNjnbSwoAZco0aJgVrJHB9oSn43mvIVuqvnX0vck6s0zidPRvsTppMJMf1iwn/GdqyWHIgOT/NbqP2ao2+7cns7LGigCoO57mriwpGn5lXvsE+NqStcW47DQKvnsgx/oFSKfqbggOxb4SufaoDvzGuvEIlRy4/u17M9wA1KqncABqgoC5WLjFSzeyKFv0v1TmpyLb2m4Kj4fRh4cu9mHQLusihlnoWxhPZAfcDIZVXHBXGsmx5Mc38jD+RFkTAprl9kjLHnoxvKhjDD2vw8TD5BIXq1Lc36em020yR8yD1tMMA0wKQtFc1sTURvZd1u6+PFsxCux+RLb/73gv3HwfaJzvw78oTXFyCcZ3WVYTRB+l2zuoq3owc4OZV6dA2y111d+Zro4VoPQY0t2T70uSdysti31hYDPMf6JTwu/vlbSbleLiGTv+5lgwEYdhp+QefBWfePlIB5bbbGrij3U44qEC1tcz/J/6cMFHJ2Jcaerg14sJ9xXRUBQTHFZdF1/T0c668rIn0vNHppWpe4Nax3ammpa1HNEuOQ184zeUnyse1m8OrhR/i7eDCAhfcAGkoSWgl3ASD00aTcg6F5PQ7R8UD2nu/LhLxByATPzNXRxe917bwIlyj1xDph2MsR4aFK726uyMeWiHdjQk9DSwimzrR0dSHMvKL19snOvWNH9tYjVYWoSq8klUzmhjiit7WUjIWPMQvcRk6moLeq4RMa2FvMdwVsZ1qGL7VQ5h3G5XUYelCLb58oeH1M105HTVZRF6ojk4H9Cwy2FePHzlPAiYWHW0VQhjBh3uagSb+3bTtPQ2g/DYOsztIvX1SCxRsVLQ7H9aFjB3r/RXPbae3BzNk9gV8EQZT1og17w8tVYxTcM/U/n5wNGsenUoAOwYo3v7QKCsPzh+quggqJc1kdApqrjRhWCcoWVBwuQ7n3Xp1zma4BPevY3QWTmQs3X603nAuC26sTj57+d+A5KdS+W9d1k7HFmXc0GDq2h/jrpssgrFom238NptXqpzZ6YmE6hUZ6TiAhUxrUoTCqunkPqdL3mJOHCWxGGzlnMsjpvEnEqsDf7ZYFzPTbpg9G6exkQSrbIGdkB5AkCmuopIzG6QmfEMJDP8fTyyHZbEZAA5yaF5tVOwLpCUgLK3E7vc/TtUxM4Z0F4Ji6RKDq+KeKEOY/c/KxjQqvqEA6OIYtNPR02e2q60+7Y3JYgMl9OC9p/nYxG5Yd/FtWwGV4SXKFgc183ZkHtL7/tztVu7UPH05aJU2qMcdQS2d9hnNWlZPm0VhJlzIpYPJI3t+GQsCVp9rXI07pr7Q4A+RrADsZ+LYog7Nn9lia9/FM70dCvxqMwp3fk3ps62Gfsr/1ZTArrfC44UjN4PrrrQo0nFKXumkuORcAgfGt/YBQO2iDu1w7JjR21nsdrelOLjVCJfq2NC2bEiskQQP++y0jjQ/c+C8Sl1vYzKrf7UTanyiNsn8Gsn1mfcProodkY55Ob49ahOUJyuNnNSMlqP55sbrtc34IYriUTD9JY/XGX/s3ghVVR5B9hJBl8jEZTl+Ey0uwVWk+uzHxSJhJAHYWdaQcg0PQFGs/wlE3DrfFCQTjNL4GB++T9+CvW17kjDKZoxnF3FQmPcAySvE2R6fdC5x7yqvnUgqwjY5dnRslAnL+Qh7aJEuHXe5ePnNKBxvl2moF3fhwWq1W2B4KknriMID2li2ooJZzzPZ1sBGmh0tgA0wNYRCrdTmzHcc9/8L88MLaK6X6+D1znhpuQ9RfOMJP3vkuUK9Jg11CPdd023oHTPxlLqLnYEu7G9CBrITzs9ZNybMUhaBgTHcDa2iM6G86v28FZti62FStAAzXh42D2Mc1H4ufar1Qe7Giv1JvaGdXBNghv1XuUBn0KXRawVlBoRIEhJjLrS2pGR1oou0mwji4UrIjtbpLuAUdm790SYTtcnFZ/AHw2872a2eMem0EcoRfE4FJfeKFKdQ6ICH3IqHFUZSvUtOZuas7gqikThKnT26hHCOaq+4qNrmaBMF8fCqsvYIfG7n4bXTkUrFvF4BtZTnzjEGflIuCB+Musj7jdUPXiRY43P41B6L1YpWEyVbVqzw0hBSMRKpq9AKxoj7ttO4MGX5dbQcZhrq2M2jNEI0/aD77sF8e0agcX+j4+1iOscJBvM7v6XU92dwMvs1W5+u5htS0l6/tNjp9rwH5JTI1bpFnbAYPwiR4EbJRHRAvJrgEX+IuwTBmo9GMUvhUAMKB2fiW4CDjFeeB9YivfZYZgNV4gX3p9QbacNMJF7k6I0y9WDkxkom6ro+VuVk+VkXhrgJ7aa9o+p/kYv/W3SxO6qk2urT2VbqxSdVwtGABLiryO+DOAXOlj+c78ka5poGIqmW8OSu0yTSAe/N/hSpKzLdRO/c2zGG4L8WzmxV2LF0K/uJrkR4ypA3gnh1TbRNnU7cBdlV4cDZKQlVzV456qU9GMf8zq/6vh68YcCfo+I9CqKRlQhwwqKbCWpm53jNOsGSC7Y9RJ9aBFrjNCb06+WLWIWTNMhOvOjUrBtjGLpLpHnJBwoWFB4xqO69gV5AoVuA6B1uwTRTJWSkBRCAWnAXHkO2Um/XO7dQFbHvo6Nqp/TAudQjxJgkLpyxmtidj1+OPgGdXOTxDxweTxQXYdyYuBYlSaQFAWXjVwad2AQO4vCVwCTHTxLOGOr0a42WClHcomQlM3oxyQRWz2QvGQuwAB/zlN7lvbptDwFFAWJEHQsMq4KxDS0W9DaKU1/pr22LagZQFAnaoWRy0X/n8Q8slwEOEqtfDe9MzS0T3wu36kjiHLligClaOUbmFuRz6MT64UJSnJ2fdl8GZM4D3weGVIiQjWcDTGpgVR4wnu/xo8pF+JETkWVm76+xEOS5HeT9tRROv4yq54MGyop/QYziuCDhm6VBaq7CMo0Fi+W9JHH7FlKASBBQFMcExq0VAvQJuBdWGMi6TPV6kYUB9fnSWZH+l0NM2RmoCqgEexWI4QRMTIExZRzDl9DzjEvs/ZPRWzOS63dozV3EkMPxDqNAF4nB6GBY0JFN5YAM41Nw2YNaPa20bdt98c1DUY7Isfcho9O6+RH+nGzpzGD0npDeBIWWC2Q/mNeXWnKWJPhAkm9qwdJZhJuRT5nb/1KOQ4asBrY88AO5GXOny8A2dPXajBrtXs2ys4fCVWzrE87WFRLqpDHGGDqylVU4ievSpTdPBBnTt3VQTIQ8x7eaAbUu4T5Wu3sIPwG0kjUxkYsJUF8BzDPxeErafTGoDnEk/83ndscQs0tZi88lKG0rrcv31+4aPMPoPgAz7jiqH1v5jGjdsAP8pI+qcoy6bfOgrdbBM0IEbokAsyBziuG1x3x+0y/X/FuaRGyjjwwDio8bn/zHUECojWKRaZ6kTA4oY7rgZoxbaYlsPY3z9pkx4sSG4tbbBsm2CKzFfaWyYMwYMYo2lJHc6PI5GnQ9ausCXkMwGfb9nt2r1pY2pTEj4GXcfdigSsqlaB4GYdml6EukPjvt9Xo8W7PTJ084B1FQwqpd/iv0ijyYBeLH4iUasmogiBzaZoJ9cItFb62URPRChRYap4wUQmvj7GAnpx2dUnozpGIsLkiCqaUdfux6/wYk6RoQwWz3yUi8f4QoQODoJxs6D1iWX6RhsWQiI3I0qI6gqHsTbKE7YJceyrf937Zvu/dw/NlEIfT6AY567BBmCP6Toz+83cLEzTnd0U7UPJx8dWQaQRvx/WpzDXthEuAQT/5bflmGKtPJkreCTuBe3FCFrtH2iX+N6kAd0iR33biHpJuVyUM/ak2vuq/jqzTyP95/6y2wXRCpbAsGEYetTxq5siOl6iHTD08PcHUVKRNE6HhoT+pN5DIek8Gg3F4NhCuRpO6gmSHBtGuKRYpk8ymWRJ6DRTpAXsj8DaoFMZEOVcKtkHjzFBvT1PYhcjQpk6r9NcXFYDPnVOVCHgyc9H0HGLbTQZi53ML+6V9NjM48LjJ+j8gfK1z1NHsHSPtbGB/MLdproNlH6P2Gp5EDEStIDcEFqIxUs+k8IvkqcrDHSqTdBZ41QGwkY2nLLx8DNpFTWBjBXAr8rGlEU2NDSzcpkvlSb802teEMeu4IIxX2NkcrLKCPCK/tvl81o788EbxRwTPTHCpssIoqEWKx2PuXQq0nNshFN9e8mxf5Cff0Lq6mc539wh3yveXfXvZ8gaaurzla5IPh7G4giJ46TwrZXOgERPw6jpf46iPUwQZhFiE1VHAAa27JS/T6l5pBY028ZuVXK3l/WpxcGaq7vMMoxpGsfKE55mQCgeVrcMz2tVPFk1TVKrWYcmx9ixV9eRM9AeHzpzooovqF+bCvpPAbTQVneg2zTr1Xt9LUps44nuUkTRsCQvgDrY4z8yNLFJBSjy4LnuOwq8V9+Lx3clDQ3Z0v/fKAPA/p4v3mGg70r+oJcjuVmuV5PxtwY3HEke60HnrSDIHZUplBiixVMeBj7IyKZ8RnxH0VQwChFRH1f5ZaQAu/wmkRXeDu9No+m/ukEdflbgF+4Ky7sZHGdd9hTXo4O7cE+LpP7t0HTO6+OHuADTrPOoPEuYkKDwFmRRqDDbveyqw0B6C56rTWFtwptC3DRm1zKpzK+4gKTxUIw3TLTpOwue7/oAMBTd1ls8EM2tzwvNb9Zp28ZxWKPuEa7CNN7OQOZlBxXnbOpo91wm9Lrf5wBM/0hkmNubgMgHzGziATTvgPeHWg3i2mLCpT4DloNaMQvMLLZtRjFYD+XhFWvScWVopMrD30iaZ1FVPYOiTA18bPPsRo4/LQT+pOWjP+lzyGkCl1G7j+7QC8qP/paKV3EmWR/Ev5qng0JKMZ10cgjPPcrDdY5oFCCDW7VqJ4SJMd0FSPsEYIfXhSpDd7Vfzq0su+4SQzgsOHei1sp/UxK9yKXYl4MvoFZ2U8bVXblcuAwKPPGEvxQAjx3WdqquAyVyL+8UUuPpMXAlYTZd0V49Q8BGasdFja4TjZjB0TvdfiF3O/h83Cbb/jmpVXNSW8RJwbiSyRqRSdUGpU80gYOl9CkdvjvLd2lVsjwWzImOIlDcwVfcLGxA6FENfear5e0q+IHoudMnfIXq4mJGxOlOx34iL/FIj0dRlVYw+nCyKUrpgSgG0EaQg8xnYAAqdbpEGhM/eoMv4KNvxV6LFRlJdyOOZj2o61lT518KxXIGgEINr/cZpaoJIxKb+XfalNYuYOkJLqAedfSSpDXhDf5VkT8wdNuWdWEPJQG1RY5VpeSmwAqW0KUf9jAiuKf5DdBJpRxfaq+KTHJVP2LiqP2hOUDXZfiuebDC9At0aiu+aqfEWbLFGAAQ+zyD5PSBOlbURzWaYTpg+4bY+aiCEV1oZ5C07JGzO8XJJxIIaoIeXRKPyqzjpuXQcIXXfZ8JfSO7EbUYcGN5wyyoWuffqDR/A4jKiZKvoZYLPvVmozyPMmVyA/pvIdA63EMOZqj62p13oNd4sLkIG26eoaxUSOihSe89nrvU4YAj4ey7ijQM6f6flqVPYpbDcrFeoyi3YCYN0eJXO8GGNWC/kszATgqh4fUAl4CUK9AC5VZaVYBQu14mQN8pMqCUqiwn6lHvJ+p+eTdPX1MECcta5i81CP1c2mhOVPXG5HSZx2yweoa76K21Y0GfEf9CAn2i6y4V0XwwkSaz350niuGFghrVhnDIXuGsbDgNYAvipNDS+pB06IMq8rfIzdYc2nkNR6db9n/gxT6u/Tj9QfCAW30nhOgmRkuO7HnChlieMIRy4DGOT5GRGphIJjrrUDdT+7Ttn/11AzFZ0fTFuza5qSrTPAZkQd9mY4u6/fyvmvDv+Ynk8v/8lf0E10UATttrc+WOw9kffAsBvAvEyToSOwczzSgCvyb6/VLfvavMQwSwB2EcU5Xl07Cpi3iRbLV6mOTxAQwmyBjadEPrMoqbyqvLlAfOAkTA0q66TJqfDK+k/2XvGUdEC29hVPEPGY106ohvWQP/I/0aquMXY8mB8mmaRRvbhb6Um0sP5yeJ3ov9NbNDWu65wVcggMzKcoFjT5h81p0IEGlEXuXKhuxUIZc23Vmpb9uvH1vIPvmkx3vWyoOvtHcWhqmK0tWbcFGvbPSRWBP2o3vukNJAJw6YxCXnmb3XDDpky98vrvTRGG+YoXSlkSwDhLmgqLGNt3z7aINuISAXCBfa2IrevOcsP2/z1bOb0pqXm6oBzAJ1Nuj0kHvyPK/LaPNfFXVD71jNVBzqCLe5JzPjgbRR4Bs1ZgGWKMnqqx7+ZG8+WZQJzd0ALmFzXb+0UoNyWBJsBJ0IkdZ5zqopVmtzYvWZBc+MebGPnHZWCGeN1nBIOuwgCsbQ54Ht1ETiLZkGeNx+8BJNCXveuEMow1eVnsSc75afRUX9BIS8qZg3RBeeV2Mjb1KFSXweh8ZtakI7xbB2mjKAMBxKeqPwtmUut5uCV7kBED+pGTadyIwl7R4w8ozhKZhtsyldbVo+t4DNZCN+lqsLMvFevc8P2AHBMdRfmf/rml3WcZ8FVkmkTyoy4Rx8aVcAEiJrBHMkCoECSa6P2GFc7mnIt4PDqQ6claIuczyvAlmVkABcTwJ0au7ZvchAAC8JgTJnQz7MQDuS2YKil5ClYK25/7aS0iZFDkgRjc64tX2FBEXhWsrKYSwM18B7cNE6IRwVHf8u/2A2lYoTNC0NndmYENBklD5bFqPhVAtx5SeHmPb/b/fTJhnAjNoqrOhMCTP/9+I23ObCaJXw7FeefYi8edVET7PqV/5HOCw7jHB/OD1PwdGe/o7VZ5TGZfrNlUx9TcN01BDgboaOtM58A1hYPI9C8nmvHWRXxqquer3PT6pcJ7EJKvu8anZTDOMJuzIt2W05kw17eOuHLekzp9qLORFOIlD+y/B8/kIpMwePL3PK6wMne8cmkGVCD456AkzR8d6Qj2BQhU2qElf4KMMijlayDzuby5sp9RxG0FJJ2yiVJiu14MnYKHdw83isK1x4dQwSwXCQlGL+117XSPjhDaze5qOCDvVA76W8a+oMvtAIxUJ8O/K2PshZcsnolARS5UNXyUePy2UEEO0VwqPRzXEh84XrhxcPg3BTYwZPrudn2UZdOPxD9PKQq6ZkLBHGqfeXYurh4bR257eJYvGFHzepJVfO6eL3WghP9GYKY535XybJw7xbejBgDJFbb5w0eKPFEMo9dIsvlNh8HIouYrY9P0bRFl2EfIkt8fiO0un1QX8XIrhJ6lxhjddnG/SHlarK1TCcsuJnOvUaI67fl3hYJu72jcNzmowmCKEkaceXRA0YJabLD5Xe7L5F0wRHwrldKrZH0ceCA08WEPWjm7bElkbakIDGx/cxE0j1vuMALG4Vxqmke9x5mdNOknZlS1/BG+hVwYtxSTQsVAyv0ZyD6LW1O0qkSPVyvLQy74wWU2HYK/5lqAL+o6hXwlmZPpMvQjn60vtlGgFs3IQ5+GleABDwqHB4Dx22VjczBafriY+lL0negnOtXT39m3Io9OL3+wvSBiwaVnTLDSINu/xURZLT4BynzFyiEL09tRLQUMPzlGV7yju0EgDkg8iGOE5PSLjgkhSJnS3essdriSAP1c3xEeWSd+zmQAKkBaXu3u2Sp+TsvXrvOF3dlVjdycPyiOUYtopfPU4Dj46mxFFKLD1BSj0bSbi1CCwIwweiYxZ39nzlscC/FVc8aVnyBtucnh4S7aX09sUtxO8ofcg0q3O6p6bf7KL1mt04tnNF3/PLKXbWYVLhna2uGk37bvP7gyxA/fvkzRqC/eDbLtdfINrBnibogyCjL98hJ4TPUUoe4/bd/pNxWAjX5NpukKMOo6+StMhkORDpDZxwGSyskqhrdT1AAQpEInK7ABbmSE1XlMM0odow0ydI/fEQR3FPNlEegVcj7cAW6dhFrdgX9ZixGOzDl3Ub35Fk0KopsOpiN7mh277GShC45ZTpH51Fcj+J3iL92eDUR+qbPLV80+p/dCSe4DqKMD5HZt+LLqF6F/V9AU5Gx3J4BYNgMF3xJUv7Nu5be2FhtRuvDBxwVhJCRucmdvQPTvKsIsGNR308fG8faIXvhIHwIbwN//PLVp6bZ2ohNlQuzq/nYuSzngexWZJ8j62eL+hlDksAFM8krrtR3fBHkgfyr5iAc+AB9EqxRjc5+3VeQdgV4Y6GWbsz6JU289y/INmn9JoFRFaERwhZiPso9xjkZhJwvLn2XRkLEZ4gpIAkv1K2su+NfCFcgGlFxzNEM96/85nWoxnpwEGhGlGLPOQeQlIdKAClflh+uOt7qurZbJuAckPT1CGQdWqwXLgyYU5/g/IqdBChbC0sTf9gUTtaaBojQLXmE61qVazHj1c/zFPnRqRgo3YGDsMCLCEnpN6uOVNm0mvvtM13WT8wahw7CxpcplFbu/S+NMloleO/AP/VqgbM3O7Wybj4MM8K1QnqO3l6oS2KQgapovPEzgP2H9d+LWn/NAT7BhVVlBVsahnj9+dkqw3Boid+sd9NnWPzF7KiBMw7A8GFAEqxNVsuH/Z/zqZWWxK7Xb6/bwhlFwqazfPWvvfvncRjTsEy7bqflViVZXUZYWiiy+xGMFg1iHuCmz4M2j03l/iu1S1NABsjfBUQFRpQpOZfXC0UTBB7nG9Fa8tMXBDTqZkkxo6Dn5n8TdIBJBROUPLDWTZ98H/UbxOOBkAJAsz7GpowXKCKYY0coRZ0HPMlMJ9MexAyRdy1MRiZIJbme1sn8sh7v45JmlMPoFs9obZ+PUji4EJi8Lb9GiJ8HdYAlUrYyXxrDDr5YtBJKI46a8UVw1r8umhktGmOPRlmZp9Ue75cnajKZPZqoyA/0ISnUTpSvA3KDg0qatUTMHJm8Nl3GCKIIQO4ATjqtvxBgMIljAnfg3kKsAA9sPtR/WnA49pGeijnKU28rbBXdcd6OIGnrEZ+Svq2UTbctjrisWi5uopDOvl9EM1OxPc1ZLlJCHQrgXnNj+wYkhHcCfwrppIIhr6N3WQ0Kvs9n14hekwpFxSu75G7butFiMMHRfcUAtpk0DkTZP4odm5FXvAlkaK6nVgWQ61MN+SwZqIdVkCPmDVMOg/LWTU5zP7SW9JCFTu8xN2f/8kMSWL2wbAetlN+YQ/2bwBiLqQ28As2dx+kScyVZNCa3NATMsVajVy22ixb7xLO1KymyQ6EF2GubymcAS8xCpehWtINCiHh2yWakrWcNLubODmwpcnJ99tPn3yrmCgmI2b0bu35jshSj/phmTh7qVdM4ZNoQ4vlhN4dWeQ2YYssrTKdIwryAEKxYOssSeybGdNea6qH4lqy0t0cGBD87g2NENNRe5QYzmmzDOi/5oYB1avO89dueX+vzSVkSy2G7wgj5S0S82VSZ71BIXhOkz+gpu7neFBvknmJOWhmBbUsXqrxFzSJIPYcDXbCXGZpX4kdqtXjz2Zo7emA8N1mvvfAmRQBxhaPt/YGqHtDOIQDzjjRom4h3BpVuyrVG6+81lyvMzcy+yqyypp13ZvzVeYoWBPtEtKLhrxA89pYFft+ivssD4MXM8YwRjV9Tg3PUWyFJCnu4lyKlqGVXdff2bu7ozOgqrQ0Rvetsry3T2DehrzgYU1qK2SvNIBb1UFCjNgiE9J6l30P3+a/ZYWVwx3Yc4ofkSz0ZEfnt6h+7VANMjObFPI10Nc7tkC65uXTbyJUFezwn/F1LUf4R+JqCwjHFNg+sLpF5urqbylWcv+vS66lIQMcBikNiU1RB1qth1WG/2aSOiEM2w1sq5vWsaoN/PVdr5tQWPcwn0lmzQegaRGX6AWjafFGpAADpnYesaxuW1mDqCgT0E1fLHD2otByx/lmwn1GTvPRwbkgPVU6r/2nS3Lx6VmJnHSAS/vEheMW1ArRw9Qe5CZao0Bo6GBjAjZoam1oJlOXkKRCiY2seVvlpJatNTokGStrDTo4CmMJsqnGlpOm3sYTwUp8jdjxdUDPUqNWe1/Saebi/hw/1mBd3VNDunHUb2eASTsfWzTuiIS3ewY3eAX4plB8n2nkho72qPmt3HU7PKE01byqLngcckMhCTird1H8+oHICy7FWkE0Zgg5hBSOL9wh8IAdkOiM4WZwGJ4QLxx3ohIDKzYn1AzfQqJbd2wIic03PNfgh51DILdHuWjZw18/NRHxURzg6uhs8LnckaPPYMsV3ERgKvv8ILJgaTO3K+am9pLe58g6lpJ6VRM2aXmZmXtSrmKygWM8oVtP3SwO3An1/BwvYUI0LD66VkWIlA/SHKszvdpd4/TewX5Ded4Z9rvt5kaKZQE/3h7B1qSErx4gUzhfHzKgfGWKLC0ViWjYdu2RIZQhDX6eh9H+lu+USp3Dwp50/8wOxIncw+Dc4l8Dpo9CYm7P/7NdobaoUpXV0jLU/aTzwOOinGYQRksRs0JeV6+Sl/1nDQLOerhVCDbHpZ8amT78vAuNhUvdQTXetoXJkeUNFgRwy59QwHLQYeX18ivf1Rp0qp88Je5JHZbh3/dChxNOFAVEl2rfZMHWPPSOo8/VFsf3+uYo+qAqdvBh4OPTcTmx9fsAKf+eZZPSV0Mgjz2CHkA388HlaN+oYR6uVW/cGx/luIQG8SMks36BM0qu7gf6P4nzKcmFtA/PItVrhYO/CxayLyh44zNZJcqORLO9+hV+p/TnuBX2J/+LsiQC50mAOmswRH1vy6WeunH2j9YnmTEJRjkdSYh1uErYwGpQCsk9nnXOX0TyuQdxEfeWhNzFM8gD/Rn76WbwMAUenhl1l4w9xRYk0dJRPd028DIAyFGu0pFg8UK9ZIfM6jYxWhDsbfni/6rFVJs7ElO53MgRka7XI3LLPWkKNyShFhXhSBe6uy9osqHXxksso6KO5dtLH7KPirEI08e75Bjhyf2B8T5CGmbufTF6iY3wkWF5CNXZojMYAWtSa2ykv4IhwQwaMySYeEUC7gC8gjz7DnJzNMT3sRXTra1Jp5RUWMskUSoUkx/37hrk0tjD4XlbeLA2F6NLxtK2VIMFN3+9agahjlaoiyM8Ksx0z1Ml21yIqz7S6l3kvJCDw9yx5q30dbBpZ+qsVDScovoGX7bvUpyut/SRKBpgyC0oGr/CH8haZPw57PLnJyxUciovY1y/E5e+ZJ1mm0OXSB+uQucCUI1P2Ya/8BdXx8D2HwsDxKq9nZxCHVicp7dj/BlknUKBcU6uXQ9WNeNHDh3LuXDDNjTzEWO33emLyD3UdQ7WrILE5Fdk5hYfL8wEsBo2lbbb0L/d7WciEDrEeJzkAUzGuq6UsRA7K8apql/yqBwFzdojaludGeJSWWkqVabtvTIlx7w21Gp/li6thFR+DogCjKLju25iXvLE5j71G+bKogJ4xfGAGksqI1tjyKwfouL4IHyqluSbN3OA/zesN1/lMJmMOHqMuzCZ5/FWFr4y7LP5rKUDx90yvDZJFRbdauguXE/5aOhSyW5wyr0DrMNUUbXO83OwJD8ek806Dd3JhFKgp0gj9oXWL1sNHwK9aYCwIJp2EeVWjBGu7TPahU7CIjjU/fY/+nnT9ZwHw4JSDnt0S5jdBQZBtW7W/0FHvkfycA5PrTVkN/8FCwmjsDdZVYVFrW6DfY93xTs1DL9R5a1JqiGBrYApWND+7YHfzGK50QlEEInatmMuF3TnTWO9o5VZw8e9Fb3wxdtwNJ0M0Owzlb9KS2jMt9q+kb2zQ/MIBBTcXRbHWfUWn6HPVxw1pZajyKQmTLDdo4dnO97saAKBvWtRjlkEVGJVeipnSpUjH/Kd1QAzUXqlLLJzCjnoPpIAywmIScnELbXyEiUDxUPipSOe6la8pYsnUvhaPwo+WOPQhUimnyAX0MYaZ7P5rlWzHBBO9vQc35oRsJkHvfYmmsmMtgu0EsRlzoXN1x5hoKIsYXxgARI9VzTAE+hUyDHZ4qF3KSy103/IP2iYgvJpdkY4SSGHVvWP5xO3lxfF8t+RMgrn26HUB5Kx7syad72w1tqK6TcYJ2BHGLgG4D8pU9/h9LGSvO142UqNho4vonZTbmO1SbTfdaJ7BMB3sB78vqOCG/Tw7v8u9PsSm7/8YuDrU4tCvq5679UQARGzvHUDpeBd3TyRCG/pA7AikGJ+X2YMqk28Ae0W1qC5uUx9NndxFZN75cQ+dcOfjo5DMaFEeErug3pXEUao3dXNrozdyfNpoI2AzuYYNTAIx/8C1VwC5gUaqetO2cXaaRahIcCmTGwnmadcWJRIoKV3f7voXqp30yJBukIg6F8obcvMTFUMhHils5fOxDT/xC66SeQioA/z97Q6VWfWIoTXy1RDiZ3Z4WWW1ofFo4XIE99HnUBogLfXEsvJ7viv+Hx2589UKqO4M+j7Csb+bZrv8OI7/GlMW9VIzWuSOIALbZcs0i8FYTUDAHxdRafQX/5aHrjsNdTC9s14/oBiebW0NhuAM8qc1vqvmz0EpiLVlMMkeQuTryQmDT7yxn4OSmBQAH6uqqLS7SotPkIl36qoQ5hwFti2k8owEo5wcbmDbK6kfzM1J0+G/eDkA+UdIkH2vW+pFv4BZ/u6N1JKGt4Jah1ry6vZ0nmbkcAUtOzSb0Teiq+SHB25g4xUF5wwj/nkJ24cP4mvEGkknrmhIjIkc0yseMjgixiQ2kc71JSzeoST11CWPJn3WPpTVB+mxMT9NK9s7OTQsTuYD/SfmVa18h4Tp2pntuNYnBGnWbQ8o0AiKKmJA/fBRMkjwuTKyw68XYMHAsc5aQI/DdOOKxWwW+CWbO1wB9HjPvTnjDdDXoTiHslhrftBaRFO8cTSG473JfentXMedHbnm/hkakiXwW7R+5/M+dN95P0X8ex0F4Q0Hhnx/42R4DkL6fvpqj/yLEt6wY1ERB8XJTU0g4LXG7hOmwQtEcqFgwz1167xvY54+/VkFWEAI1SwedPvSKw9W/J15WC+Eprp8woiDCUf2rLDBuVcPds051tc5Dn8QJNikqk8JjUp5764i0m6FzF36Zgcxk42ncWK8pjh5kIk/XlD+Kg4QgmzV11gtS+FpjC8EStnylyc2JnqHnlUoInSKCgZSmrluUlLYcuMSEluU3qNL2PO6DbwpDg+f7uGMcjPgSiwHKx/hlqiu0uT9jlQRzf3VCGTDt3ZQfkOQHbz1M+m4Xfx4JHIEhF5kzEmpjXytAIrYrKSupH0jJInL1PvoyOeVUG34ttHHixTa1RZLYBlxFxofTWWshp/YioTNnrhqpNOlx0cf1Ekb3ECCZCdRjNfnoNWXrw0ZRUZYpcc2clYFNqRt4NbpRjc6+tj+IknYoxxMvXplYHZWRZkkAHpKi3uZl8NqsDnZpdqr6cCE7CEcYPUoAoBT/VtGhGAQlP1+hJ/VLE7pAuY9+DcNvbmcFulFQkFZ4mvf3HephNs8g+VP190LPV13Sk2lm9zzgw/l+3J2O6zTD4+U9yxjnCIu0IWkKOHXZzUvl6wydFbHhzlCSERtsI46D4dQac4NDSfXfxva4Xcg5tRyzKKC0pudrpRVFBax+1xLDsXXVnzPH+db+Ia9vX5Op5KmOxLH/K+2Dop8HOcox9zH+h0pnrdnhS+W4+8tTuWGobusSxkvSxEQtAh1eOHohm7M2H6mfk6bFrPmWHzr3Cry+d0VI16glpOxCti0Sdfc4LTB2Yt/xAyyyqv3ZMWtzJvPE0ZyPU4e5Rrs9xIcdTmXFOPr+kOfZwyltPWJaJhjqQg91mDOlpfGe9uB5THUfT9rdfj1E/M3sGb3Jj43mwCIijguJ+YW1l6ATYZEbZ9UtZLFht1SYunq+UGSXf8Yh/GSJZU4TTlf6xwsIHay0c3lOp8C0lJYr235O9xCFxXgti2+1E0GWdBO3H8xyU8lcP2HalAfu6uTzMSDMOSnQM2+nTba1L5Fjh/59hW/jN8g0a3gaijEvIs+RsHFADAiOQ+XLQuOkfykHzPLYhaLYy3Wga/ng4pb5oBvXNHJ4tzzrmzjVt9/xzGppjHsJKddT4bGNhRBTZfRe9Ef+kedEFylbva44kz238QgqED4Qem8AZrcbTfv+QHRnWo9Tf6H2XCrcQJMJfBh1zzKxglnmXdBrkkKB8JZ2fy5eCWq9YorVrKF7+6WkKwZb9vnL5f759WcNQdmEuVNcJrA0eagS2jHd6wVrQ6MgClAXaIsIrRzLt99t66Px0jNuruElJpZij4UIHFyYWRqrBfrWiiZ/eKqrVE0kS7OfaC0l8dXQhwKyR/0ax1nErdzTOHFkM7zCg2it87t+Thc33j9ZXJfEOUn22WKBmzkvlalI38+qSj42585GrS9pHQ8ol8vaxlwfYXdO4VQzL5eTBInWWxTFeQZOLoV3xzB3pSXDbXWtW4YFI0XuSjqc2TX4jJ9Tq5LW3H+05tAIeWkYjuL/GxzgBvfZJz6TWWfMH3TNSQRnVodczTj4HcBhVLME+ozH8KmnlLLy1A/9shyazbEcIhzBA9++WaBM1l+QdndyE9LTp4+kfwOkYkesz4kLHXjvZ04i37YrTWNJwnEjBhgDy3V4P05bSZ4Tx4gdyjAoejzyeMbCihWbssHGphFe1gx1U/ECZxDpUmj1UlbfnQVAjJ7sqeMDRgN8au5Aa/weR8m8B6EroXcnTO2Ov/nsjSmSrQwro3Iy/+Jtq1kuIpGq0RJtqVYk6FVqZAua84E+WU0NqZtCtxoirtUrA2fxVfc7XtcmIk67s8XLvfE+m4e3QWMGrQxUXMJEE/CAsIemam1xO2pCNFjxFXn7e4mN7DHmIcGWIBD3jq1RgOUUMupciB/Tei8MUMrPU5aMkQ7GtbLLbe/x5o/MHkCCi+4ZP89lHn7lxXh8s2LrzqOQjXRRJOkZrztMrcG3T4ZeKnuFly+wDNppj2l4u4CrTFsATrwYx0PaqIAurHsU5Q3usueixo/NT9pzCsPAsRL5zCCBSfAvuhy7BOSsGLzgPQAuAvOQgsW4eqm7XEB25ltbmK3CqLJeQJAYOOXntQ3BEyBvtmL2DBic19u5BBSpEXTbgLwSNFw4pwaMVlUpPdbAT3Ui0g1OCFZvFEbRw31Nays7940/Z5q74OUX2/RtLkLHQXsjYFTDMMrmGMB5OCiS+St9ULpNzge4HGbPqShCH38Ccm4/Y5edhDiOg7PMA7ymoUYNN2/iPI9KiUP2f93SsXUoQwSDRQ6AkiIr+fGRp4h/iiGLgYIjhtlbOmAZG8pgH5TUGNHu3aX0oPWx0pcKiPI7aDUHIda77ARpUF4WThMhJSgJwptE5DqA5BrkewTpB0cJ8D6ePaNHj2Dyne0PV4rx/hCGzsI9KJTHKQwuoT+h3Rn8opVTtrsRR7OAmTwvrJtohL4Pb4fG23O4XupzAqpEHcD3nKY7feMS8RW0mTGS2/ovQrUXusWa8/BJpXvntkl/ca9oD1pLORdljtPQOOeu9vnRVLHYLrYlYkmomKlTlHpyAhrzsKdmeZOSdSzwg0pFqy9JMX6FZYdScji15uXB63JyYmdNNgwZcdCyP3QE7zULDmFbK6vL09W4s2V+EYyZK/E+ZvyLFw4jmWK1XyYFyZki0AP6cpjPvl6Fa2TvShvLbqdNfPEjCAioMNs56HKNVJhQ5NhgBlIdST94MJB5zny4Bt5dGNLT7/F+Bon/i0ggM542ZsxBbXfHj7WKP0+wdDuGtSFZC4tTJWWWOPaBftTR/kHX3eYVoOIyE4khAVruiUA3DjTS8QKSHnBZ4Hbicse/otc1z+7bzIQQw3+q98caMXv15uZ9UXUu9ot5mcpj7nwR6zg8kGjhSIOggIh4fCdVmAOYdUfYPNnhySBfpLinAcXKCKQzR/NVqiECgjx9ETnWo1faDhReVASO2VrAFXdSB82YFjwnvUXye/jJnSMyo8K83q3EBVhrfeGuCl8gypYT6eKj2gZeDk9kTNukO5pFhODZETV19BpDd4CMZLz8zuzywk4cPd4esay7z8C5dDx3cfQtkVCk+NjwdgGn1tAkQW7myI6mces+AGcuF3jsNcwJUPnZ5zExZdJ/y9O9mfV69eQ0WZ7STLsgtDqoVjLHxHbkT6txlxPEdoO6AFWw8AJzBDo5F824eCy5Kix3sFN+X9l7nvoKBidgJW5cACj1drBt1fURb6yq7UUop7DhiIb7XMiOo27gRcT9poLdAz8DOzBVbC5NZH4u92rKit9E7RIduXfCnMJFpCMbmviEahJqoq1Rv3iA5mDBkfkfQ9xdjNC0PzLaMh1O76rE54CUFAq5I0pXjLSw9ZDGVuMgOScm34wWMQEtjxtkh/TZh34ZBJMPmN1bHHq0TQM7n3tMGaHm4liR6nYLH3GTfoc350KzBvzVgRLSr1lzB/WdFbpC7r0tiC/E8LDMH+RS4Pnrrnm6XATQH1ku9S+9RYe1RO3s7H8HT6DDXvzWlJjfBWR3XPAYzssaatU+LdSwMLyRAAwEhnqiEog43zHr/rTua5/GJ4Lv21CODzB+D7lxopaKsxDLG4k5KhukUm/lPqt6dwq1chb39f9V96Z+5AhlTbpbMDBG8TFgTh6l4tlBdaqDSGp++tOCg6ofvNkuEKLwqqAwmbiFeZeZIVjKk2gv0rWGZzgPuV1P1CTXyVcZcG+7Yj1YUHsB5OZc2RmZgE72bZIuqbVSesf16MK6HNYqppDvmI4k4rNBjvWVOwb0SeE1hYUhuh4+pBHUuBEWbsNIFAdAHfquqc7C2P1R7TgXhlvr7i3Yuq7kThLneiZ9A9zZV6Qg4JOb2I184n7BDLebE9U9lIbsh29X94f0FkRm9ee+c6DqaOfgo7BSKm4Jgq5Ad4Jg4S8OOtITAi3cxgoRaLq5hjYuClr5uLTeClzbrwDOyFm1Sn6Od45GqMuUCr1woe6PQRNs4XqA+z331LGwJfoxy2S5uGpt1Ou8pjDoopeVWcYNbc1/6HZ1JT1XfL5aAQ1BK3xR2XLKvRDvaUDXo7rqO7UAeCgmbN6e/4Vk92N9RE+j0c1RKLKDgoUKUhgk6qopYfRA8kgRRmnTqxgzg70Uj0DMpMc9nYmj6/PM7V3xdNLzniZQSgkkWZW4othElJZgTzp44rJoz0cWNDPD8DAsjFvmOMmUIb1jomSTe1M7d4ZuBMadVUYqkONF5dSkPQfrdhkFCRkvLEtn5hctLga7PSXpYCHXmdbY4k2iiCDk9LrIPtJJOVBCGhQ6USuqqusBYKmEP+tMNBU+yqOPg7IKiC5ep6XJIprRUvGbokFmDpw/9K5WnGFN2zkQgR+AVSBN6B1P2679e6YeZt2NbX529+0gvBt2E+Q8nSAlbfIrWrY0h0jcVaptEyZLEmIHRnL42gRB9g+0qxTcb7NrTL2ENar/dHBDJMb6Wn5IqX7LPnPhJafw+D9d9gGl7KhFiWP0w8V1dA74bmOPOsw8MOPHF2n42eaNShqH2wFuEComjj9IWiUDlJ3RB/iQCv0XaQoh6PQCydAqWFIRcb0tJOfLlGVGyicB8v+gUAtrOf/54gixkCnXIC0OSzWpb7/+MhPE8p5KqX+LEMItnnFxjLRGV7bbCp6gykA5dsHkiPWxCrb5YeQhquSneplbRHWbcm4Ihk5RszlGDdG6c4C2J1U0mpVZs7ys1aRytWl4OxLWPjMXOhiEUbAdDYi22SIAvkXopzxdIkiamxn4M+AfySDiQAOMjFJzbdZEwVsgIWeMnz9RV+DUpsIktb8x0M+KwisFJMZDrl8HmyX5fji8VgeyuM67S5pBc5CDskQTvrClx2t1rKlCiZ53wse7BKR+PltYKp6kuLm7L9XvqtsljJ2gm/04ibJTd8vW1yHgHgv08A5OvovgIhFWf93HBQseH1ikRXv+rYYbCjCYM2a1AHarHmophbhtbdW+j11o3sthOoXfAKnPQS0LfhQeRqXxlk6K6tMn61kKvJhte/PhT2OqkANbX+k7jc4wrfgHuYF2MYkCP2Lq9R/3sAKnAg9Fq74BXvP9Z02+oK8yaZ1A1KQrkbvYu/REX1H12w80H8V3J8SdVoPryKHHQ2j1HAL9EcKvZuoHNO+wMygfo526rtX2ExP1bQa3jHJzvL4GhC87SazUq5kpP/7pDlLVp4R5VBaaEUU/fWBO1T1ozT1z8IwMAGTxy8QbfAX+192Zz8IzFf5jWjOpfy3vLVi062D/viM5MPaYKu78iK8z43vjqZ1w6UQoeHJDF62f2VU4WZDPN9Y4bsgTGRbCkUJmKOyUSaQhTB1w+UIa3uVLHnnOvWne8LYnNkw2ZV1OCgbaBGq5rW67+mM79CuFBq1PJrVYj9Y6rSBseaIHbsThYDBJfnmvLSgiKN1CxqzrpfHx6p3UlSvoykflT77JqjmCkFX3hFr48avPPy607JqK2NhLI+O/NpQ13CQlbeczB6/gqWLwlT9NOIeHCGYwLZUfaRBGSfafLbW2u0fZaGu5BzWMXnmQ21kezWok6hzLXTbG9TPGxkCcBYCU5x52yRmufmE9vo+WQZpDDuzVpnG8QmjU7iADr8IzAwdU22O/RKLi7VAYqQn0PuzN+ULhnY9Pdhuv5SNzayGdOkynv2bM+0TGRrrT90Qh/mWUFkCH+mjc9acbI3l6ZhvHJReupriomwCj9XCDnGwSHMgCYubBND5lWwAFbPBw8tVFtqGoywkKmAKRe/BLg4FNGZOTFPzNdpFFWjCNlNxxHwqaABhQt8Q5Aa/0IibCD9qIdIxIJVDWdgLGmbM8yf9mqzU3xYi0exepeHhiwvpTA/8Mf32rW4vQvm94gR3cVlee7tQj1ZXA9+PTBPBFz4D7Ls+lAoYT/aD4H272NkPFrlTmZkfjeYYq2kbEG1XRjCXrIbbwdk3/xLdkFwk3pGz48VwdJCypReL3iXQA50TmlKd2H63msTTkeYA+tSGc11j0oaNfmi/wEzYio3iyB04vyq8PgmHHnuX6R8VuVFysAVPp9UmGjIIc6R6ZwrqL3AXPKXQuG3J30P1cZsVkGWVBKPqVATTmuOvY9Whhsgba/MFPZghtAi7U7RHN/+J1deeHjcVYFtzLwFw0D6e0RZZ1VvKPrWMLsOs/Sy0vFi/nH6HJgBsH0Pdabd6ILuVk12rzO0ETsS8qNzXxirHfqCRRmMUbuc8RKPPRyptP7wiYx7ZYC5Lq2jzMl7ncDLHzD/Zq4Oi1Q/QSabEX8gA5TgRuSLaKLI9X7gUB1u956sYVrkgeGzDJG0UfdVnrrB11Dru76NWtGbTaaX/XTHfJGyixon8QspH4gaKo/38jqYvOz0H8Ii4XqBUgjIdn9D9Ri6MPjJ305beE3XLCbJfM3Dh041HDvR6l6rOLCUgfnWLmlicxkySS5cr52kO4uJ3edqNCxGnBSN6w6vnLbF58Fi2l2p+U/+mCbcH34vDyCzzeLmFKjIN1pSXVnzmFfHdUA3HUlLWCJhIUIGF4YziuwZxgJ+kqdG+yjQUIW5ckMKOeCwuLmBt+q6HMhEkz6qUPh262ibO/MJ6DgSpEtgFP91LQGUn/sZMhfst02mMYzcGSSbOm+2Hl90h1mlffOaPyPnPsJ3qxGapWtm+8MhXkWsePYulqSM2GFw+pCfli5OcCQ8z1poQbwTmApme/UEpyQcs+w1IA2qLjMiHDSQm6oqNQ/3PiEvYnigMyX4MyfhW3NkLM2V9I5ZyWPf2+A27b/t2bPW1WziQlPOUlRayfsES+gfXYe/EbjiaeeXgUZpfo1+j+7uO3kX54DZzTgG/5E706GHRltM/pPDYdjXGCXZIow8DVj0cAFhkb8momjEztYtEw2Fmcy6Y2M281qylFVCaf8ori2OEbt/SN3RcD6jpGa1Y/wrKa9EgNjGS2juUtMyHfjXSpzC7mRchU3mh0NdrzGUr6/RfXPe9qQnKabV0Y2EOER5zz3PRZ708mKmjijPSmUu53uN+TD/7zR/6DPZ2KGpBr1tcU7G5HhljN83MTS/idXKRNfjwtT7k0MNxHQ5Un4KDuJifsn3k77lSrRNtqJ1cjuyQqCOdVlTjRx6I3ND9SeQXTS4sLjBRK/4V1oThviZj1y1DrTWVYRrxOhuQYn1qYfG4wHVsqmSxAFVLwwoSME4s2znHH8uEdvj8ANKYblVacn53jSX9xyA9Fqa+t3EIhT+Cg9WlZ++HpRIuRzYoXUgm/qko54VPNbMiOqzX3QtzmOZu3AKF63zj0zZ3y18s9wfeNgPEjWFUGMUXwkr98qZ2D8CgHs/D4b5Je7dGIFZpcAbIUpkLLPW9JvbNjIb5gXTm+ksm31KHHvwFDZKwxN0A/0KnaPPPL/vz7ft9rBXmZS34DqnaA665cI1yBpPXO7poPytzVjy+LN1aVvfnVzDfMtpa1dWANcEx26Ety01Ac2uy8i6JpgSoVu1EEgBuJ3f9jMVr+zOXxC4XtWDsi4FfqNQXZwKBCrylbP7SFqz/wizxgLPtCWNvd+O4HAPeoj1hbdEcha1uSu3fle/4jtJmnkzzGkKZfMGNRlKydV8+FfvtiawnnDe6OhNlgG1e7vmoHOhWgudLsgfB5nh1HDLfwZFATj7npQek7Kl/otb41udnZnaML9ksHKY6415xkF7ZuIkSHOu3x8NwobsYneJkVxnO7jfN0dJAvDtYu1C45InkIY8k1mlmTKiTkOW52pS3vMgHT/jzqg8jYz3FWCrvHyPgksFo7xwDE+5Ut3SgB6zPp099+IP/hAy13Kbs2tpII1w5OtQMhP3Mwy7k06rY5/Q8B2haR0jeEwMwVn7KSjWLV3sRti70zymE6rHw03knay6n1jTAMNhlGjJ8E6pB9BXU2CComyU0PEhKOAj7tztQ3k8fLP1Kg4KnC/ifvA8P7I3LnJoygVo4Nh1TOSj9wBtxZ/FAXH8cxcHvmjAScEOH1CTmRpMTNVwZIrGWI8LffhFurkLL8jXLdfOL8vWafxUkMksuLHeoizXrOOFtFoqTfg2PikYz3eN782RRFlblOI/1Y0CeldSqoVaEKVIBvEnUiPYYTtq3a83zkNatWsb9n6emmRFExTDjCHK0Qy9wyva4tmERnwCjCgoBNsDBiDanssyJvb1dJxBcBk80lGa73LI4KxGsupLiPSCzyOuO5Svm13Y7xb3JpC+Ot7DTFeM/Ey25cwtdag2FVtq9O4sR4FBzhCLW7Y+uef7A5mGbRLSHdqoqQAqWcI0EjcUmuOSETqiQWgp2uqgjnxWX4iEVc7Q0/H3Kgv/4JcxDpyZDn2N7b/sYaUcIs1tuCm76B/mygPvGjxGhebW+8ZjNxAQf1v5hCcou5NUTZ97Tm9uopZUOXlYA2BrKntvIUxIPOnd5mo+10wJr2KUwih30c7LzMRxsrg0ZJ50tTwQqrna98LSAuW8VQJoQgpDZEnMh1shVZRtrtj2fi8S637a6O9+jKHGgBWDV1QIajXHil2oj9G0GzEvDV/tDe/QAYQrJgYlYmca6d2+LAdnzy6ZGpmjv+7lEKfpHgLw1ZEQIKOpayrzVYjTmnUVnvKqWI/doc/Y6u4NY7UAIhT1hPQHxhqGUjPG6S9r6KAqPA+ltEF5d7519UcHzqVJwKEI9VuRlLuSkj3IqvnHwf6jD4ODRlzVeo2ZDG6KNjz2p0ciYoLqgGbf6P9qa9d7F5U9U3nWUGimnVV39TuSeROc5lXUnR+f7Cbr+8E6t62O/IFY1Ns5fd+nHUPIzCJRSmUkUKUufLwJMZUo+iZyw5NGYJTH25rrEdRlkNySBIbDmD7RGs7tT8OOCRAQcMkAXm2FhqE2qfzXpwKKDTsUGDIwjTou/mUDnq8UsE8J4V4JVTCP99tJDKtFiI5YbTFpLb49PDm2qgVBEZjPnFLX9biYgZ6y3D6TYs4bhaXlRa4TvJBYVvJ9GqvLWbFFeLzuqsckDtBPXZ9sg4uCqDHmWTALvACw/dqSQM6uLzRt0z/Nuf/rY/yStHAQP2lIR2vCYvsLyK/HHl0lb2EwS7u/IeCbY7oPofUcuBTX/LIK9KT3vZ05c+tPdPcbv/vaET56g60Xfv7kg+zYxGTcr2sYHXIY0yxx4N6m5hKTKFcz1N2+ulbC4dn3ocO4Y68ZgaU3OlWz0bOPHrQf7ysyRPrZcbq9X1MlyQeYwHwZhLGi3I3BtL+n+wrS/ENIGj1jVtBXBPhAK6nMYgaC89nI+dBxnCJS85cIGWN63K6RePlOqjrc4voDAsYon8PU2XGu6k7cMP71aiwCSdHWAkUsStudVQYc4tybbI9yMmtT0G1c/EP26ez8WXJWC8eBOWEoCGocs2RCJ/NEO7t1o0AoO7fk16ZnYmVFJxhodwG/D8LETu5BaETvB9n29/k+MVKbx5Lg5LO7Ch1qzIfKMiXZzaNqQSaIK3HK9gTOECHhmfAKFQSGJGpMSmFGGuDDAtdwf7rpZcurw4gF1AH/qP2sTL4ZcwcV/JQ13H3zGqn923yq9JLSpbu94s5MT4uoYc0xALp1CeF6w3WsZUrxgZ0sAZ1LYcxfXxFTp4pVmHM0iq8TfdCFXKG+v3lv6EoujuspwJySDCWuBUxGs+UCeVpzD4roFF7lVgASYBZTJwWWSpVaupFPb0M4SRuC2j/df0CAq1aTKERRR9mCsvt6LHx0nc8IKDRfyWtryu0aeXj3LA+Jp88kAMkAwWnIGPng0w/U7fMILAkwVCPa8f4FtRtNSeul8/ju2NUPBjOhmu3fsFABDApWjZIfvMIn/ilfSwtxXifQdkno8gzd9UEz64XbQRnLYEEY4bq0eerbtJfBf7QSP9bujEEh/JeNLxes5YXnikPmPdqrD59wT0BKaHF7lLoOgJXlYhFdmwmWhISbVExy28pTJb5fnYpmXnLl7/kXlWC61EcCmcqx9tGxrEf+yD4mR0lKHBpxW7EJsJWVq4p4/LqjELpuudJfjslxTqZWT46ZJqJ6c1Kl/8zWdu3DGhujCXUuDyJay+wFUQxiu3D8fPAPUDia/wSgPolEW6vIj6uwSEuM/ZrYCGi3kffi9HH3OVtMNVkrSOSZsDj3K/dEPJYsL42TJGu01BSNOdJjEAhDpeD+5swlWwjcolzyjpMw2VmdOcZQ3vpXo6t7CVbfdGFf3syRwP00UmhEMXFTu8K82heUmfv0nq+kghq1IiboI6gZP/8diUi4ra0x8ycjz1m/ZxJCjt/lpIlS8GFW+pnTeL1ksX8vYo0d1Shk4xrYnwzSdH/z7aEMMZTDL+/wOtgIsnF6B2CyzDlaexine54MhuYRzHs96FO4M1xhr5vXwGGg2KUaRavNY4PBfkzxg4hK55LxD+of6V8HMoYHeygm5JQQFQZJbdKH8nb6k4D2reMW2b+MK/Gc47NkJ9dK9eREVh7pk9kMXVMpicJlK2j2plPiT44KLuZdykXXpKtCZgiO/jVv9oU9Eu6XL4+ULj/H1vqvf90HY8kiahBW9++kTgv92OvuDANobbGzigdbDx8Vs0sSsCO9+j6/7gtQlQiYGYRMyureOC383/VNi59pFK8Y7orfONErQbAv/6zAbyjNuY8jKQ86qyuKSKW7dMD2wu5i5vzOOrBTk/hPtSgAaD4PsmtdttRepb7ZidYVOu7vPtCXIZ24BJ/37nantMYyxlZLkf7lU3wF64uX3W9+1F3ZhQpCqAIo8VNZGuYQ7cVv2WYY2+DXxHfm7SXdWEnGZJV5CtDv1N/MyQEqcwn4aWSFCkiAC1Qccd+Q6dxwrUFu0HxNuAon1qnWcYD54VkCFFhJJfcxhoi5sQnzmyffJ3spwTV4+QF4xirHNBSTf0kdpD2/qh24N1WoZaLy+HpiKw9YanGbIT83lnEDoARh9OJLkbXKERy7+UBOYr5wHIXVtKAn5z/Dqm0wvJionUgCUBFf/uVuzHfTtM19yRbVGKk61HadHmn88FEiTtaHmuf8oxdkKQ11/WVzEsm34jTBff9qtSHB5PPV7SeR2bRQJ0Ukc4nf1rPXRJqqNnflSIYZbyuvW361Ws3b6jUHIQkBZRdVKw/eWUJ2tX/kc5ISPWE6cBmapo3dxMvAX8xEpUr+IN3RE8Z+LutJNmBZWVgkWh0MkX6suCUk1E9ltsS/DM5/AnMFvYDPqQRPwJ4yXI5tk5iEXhtl61QuunzmlYqTmqWNri7ErAqtdWX3x7h9sGmc8hUutdw/7UZYo4fAh9lfmAmoisp3qkpdBDEzwGVS2cCP1NoKHvbbOfzm3eA83vJ4fsyVJF2c9cip9dsw8gRU6rMmIhWqqSXvOPjKHTExnWmR+qMAyagjCphWJ+WK/P2ijOOnEtyPex1rYlTvW5quixdc3dq5it1Mj9ohJEwl5ivo8z4VnlWe3Xf68ny48IvDlZdVXl9NX7qZbJqA065oT8NqJdoTmGFuaDAr4ZXsPCvFdNIprpk/YBjSBidvj2cvLsVIfa1BeibKHqXvDkEsswss/LPHjv1ZYAfUS/htPMsRiRw10cr7jKFr8mJH5ShSAdBlj6nBGwfXAL9Bir8lPmyoS/ocJmlyAgzskoALINmJQQd7rNqk+2CMMDtCbomJ1VyBU2pQmiPEAiHC3qxUsJEmkgIcKLkUE8T9ct627K9lUbhz0oz8bUuJ0gE4O+Yt/0P44Tbi9vCpxsMk1ihsLl9GjhfiEiPKvrRQn9xOs7yIjOSO2LK0LBzQbHpnQZBT4cHdaB9bI8+mUH1vkTlV4N/co8tqrB++YWihCJ5x/WpLrSTMPYxREyLYYWtUWtlTdVsfa5mRKXZY0B+9AM7q+lazao2TZ+F865zYec5ePRrOPTB6uIT4bjKlqwTSaeZMAuKrOJ/WwbrVZYCaILqpMwwVnZ7aINB2DqmHaNAZGNYF8ax14dZGHb9dCKlxanEiR/Z6/AkTnUp4HY43/NPTnG5zvKjmmvimJVi3ZuS3eJ4ud9akFw2kKspLvBn+AvTuCQjwRRiYNP864Ug3eZRPDjrtadr4tVAYbEe43OIpyOCW9O9DwDV29Kw98u5mc0wHRW3e2Tg6t6BOKZFzsQSpQgeUaf1U5uy8RE+51KfKX7tyjshmRMa8HdV+sbJoAXXCOUbg61UMBDijZHzkOUn/W2rIPQOOlRrJcb2r1fTTdVWH9L9fn9bEnoiwlFf2eOzWm/n3P/qI21H+o/1R6Egg6gLuf+6QR//MxLo6LYdg/lwabcYWe3RNY5NWTbGGvAi906wUeXuiAfEFFzyPH3sEJQOIcngo/uLPTVEZOlxqd5TJ0KOQhnMBLeb8JkK+zVfDo9qwVIJ3kN4kCdRFaSQj0OJE43GIZzKa5oC+K9yQyEZ4AEOKUjfmEBxHCQS63VPc8TcjcCFd5OJTH9xDAQq1oLNtPEL06UJ1xGEKWaLBFRDqiDkBWYgtId2iExIAkA1ooeFE0rNV+SBPuqhsyD3v87iPFgtcYOC2jyhOhyMxUhywzLzFsqt6EU9Yq4KniJRvrFsTDwf1mxxBus/z8adnTWMEgnf67zLMf1L0w/4A6JWZkBSafcouJDi5/zZU4yCk6gVjtSYP+A6UHqCqGqgGk2N45cK/gqGw8K1jOMG3T8NVg7hq1gF0Gf7FFCRDTH/QxvMwSlZszV9lUsUIUwwOmhaI5+SDQJAZe2bA9qFduNgOrKFHQJc9OE7lETLsyvavGdkpPkbcoH9SqdV6zW/yGNCcBpgdNbvRvjj09vU99PEdE15RgmHwqdJItqHZFpbpslqlfg8Bq7b6k7PdI7TqJjb/tIP8XeNmIX2DhOF3Zo7//n37q7Vdl4SmLi1bFOmTVfcLYHmV8B8ajXOaIy50/LZW7yfZJZq1lKiBPjI7FcP+8qaUAla2EH2A84BC6fb3xQPm8B9xAASKR+EG/Z6kuvJyg57WUF7+r7CH4ZwQsZ9XFMA8LKAahEkrSolN8/lTTpfNl3veq62PMPoavd3YE+MrJV2oIsqSQHS50Z+f7tNcDjv5l9RafzQRRy9S6w4nVOZwU+V66aXV+4yI4HH4T4mW1XcBsEd/YACqYVYqB4PhJjLK8cJV+wXj6Kal/V9we7ZxZCQKcJv/ZUb8ppJtjizuUFsn9qZuKlpWmdVg8MjyCeP0LiesBiGFpjcAiJb+6aBhTPIQ8uDcw+bYLKlGScVHss6BfKzMUtEekOanu+LcvZk/R+1RBsxf8t6iJ6dIy9P1f9d3OECIKmxapL7s4qLaqPiY1RYNZcK+aW8tFcOm72WEmB82ucoiirc3tqvvIXMXMAz3AqDMQNQIR5vcC7vxlPUHPpBrfeyLMsr7YXPB83iyfrVXPpEOBLM8mSM0bg3wRi1AyHseQo2176PbBqJNs1qfEgoWEoiIqqXvCSFzr2G3ygVg37iiD0dd4ZlwPn+Q/0yvWQVvAYkKkate07N6AaTdR1/chuaMDU8l7wXB45pWqvdH2m1xaLv3lKUhRRKzZ02DD2s/VkbjOpOTaX8Xff7Cyvn1DXBatlgVgn78XFJwk0E+KT+Y8YMH/L2gRp2DJWt8/cAQpUySZSk5hBQtqEX4WHY+sQ9hljw65yXKWWnUc/cD/m+sw3pcvGdLRIKSR4aSG4UQ6jWrWHBWyGMKgEnayjWFOljrwQrfQkT4LIjnllPHpIqzY4CPZKHRMoikpzDSGxlBZsIMvWFJWg/YoUdx/HG+m6aP1lqa23c1YQhsEuv3b230QZzk6Kcr4uGmMyvnYP8xjhbLFqJjCKvAMX52sFQEo7g80fczassXgbgxOaKgOl+Mx57eiXGJha9iwZ778zba7u3jWtpexUBigm+AZW+d9I2nEpjaVLAWbMoRB+5wrTM/1NGSO6AMupILIW9qzIh4e4KxXb/zq0ebFRaQd6KjeVanc3e6IAjhj/BNkMtoFiB+b7XpXXOjoxAlwVBNC0r8uw1DNtpPR/4PgpxocI62fIC/Fv68ocRqZXRto/uv2Sn9NAzyL47vpVMr/H1amMxlWjIuvaBKUndVm2GYxS0RBD3nHJYkFnOJqHancIoopFenvxDJB/76lzTwKe+xrkN3HIJR2EUKe+zKtHFVXYX3GZyk1BIBRWFlobEQ1uPAmtRdq+X5L1PxSzDN02Qtnx3JxaR+XCNaiuD901qqcL7Rzsjg8KOsBMJdwOSxGpAFX2mkyZ+EYc7Y2sntskktnEStcg2ouZcdrgq686xDKAh00+pzU6YEv5Qu2PAzSaC/46BQIx1XiQfS4OfR3t7kkfij/KqgL12XtmGJdpCf+oW/SwH3n9X+UNx44uoTXfBGmJLjVRCv7JG34avAQcnG0bOpUqKWRke6TDaDI4CDKtzVksnQFWd2reOM8F+E/V3HouhDWjWzLHMDH5iM1qHWY8e5727ssPrXctlQdwpy+9b4iyDJeREkv5tULYFz2mt2QX4npXn95s66+UGO9kPhWFzHo7dy22ySirtkARphrBfSl090WwJFVsd3rm+A0fsNKAkcvTPt6iz5qJpgfwiCTw4tMTVG16bo9Aa0nIiiw3ZqTB4Xoeyswrm9WUYPJB/d3WGaTyG90zb1FbsYy1vEVL4pzK2Wrh4A99sg6GYprDDQ7iabT46rnPYRT5yQsME3i6phXeoqeXzox3uDjGTB3YLckFG0+1WuReJG4RjOeh6IHHYv2Cfyt+VHt8VKMDRAM43xMJb6R2Ub5QPICM7G9KdrZ+iRaJeCKxr2CuDxMCfP2wc6nPh5PePNagxwWIygWjaKqlAAO3jDva0z5zgS2DzaiMoNuBUsRAAwa0kRFwLOTi5NjXU8vg7RlJlQy1keXx2lvofUgUpEBfzbDnTyfcRZxH2yOs7yFQBfC4wVSB1l8P8D9yAipZcyjRcGLwR6W2zvJ8b0FZT3cwezktMGjqEFWhWkWEbOfoy2/ujqAexNM7dFFwoevtN9KYAekAicsfgd1ZkhQCVKx6cfUvUmEkYV0T6XMEc7h/UUhoVR+NfpakSBbuHp9sPI8fCm0MtH7A5lDhSab40SzLZAQHAd/r7KNBZgK9Adk6ohd9v2vlyYzTvRk0Rl+CZhhFlZvHdf6FH5k26Tu64ax8igZUje6khVevy26mZcgh7qfJb825ECIMGF1Mfv0m+yAWXu9dCTs2gO2V+Qgr3lHzc6NApOav25/u78SD2jiwChxWAcfX3D2zr+viNbMwyakK438N5hPwliE8mBkFqYhVTm2VO0aSsBB9dUzfVleiyc6cVS+3zVZA9Afx3ulX9EJmWe9owHF6KY/NJzM0NnuQYteJQRIdbxm6Qr2mzMASjChJ5RLnFAlidAzUjFLiiNK+iHdoLSySoe5jsqEqa19BpaDE1LXMisuPwAqwBrtWacutCBEAwkTKDId4aemyncKmJ0XpR4KcvLmfzjsBj6QpuDuCpi0ijTzmH2rNhJZLEZlNi/hSnbDjt0kE0DsFixveoMpE04VCskKqOtylNxJk0vJBYkjZDBKcCPPRY/lvjIGgs5HoFF0IQyf40YaQKISUQ9rS4nGy7ghYCQ1VSgF0gTGTmFeJQVK5xfhubAlY4AhfLkFkAwt+ztml3BpBkY8XDDrxB+LzVyY8atu7ScSrobJwvQHG1rRTe92VK0ZhwmFml82Zkm5J1rwyjyJruisdA/d1Mya+9J9LeOYV9Ky9ntFPkJCJFlzY04ZppTRG/YTouSU3stBLsn+bK+E1zuDXPBqBUgV45CHjXhaod8GgEt/WqoWidZiitpWWRbYElCYIOJcgZMwwX+gLv94LJHTNexnszSkwuWp9EJbpVZlRm7fFj68ZZxWLV1EgTsdNBbqwhjAne5qf5hUPWxmLK0WYIQclV2RNMvBcXxS51DDO76GGfUYMY/Ex9w2CiX1Hdyc1ZNBd3RJkYUxw5lwEFPiIfrI/iAv9Be8UnOgxGA8KHTW5HjUyqQwwy9DY/b9n5opx5exoH2U8ZN24Q2s7CD7K05sc3MM8YBKSu/uaUiKSa/4RFH4Ss62fSnaexYY+al1wloTCnfkH9L97HeoQrI5HLuTkfRzrt4Kjzhz+Rq9xu6ZhHAqBqRA8boGG9CNEhidJEqRk5a3F4T77WDbPUhZvP/s5JBYlUxfXiTGuwvhnpdzz8B/XIDZK9/5hFO5U27QjuRg4zDogni21BmJHJ4MBtg3bJ0+6I28VQNximntebUoxmyOKVekAUISYPVw5Me2J20bS2hSwUaarXqRBoFh6ffGnh2ES1P7TvJi+0CcH7kYB+xbUK6u57A2WN3fzLbuUb6gojMhNaXBhD19gf3S9tBGJMGwVf23trbC/hZRNINxUulFoVror24zBZvDQYAAB/HPOaoNGNEe7H0vqXgw47Fz9tRMNObE67EE3XTQ+EWYIFdIbrCB3Ytr+a3eaJDgz8ldlgKjeTz7vQAHIum+9W1K1mT0M90JYjMutFl4iMidJ2NauuWTHIHaLDyOt9CjcuWWE/a6ReNz9UB6v53PhsewpyWZHzn8WknTlMwtJs285ljaHHqSPyWLbMex9GlMgh84l6oXu5X39+ezBrNE6mm5Zi49OR6SdDEJeXAFkbLFrqKpa+ansE4LtPHzrF01HshsXIUZAdF589qf/9OdogieYp1YG4b81dDA8/HI8i8vyRriK0le7gNjIuGafyaukAAr+HGnFFi9YGeZ5aqYo7DxJks6IcPGjGKUXhtvZyrkCZagTcYnrIyfe6DTbCifoyvBElcSRtFfyKgmB0g/HHrDn46siuj87cKq7K/mWj+6uRl/BU1CSoCryayMFPV2WPJnT3bBZo9TaGoMl+4AJz3BT9J33nXvX2wMn057Eo/gHDGdMW9OBhnQS6qLKiyt1sPo5FEYPYEPvxQ4aJXnrBCorWHpuFeoMJnEdXRkjVTP94gJCR+Smrrgy9uVmXr3y6C5YZZckOg0Fk/Far5dNLs8GvLohGZw9ElsSG/lLxjva2nMgf7aguwzvigQUtpxyaeoULSAcX0r9jzJ5vbuy3cFfqVXweFUWVvCmwsYI4XR1yCdVmnJtKLWaq0vV7oG9PcLMIHD4tjr27QCO5OVes6Xr5Azx3gX+YML/gg++iUPU1zzrEEs1y15QW7B1PGeMs7lA3E85SE5EQJous+MjBxIenAVjqCLOTAz5G1Xhl6GhQGkvAsbD+7WOj9adcrVxkz8ebF1mAWPModJ1BvHpUxJE154PIcO0zAo8FP5svnwmAtd7CqVhtVgA8HXDwMUT34gTElX+Y14beePm53pLFbLHeZp3U9b2IzoW1kRW3LMhU+5E6AVdxrZNXBJcK0BzPkSuhJinY1AZOtJpEFhN02qosijzAdt1cEiTQ0UoMATQU1J7c4XgJGcDnCra6YVzap6+nplF5L18EsC8WRdToQ1Co1WoYMrmy8nboRZTuiB5yRwtyZCsIS3NmpVqjQBSE5RStLDUHVZzkca5bYmf/XzJD+DCb7+g6Z7T71x8hXJhAmIG/gVOD3q1QnmkY3hOMN4B8ZjVOrj7DiIzl1gCVcl5FyL0Gjn4uIIlKVItaND1DQThYp2azJHljo8YV6Q8NHS9VPxaDrQL1x9rnDZQI/tUKdGOQiN7DEtGJSceCtIQPIin1uAclt3kamP0BUOvJvLoHmY5y0QT9yBDrl0ZN4PAiWmJJWjOoYKRqtfaTumDc3CdyyV8q2SyxV6x4axkOZoNaI3mdK9vPL5P0R/r3gTMdIAIMA/32M10DYHQEfHNNFExpCbjcSKzn1hsISS7Bs//iJ6gF31eQuMzGQuEBul8D95nLOTe2A7h13fEJhe2Ndmf8iH3v05GBWbdFSCbUx4fIGvb80hlNUcw5mqfluAU/dsZcrdo1U8OGSA/xMabV1yXX1qCGMIVA526tbu4CQO5WZJviJmIVsPCiU4LpbFl/lilUZ6JovchgzNcXfm83SX3b2F/rR2WIqBrEFgCmlxR4h7vxObq0sEq/SDBdfURE8OwK/pV/j6t9Dx8hQVaulpHG2tCKvPfePrOIHjV8qlRhzbxgXx2+EvytfPXhwvOzW+RcKyQVFc1lC7OI00Ej4C6dVUILpKKNgAUpHaKDhDqswaQtlPr7tfDXv5MvB9c98IjJS7p61m2Jm4us8jSTpB7oPzODPPH07OWiIKtmEIaaLsqkFwYWP4NOY5yzry7Afq/0iitcLz+edn3VpvMypquWUYIqhmV7TLKJdMdsh0RNFuSBVzDR4bNXVyDgx/w1XRxGwBFAwUZbC0G8gJ0uXlE7v54aiLMQHw/9rX6r2vrcVeUz/UTR1GA8cNPaY1RNk9DRpklXyvUUlgqsNpF5wDbGcvO3C25x/C7Vn/06TNoYsSNppYQcR3isKVMkKwkN/T0wOZ9z6IAPJ9YJie3nCNkTwiTrUqTlezxPD6qBDp7hVFznp8JAqrHg2zVvuLeGVK3RObF1gZIfGRLxcqFbBUGgxIEgEEQ0qz6JKJxWHn9Xy72UH2dCqFa9yXS6yrWaA2KjAKsQheokRr4jZIFryoxDM58UD1IEnWagv07rLA9lyMuVw+IMSYr2Xlpxzyw0PXNSGFOrNWJp19l0DUcPBNvRN0x/qM08J56hYHYru++KPTTgYJgbHRp+OSW5jOiy+iV5UMdV65bzWPuhlGK7jzaM/cPZBL1dOUcVORhoNh0Uy4cRcQOoddl9h8p8+NfxWjjjHYqIuGoPxjOnQgrBDaHFfuk2LHP5VpOrlWIuWi1KVR1t9RuvD2qaF16AX2lLR/G0bYZ8ojGjqqvZnyILrXFzfXJOx4tBG1+X0CoBOx7WCo+MA7rbNTUsLHhnZmAWRo03Z7QNQO2FGjYJtdseQKTfWbVh8HeSNAV4TffOSKsSTdn7wC627732f5pZB7t6TCRBrQUqfpX36rR89YTWhy0jpXjXGy+eEchh8CGw7gu6wXNrG94XIZdZSpwul7zmSc/1vsV5NZoKd2xDutVD6hrcPV3TrgBKjyjL0vQubdEBgD/osBHEsNCuaJK6DVDNGUB69EsKUJEh522ULkN5QghpmataDjpv/uNQuEwl9T3ON7wT3CjU53zR0BEekQb+gKTtfkrICKYnQJB4QYfuwvDpg3QbntqO1GaxO/dkqcLB8iynSqY1knmhOkhPF5QZ4lF9bmupCrMMmmB0ztIaHyPyloW6fYH/W3RpCKy+M+6Y53Ga7AYUy01hxaPM5yHrIwU0hiSIj4R559IUuM18vVopfEhaF30QRTRa5YOwXCimzzn/+3741jfelhSIMLGo+ZSLxfS57hmyPHlXSCqkbj9WIjxj/XJL9VT1+vnJFZpEQFROYIxmWh9SeqFcFi+1py1++Gv3QjTmZAG8uJSASF2bxs2/VHfLXzCG1U9VTX+hM4+vMhjv0HIuIG+7iXVeA41Su2jSDceY+Wy0MCM0z84TRTbQYQdngFcK/zoh79p9VTcD5S7ffGT9S3tvIl2Yyw08UWBBKUiZsnKlp16+3y9Op9sGzMqedUEyfwJc/48yX6p+NqZeqiVwNwEVkfF/md9kvGwPoPxDmEZJEFumbkzTVT92EiaUKzEW+ekhNLzNh3LxXWK2fxNxyBDjb6zLdh/RimX+G/NpeyJuRGzb973tK+UCPe+DUnwQ/+yPOoKaiTB42WlSm4GkHOeXhMbBbQ3LYjHsjoQzJPMXNCry7HYvMRN+3MZ1iMt0CnmBewPozUw+uc0XNBicokO8Oz2Ih1bcRb5SpY3fqZ3JV/AfMptVScZFkCVOGdXIId/SZrtM88wwlIxTouZ8PYjW9yQHQcAzmgZeu6HSO4Fhv81UiXT2SecuTtf9heXcPrbM6PSsvG9vqXUyYamqRHfeCUfclEScW85BRqAHfhFChQ/ZvVByS0XaRXUAIRkyeLDRMC8bFTJK0KqnHbtROSeffeTepMzpZHzXWcE4DQoFUMjlLj1slGtcimV/VSoC4l7zgDG9qo4OSxEO1KWVhcnsE0ynMhwKcpom08sZX4vWi8Kq7+hRzeL4M1b/pQN8mszLlz0ZATo3t6/L0V9PFF6nlTXGfNdJKs+EP+l6DTvoDqzne+2AP0iVgccYkCCtJCaThB5+HruWtoHYu/rqsR323w7OJbDEtWxk71b7C03qXkH49dXCxUKhHNOkINUXCDLBghlFZR+tmZo8yGduZzrV8Ue3BelieueqpCuLSEcgcibljNRA0KJuRuHd81+cxjgvMuCDvK5EYN/kENjCrSPDIqJk/LI/TuKswojKS6y0MCEXQMiFTMvE98TxqaDh06AtKHrSLpLDDd/pbb0mUd5GVyoA3Dm3XMKFVgyoWsRZipx/qx/Xeiw5RsBw6VsdjCc/9YW4hDvgo0hQr5Lwc/RkkhJdsXehj7vJVK37EB/ehhrTZjansBg5TwrBP+W56LY66bDYi8bTzk4TtMyBby3qSjjpTr8vfYzzK4yBTLmHq3ZaXMb0Y+zoXDaoqcUuRa1GblbtMJDdSDOgaQY/iYNJN9BwS73GJK0ylni9XDCX+6Gt+Bgq/mTMMHNE5uNUHnQ1GLV51d3knqhsG6ObSRRoYab+Ox9LJfiQIzC6MWLUlXJ4WJ5VaPhQh7gon68MfUW49nGHbjNcTd4fOEz22kiepf2TcWC7Ed5WDeUhQagpUACaYVZNHcVIEV1vfK7eNj4uLYBiglVmidxXIN8sbIUakNpxNnQGkYkPYgPld+zDDyNYONkP9k57tSyRwcyEq8b3GAm+dtm8jzAU+neuxoj5XmJOf0jP2ZcIbZI1TgFyW6ToAG72kaKsunX47HYUu5ubRfY73/vYa1e0rYTZCvhnVKKzRq8jng5BO/9P4jCTdsxxh0MoMDv9XeXfr+0gOXcGHJpsLd9feSWLkbaR5UWIj3yP2/gWFI4qFF7q6UaS64PB7QCxYYJqMuE1woE4Oroy253SPmA1yQo/q4wrrFVzWzgOsiByUAYxATMsneQ3dBpKXNxUvl9OiVj5em9skJBET96YMA9cNR5gAsn0LFgOL2OH30c/lVa6H2WRQ9ewOn7l7bj19+BW6BIrCo6D+7Z7mMlmENFAN8ed7h8tr8UOReQYb50mT1gfrQn9oqRQYgEW2QDGHnsHEcMZDjwM4mqMTLAXfdBwoH9o794gPeSOrlHTlBaVFQefj1y1awCEJFgjTsfg9t6PXcOZsxFhsnn3oNqMAfezsuPmj/LGm7GuXFBDaI4yLb4XgTqT+xJtsORMI6gku+n2dodnQpb4xhpJAZutXE00JNuvyrH2QU4Ag1nKenJ/t85H+qWqJXF7CX8flB+tV93FKU/QbdwOSRRfsU9vZVvRKsb8GtC50cNw2uNkQGYKmdKAyjwHDCaqVQ8bmQyI/3D2E7R7UD3Hs2rFYLMYmoq5I46APsjxe9N2SeMCj+L06jyiun8GLNZNqfFErfCVa9lkK0NoQuRdq8yqwsU1BBcWzVlRf5rzN6lXeyfxI/1W7lX8YJIo1TcdqAVWOm2fO4EBoVdEWcJ7WsxCxo/eAKsB347WS+xwTNc/M9k3OcFEzDHQS2Z5rvH7SPX1zUz/bv+72L6LzP242/Ezx/3DBXKTJ5RP+6N5Qajkaw+FLKqbu5VLDEaWkqoSMLnXv1ujChq9qhKx3gs2uSt5ROUFZvCC6cmj9R1pRHX+oHbbmVrZMnSxGn0aydrBaoKywu3CZ3Ffzo0StLCWDw/XY5mg4kZaKKOUmHC18W8asJPzvSQuJLLaH2XBsQRejvF4QVZbcjvGkpq+YkX2+HxAoV8jdXMm6CsE6kTjqJWL4z5KakPK9/xieYxhYlSzN+arPm8iXKIMkeWdRDhxHY3P8Onb64HqYF3tSXgYt/R0511kjuN1ImAzQoPYV7yAyZkFS6x56zIbUJvNkShzdYj1f9BjG8YKJf5IK+LIEbz7OfIa0kzSklhgwvakxLtNB2wV24o5H6LoEk9oo8c/IF3rZ1f6PGn3GEWUdlAC0PF+3YtgayOet7zoqlQZshXFZJFUkr23nuUG9LlfgxviTe6I3bh+N1jQ6myRdmhiPW6+lDID5H58gpWgCNCFe4kNVwRt9xEJSy0XaeTMSCTRz2RsPyULZGnbRTvUoSYfPO3NnrBCU0mw9u3/JgwLkVVFXehqm8tawZmdQo7wBYdxBGTX9SPE7CFJO4qXq2+t84WPhn6vvEMVeGLjK/U/qmxOC/U3QBr0j12pYfwAGEeNHqhhRspOju57Zn+A/EhajJxD0BR1eMegP5KptTBlHR/K/rnokwX97IcVI0tnUbz+bnSKeWjH8LuVqIZvuuRWpFbx7z7we9LUCs3OPA1Re1D2sE8LVTIVpEYfgzaNoJ6mit3bqNHfQPMCwF46oYOWJEgN4Surv103UVrZCKsih5toIARv/RZZEZKH+EIkZR5S9cHs7qzk5RLrLR8vEUGRW343hsfsUGJisdiHYpqx+gweW6jwWIfaVxa154j7wnkHlJA1lrf8chB50yVMCpk9yHWIlsO2QqNsmbaGQz0WdQV9Dd/AQB4WtCGKxxBecTD9dUgqp0p9Gi0jD6mqhtpS4XzkgT1fTFsHEe1y3XaCjBYAIXXdzm7EhUmtcSvUsoFOMw77vU3Urlg8XPRudAumK55UTM0ZsN7KsaCaWkyf4J5Es9FTY1CQcyV2vbX56ZD3XVE12Ip7BjMTo/BnHa/3/MxV8ABlwfKLz/FgZP3/KzRhct9gFYci5xnziwlevR3sfYxW52m4i/CAOLrwaz/CbNK+LyA2UufuNbP7ZMYXpXFxoi8sPD0jFeAXpBGC5foCBNnexmOdnEuuj9oDS0rxzAUO2MtG/MQA4vj4To+bN2RZju+rj8BP4sF/vyNI+ByaiEQkX9FDTmQpML/MPM4ABuZWFKNKbEQ0o/I8vkZy0MxkzyS2gbX2Fk0JMqazUN22DR0x1MKo7War9iBd9bQ2fUH8hH39li0gXAKIiuqGqN70+cr8Nwk76aLAfnog3Y1rsAOoaHeDDzMz+uFKx4Os+7tDy1iBw++JYMdw7bwxbWDI9JPXCSc3vCnAdVqSxkBgY3mEZM2Z6I2ZkccHonKhaVk5leRRGn1T/AsM41C65dh62ALB3AOMN7SWBf3Qu3QVQO6BmGpBPpZVETbhMea2Fdev9UGl9ka8zblHiOjIZMf//ew0ldSLhTCUNgCknrr4IcZiA3dlIfBIWy8xYygPFO+qy7bqadLdIPJmoJ3s3kYu1ESa2/vFzzer6Gp8wn+xnpX8J0AMgDhtrUuBCOZG/Gjrjb8X6UACeXSFFqR8jlj0EXLZuOVoATH2neqUcdG2nm9mnemOF64C+Zkbz/gigr/D1mjwcHzVEpzIMrz+LSC+Mll5w+9JjHDtPyfe+0Av0W6jOdDsVlDZemL7doDHuEoT54EeGRcH4V9Ju8NMx2qYI8tOOCAoGU3Yz3/OxuPvqxJ4O4kNKvAfdlGl6JyrHfuy+fnX/PCrnB59wXz4k0RsOpI93khmsc61UQExAvmyve54I8Ur84s4Db4NBtaXW342o55YDM7RoVxwbm5MzjsqS8+rF6DKlXbQ5BzVpHRFxl5dOmf+ceAg6vnnVr3sYoUGL1pF/A9hfyS5GuGlCWr9xrX4aLOv/lGLN7P/rJcZl+MfbHSLVKv4aRq07bcRMP5qXjtp/Ts1SD7K5HhOe3DDzvf4r8TFX9IUUuxXsF+gjxKncd+Ipg7kvGz2mBRkXQnLMf6ZFLZHBVvALY+DJ92JTHZoY1ZLkROD5bQweyqvMuoUuca39AdwyiH4Xm+CIUjz+1cno44OWA/SQrKomYgWrx3jXPu990vu1PuWkPfmgFjQegBmaJvMA+92tajZ84BKJYtruEOdghrKnyBSwQ5LhVQ8ShComCvi/CncXoq9H4oCQ7gIz4lP0IL4IqJRQ4BePVmpacowpYpTxIPPxFVvulsTALNJW3HiJFbCLIV/sqyzkRFxaUEng0IbB9nVv0kN5b0r/NOets59Q2NB6s9R6YuncdumxhFBUOCzXBmTUxlUs6ynf0w230AOQM0NtEnNFcjOcPo23Yrf7wqcI7nEZjxuJhcR315VbsmN79HVL/ogJ4Z7FGfxlXXXgkNRBsGnIhpYl9RNxt7QAe0S8tE0a/gkYWPadHalnAXLPYmccxJIJb8aSnf+uexgw3EVN2jwTTKfqcEqXA+URpS3nVRMh+d9WFMvBkVu+o1pJv0j3xwvmikU+sSqPAB57mGCUvzMPD134f/rkt+1ahClJc12io/vzBVqipeZ7ocs+nem+DhhcyFiJOKgYpqsYFfg9ValDMPAgl1Zrglzux52XT3JXL6iY1IHTSwj4m+jRsImoZiiuGVL6YIxLRobpjpPHzgmSWPya56To3uzKuRpD0qso9yMzMz5wX6tUL6r1kUuSwojLR1crb5CU+lrqcKNBio3ctKur+1Vo/4hc5wSyfvCJPifj5/VFmY8x0b1qWBZkriygXRaOjpr6f2RJ6dVq5Gj0oKihqMqztXiSkvUtst8dR24upzySiYDvmffGzbDSzPa3KdhgponKxmNFh0wAem9X1EP2xpJVvyofG15Vjm/yCVWhothq0zRFSU1ZV5GIjtfdiVyWIUwZWzVk/9rLzJ6VfYT3/0EAa1evcXuIt0VooN9t2HJj+G4W5mwAcANIvj8XpTgIk6OQV5YwxPpFFcmVdwZTxuidA9jSVjgAfs5cFBgXmXcPFJSnAzY6bfUzb3vPhvifX0QWQ6GJ7BWoCm0dxJcGTZUPGol1ljA6J33PK0Z4biLBC6QG5eRLKgPuqmLyDj7iWOCVaQyt/WC94QUY72nS9qmCYkvqILemw5iMjLGnNDhxXMP7i25tsz3PyL9AryuPcgqSDN7kbx0r6INHecus/xL/WgiVvNnQnEhEfLleDGMu5PBOUflhkBjQamFTy5OiXa1hQdJC+o5j2b64sntVB7q+OLc1Flr5Z4T7B5H1O6fUkvPaWPqYWXRsaE4zq/MeCZp6rE/g3BC7+0S4Uk4eIci7vmsq6tDfIcrh7slsEUXwar/NQ9LxKMPwEPFEcoN5eZe+ZnFAx1gAEQ4ATogPrnhq3EO9zwusquuCrmYZcH1atyh3DlaHoHaetkzYTXMQI7ChYNmagHjEQKhUGtWREYIK82JDAUEtJYFzvV7WvZWIVFDQTTRHDRPsfwg1wfaIf5X9ow1ndpmHe1zdcxPgamY0BOfNlRhCC4lY/5v1mEqmzLSN35enUMCZ+AXEtBeEMUUaTnKp+0V1Yg6By6olj5ZYrzUlyRrpUPPYEuoheuhMkiDTBTFgqbd8yNEO54TGtJJveRFnRFYN7BFVwACyJDY+7YeNI8K8bBilPDraTZTQNjxvHk8o5QfIqybvzVnzPfk4pMgXnzhJL0IuwTyF848VUCMNzsPR9k1rArmsolz2v9kuimBiUcpekmId2sHu2mXO+SZYF8r4Ay1NvejcDgGuVm+wkCVAaHiIR4WvkvBKZEj5Iz08ULiFwWRrYV7bk5xStFZL1ssiKEwD4tEipX0H7jevVk6a0waM8aiDN7JwYORZVEa42Oqwaav87k5lWJcJGKLmzhHC+b4sJextMuH77ARVw2oCIzmUBJVpwieHW1VUJVt3GHJOxPJdqe/6yBdggNzzNFk9UFNX+zHYYXoJGTDoFty2YcynbZrrbspWzdGoO0wLlpG2npAcBb8k/jnF6RqO2RLnvwe4KloDdrEvzMqP6iikZ9pwfbU1G9ILMePJdo6moM7oNvr9NuiD1afx7vW/YNAErGEPu12+mv9m+COTQY7WKv6H5U6f/DJApMa3Du3mwJXlBBIHsmWgIc31gp6PwrLILJv99hZ+VHUgvdlcycwT062VqI6ktdRyRoe2f3kmIMzuguzGFVVU7ioA3HriyzXjd25l0q8puOJ0CpKPEqhwtZdUHaTvElShQVl9o+XUeGs6coOwS2C+ZRGhguS0HbkiBnP38FQMc0CtXEh3d/RBj+VeskWo22uObdnb8K0JghqvwJFv/wRG6ANtmiQj+d3eI0QPj+EdzXLfHG3HfrBaM4wvKb07HdoS0EOG4tok1E2vXJJBlvQsbYK7ZQQokbZIOi8TGQevUy6ncAO6XwMEIaHJ8epGwVkpIkQGPdm3XzShZ5uZj502KdPxECJHvCJ+BMo7mDrsbcM53tjIs2ldVWi34zqMmrZTjlBbpnacT5GuRfsItqWFiAzh0HQNyxCWXI26H0stUyxlPUp0OgI+8fWHUWcySnXlqsIZY1oy/55FkzHqFERcSer/m1ENmUUvMEBtl0ZtBpewMpyiHR7Nu6eRCQW8//TzWp0PyUshq8DmivbulQ2aptI4wUbUMXjfjCTCtSx5Dcb1pO/gbHMNTk3KqYCCNosn5LbOyuP3xYoIyO4MrosGBFLG2DGSjSBL57ExzFtlVVjDfgSSOi7qFse28zFeSkDwPPlDGJCiSYtwFAcKEB4VG5T0W8VPRe2ddOiuGGmBZH3TgT4yHFxQXK6R4KV08O2Vfl5T95AmbEY12QSEdRzokvnxlEaz2JqpknoKJeaIA+W9lhvJfvXIHS5xmjZr4iod6DPkiY+flhoP/P3O1i4Q9pBp3PJ68R19Z0MmmTSt61mTveXBw5nSRvqh2dTXdQ+uCdY4nuRgu5/PSKpmtwOMDW02yZiala/C/ydaIWTgCA5APbrO969XUviLiM5FQGQVjY9EzSGB32F73LLQDM4PcKalw+k5lUb6DG3OmCfneTASaffl2EYlII7+kInSLMFrgOFFFkDr5YcngmTr5Yr9gV5wvaBnTI2XzJn0lYl+RRoCxSBws4BJF+f7f5q2YWtfmQS4yQaZTzrYxKjMd3c7BoWieN47ceVSWp3YYokY7m3LaD+NIhhPy79NBqCfhUOeHJcDJ0OJSwEsqeW/q0psPWeZE+nKWPw+dTkpCpGvwecEpgrKGbh3aa0shfIHAByQ+vI8F2D8ibuY/+Vj0nijRlIuZDv0j1UbPl2GdnY3oX+JAjUmBfC5ipEjBEuhn5szt4tKTBf+tQHq82MvQueXw4zPBwLNvCuxDHIbU2czDoSEnG4w3fQVRAwaxpmZvCTCbQtDkBxyrHHzjq/8Nh1qlktpe+I4ABxGyq1Ta+oqZsrwmhO4t6frhB5uJOhq8AS2HNq0IM+L1b+ET1YZaVv3otziZF7/H80umwU2SeTNbRNUYtoK6T8AJh/yOvD+XkKlyCJXycYYqwYUbFVnCbh3101LfTmprspUMxu2Wu00NFY09HMzZEC1X/x61JcYnfQ3rgazWnOJOrJzqySSMVwpmp6q/SdeNYAGt1eFF8uDl1SSZSxQcHvnDSNJOBknRx/YinKG90gPDp581lQkPQMBUBFTsBDuGaumlqLDwOXaEQG/WLdRvFgDTWIpZZksLArDtvb2swcYhciA3d0/7Bftd138L/LBQWafamTvrWHN6n4onzo7IQyHjuzuzNhSm4se00H/lZajOOfODT/cX3zVCJ+rhxDV2K46iiKnmz5CGioEJ7psnSgPQyMCDEeoqPkDeTOUqCmYLbqDb1g/NLv1Fr0X65Kb/Z9Vl9FdYDS/N+4z96f+KwCX8MgrOnE9y2J5dQNgygg3qLEHKL1wnLxbcckQJbXHmq8aCiB5J4p3HkuLCiuHDEg5uDk7rCjlDn+qh/yQRKrkBjvLcwTRSAz8niXXfMyVdGDVrBNKd49tDi0S+t47XmruvNJQl1b4Q55RxgGYd+LWK7G0jxgqiOEDAolxvFeX9VIsqWfgMgQK+auDFKjsDHrw4CRN3vd2JZqdSW1PyfVLvYRuS8zBraH7bmGPckA29aKiz2rOw/nI/LBXCrLR4GfbnltoZSkndOOk9VBqMbOW/9osrtBeuHI651mFZw+b0hXwkc8e07K7roMq4Ua84KE5Pt8jczW9BufbhyxqOUZWkvD3/op9FCBd/5yfydsKn5DuOYu1bDoQM0r2hwKEWV87TUEFDX9XiQc95WvJdZ0nEmHmcM1/FVmv0ikVUe80ZH0/TeehhdQ4/j6qR4BBiBZ9vtSRKSGes1zHU5Y+Q9nyuhwyaOTWOXjysjF7QQ4tpTp846LAC7rQ0tCwFvrAF7vOWRh9pH0LpaeWkBnhBWFfVKoD0YtrcWSMgEkheQ59DV+KNtbpjpx/oDbipUMYtX01enBIv/CipwfuYlwDWJevuxxAoNvF56ujus4RL4PRRKKTfdc5O9iYrOJ3+QuyDYoFwIYHa8CJA8NAomGhciioZiARry5BOw0SSsdcA+4tmueaDH7kHrm1OdXKivSgORAlUp8dT7aEIgTbqk4vL8fij5le9OkiXZWXNPfLye83dzSLcZEzn0oOApO2typ9flcoofysizMqz4n1H00jA9NzNVkRWex5+dkjAibpn45D1GYcpjeWJif8L2KwHBpcE9SYS6NDnZMe0PWctgalpfw7J7bpHqA3PKRAFjtutDODGmZ8uT7mQHwLrFcYcYdH0G0w4yZPJx7rKc9HDdMAx9zJum7HiyNVDaerVVK+89aNl4VTfB5FNA2AvH/l8EYlHCUdy57oK24l3Nah1zXlFhvqPMEtERTcxPUUhkdVbm1+fSQ04SuvKQQpg5kpz52sYvxt+DHySUzf/DoXbvc/S0TTCXVangB8DOWx8GH/RjCV6dw3nTfd6Oem5nQf4hfTfq7jMAbceTk7EUtUaFpH8vef/yjM4QdEXPtrCdXD68P/jIhFda+GzZ1ZGhq/UYdZmFUmDXZVYRNI4OE9Dr37zJSLUawcuHBAR7aveELGzoObo6H4NvJqWCNykmrQQM68IvxPhTFo4gRMrSBWJJ8Hs0poHWSiQoIE8ndxGd9i4SfDI6s9K7CqgUpzWtkvq0KJ2j5dG4Rgn205YaLdbZiqipsg0LDDQkODxG4cEYseemlOrAcq/Q3h5jaw0fyaiOXKUnKNOgnzflrrb+qFVMm370mmoUUQ9C6Q07ryi/CmBrUzfrNZLERm4krrnZFUgyvm/6JyCYRs8pIUbQneYJlrfINvrFzpOBKfg2e1JDX52fl8TtjP8b3xO2BQk5zJzkJD75roa3BsWVekFNWVhxaxUQp2NGWO3Vniof+mnvm5tb/GqJR268iA2JxBUpiJZ8BMVFeCRav2fI0xwJgJpx5M+rXkhoqXV5auo1S7z6JXm0VtOt+wE91HN4a/B/uOH/TpZ1twL4L2Xj7TqsySBpmzkoVJyAkNnbdFeXf839OM5H0xACgcrp+2a2/2q5DLmR870dnkU5J/fFJ3Q2eSTVXEIT42CznWHj0C+lw+RP4Wd94IMJYLGePBKrR1h/gQtjLZrirRgV3GcOHGc/cEtD0+JJbHDPBDqq6DZZZh44NwY/HJxsAAVNQ+Prp2IUXrHruRQVOvzNeZAYJkWjkvKHoQgFtTBeEr7cadcJ+nldm8qHPkoZ4kMHIEqc08RUknIWP9yTodSZ2iECG2M4z64Qefn/J0frDijPRMilXrz3k38e3Zrln17hPCCDRI+AzOpcJ2berhSsdqmWf9xSerP3yyxAnfTkFZdcceZ7A2Y36/lHcPT3gjNNpwdvidC+abQLYn4TxtgUUKL8+l0p0ZImH+YwtHETHZAThoTWbvf/Ha7UkzWLAcvLGsL7GrP7MKDCUtqjic2gdRUDZt+erMz/cis95FuMcTSuHf5RC93fSe5A43MH2VrDnkSLU6S0x9CG94zC5xRgzW+FhoYKlGL1fPMEBxRrBsrf6Bd+ZG/wWs9i7NrnjP55YcBos9MC0AsMOPivNGDIskkCJfKxnytC2w1XzfWb+qP7Z36Z5ouMKz/uCK8s/mqb2QWC2uMYK3TnfJpN4Pw1KQ5KMMxGros0Gi+UtFGKsvSuiIO0YaF7ZJUdQrQFYosNYku1sP8ANP1mJqT99ITlIircnHOdwuaSCebIu8VLWT106F5ati4hTnLqwllObN7rGy77elToAgeJ+7AQvU0CKldYtl7v9NkpJizvVVgJ3rCeyXmaJmgc8AOnI8yRUnX64PNRUhIIjE8Fc2taBXZBvmTAKfcBaFI3QLbkU35A27BwgqOIn+IyjYMZem4G8/LG7p+62rJQwdwrFh50f6zttg8n1qXOYUh6esDbSYH1qAp7Jaj4biiFZxiFVVv/D26aeudRDxjZ9y2jH3I+Ghd0CadcUtV9CVElVsJAFht9o6Z0GcV47Zlq2NFdMMjQgmNqAX3UPL5KhteYNH3fRQIMcWy6CS9Vd0LBFwBgINf9eXwqd8m/JNHOvmpmoZB+4ZTjhRoHo9aNk13U8Arv/ut8143eCbCF2eNVZ21n76lVpwnK/oCiN4b3ciDc+r58tjPz4ndq2PPNzyuB+rWbuPo7EHHelSXHh+TAzVuOwF8wg6/HItPQhTKW3MQUpcXgL97u72PV91Y6ZOu10tZ9JbZCjSuLyIumu2ARJ7CEeQMd2laj16OZmtV1amKG7MBIdLZhV0gt0inrPn2/r7O74wA99cxWrP3gpNeiJURVGimXsyhZNC0ga+O477xxPWbznyvJmfJL+UD585bF9nRngdvrTH2Z1GZKd7DXGx60x3XsckmV/Csp67jM2Tr53b2YmATNDBPvMuk4cjCEC988/aDUwA3fRxEfPM5mnMH7X+Ep1k3rRjUEkZH3xRs5S4S//Ivo4Rpc7cB2KXjTc6AHtKvQyD/cd77KCldcVyI+6DGABU2i+DhhKVRIMKRJBeBy1I9WnGmLUFWPR5uI/PUt+5ug5QIcK0LMRltxLVhWIk06dLJYzSADt1NZDBOJBSb/jyqpTSKw24XZbsKRO9Non/irDkRZurlQRll2LSkJIbHeRArLVPEwjNN3Ya6F6KAe+QNbsDTyBjC9zW3YG2ezQ0TUpYbIerChGOJrSRw1uOR5ZkBM1FP1eLEq5BTJWSuOAdQzvw4Hxxt/x56jTi9aQXUEjcml9dThfoSpahb9l5PqQFfxceEUg2ZCbpf3nmR//q/PC8ofRnc9yvMtdnNydd66JyzUdeyv/I2nj2DOR5fZlxiYgnZNg+jtW2r5tQdFmfDnbLf439OBJJmPzMWGOudVJoW636HkcJN1FrJ9GVw7BaNVjO50Kcz3ceYmylAZzr4fcqU5qwz5w5apfvr0icbCLGZFhITnyAREG0K0PpX9BRy2SZjgDOWy7/qkGzJamlhZELlbYFU7Q/h3IoxgjzYT+EiEzyK4R2dR4BGyNBTs5aeXnc9BO/J97HL/fG23Acop2VEE5/O/DHT4Mkx2GBP7CxqNPiQxTKuWCFb9qLVQyLY9KzysL9LAkdyQb+mdGYoYWOx3KRAJt1bVsr6orPjDWrteZ+qonxzm4B4hh+0Y3jh//7bmj3GPjga91rYSt6CAzRMT8gau+nuAlzpq/OqsoGpKQBaqAbTER8vWT9tlq8bseeYmsiraf3cFvP8Oq4jnULorJXn6ttWDwamCqWOgw0s3chNIiZRxAkR9QeBQQOE/xU2m9hLDGvCs+pVVfOyLjkTVRYSPqNh3rWTFcQlhKv1falkLPm4S7w5H81qfhZ/PDwwuRWkJvsrliNRxuKjpDpt8XfqSh76glDY99WYnahyDPSAEfhJqgM+c23Y0cesXFil3jI09Sx2/w2FSPLfgzTwMecBBDUYJKx4iqb1TYNoDAVLLnz4TuA2hCGGvBF72lpRxamm751uBoYhVZS2vaoLYizs6VVmc9+3NXj1SkZl2JujksBeNp4s3YwQ/L76prc2BrMA6huH1w6sn53iPwgShF6wx8xwBOy7FnutHVh4QAB9fYaFfBgN+UmQsIJ8UBsqp76ceuLNWZDAqE3wG2mjvXyufVA+3AKi1qUnVCtwySticaYXcSvR43k51yfzddhgXDB+47tZIQbg0yn+U458CjvnRKD1drwTzUwJVegbf0gyBUriqZ4FPw2Cuh98+QODRq/jaqj8ZRtsZgWAdKZeOCWtZjht6V0WBk3DqtRU8QZbBuDMDjRKGskaI87FcuU2Aor5dWTEF6XD+AO8EXsO+v2ef3AIC5Se/iWW+89scM/m3hklECjPu/5xUzYD6hdUPx8ZtLMh/fYprJdSiKOqakrQiltXzxiH0aNrCBnSN8XLRXsTaKrCYOG6dA0Vv+QQQ6QE/Jntn35jplJqqfBGJSKkV4SN4XdsBnRsjVv0w1q/xZDLXTBFseSBm/D4DZ7NColHKs2USVu17ttpgtBklzsYkSljjaz/y03AQZ5zJTf2jicc+Qqwp0WkQ0ODk/SHC4LJi6ov8z1TA4ptROMcL72J6CBFH8mD4UnHmzfMPQ7WstbGz4yQdJqop4Y4YWYx5JrlX4fw0wwWRJ0lYNUdDPPXvqX0kGiY5KO0S8EPMV4bRrdx+JFqLwCBeP1ZJ9Lwp1FOW+xHOVi0rTBwUIfcHiQa7OzXW6b6JUL16cvCcTaYWQF7L688MMVSecHFii0kWP/eILIwdTdf+CkEwKeihspNpL/cHLvzX+9hNyIRCSPog3gwiUlQAUj1XYGPs+YRGT5EU5sHbELA4g5pH8BTA5xyBiKtv+mz3P3kU6IIuLLApeyQSlt7lMTR9v/008kG9uQ04OwhdQQxZokdpdVSt6j4ju6BipysripJMIDsZYWZ6ZvM3yHYPeOMahNK4un5egBqaJr/QI7K8/WzBKsAb+3JhNzWDjnKkI1lnkAB2h135N6eQY4opYe+140zwA5OJk8euuxLkVo+63az40MTN8gAw9zubRSZyhWVWF0aDjOZp50jhlXEUQCLssRHI9yMxEpGvxh/n6IAbbynqod3Nq7CfkM3yNdrF3Sy9Q/u3ZC0mD2KCpOnh7JmU/cM125OSZ2zokxkh2O5+caSbhNNxo8I+Axsr3oTH5SLTJxQZKnRHSMfVTJIFDzo7VhIodLNbjYOV/CSqi+0Kbm8tlHAA0iEYoTAPLCDswqIuOKvejOOP5tCSmEFxeu++FfayBH5kCUCDAvLQY10bgRPUnwMHSwVwOKbB8CIsUeTbizsuM2N9n4FGhBWYMpW9J+xx+8IRLg62XYq5JtZUYq3M2fey9Lo+mIY1FwDcVGFDO9oxIDPtV3Pg/7BGAqWJX39XHbVoyMjWEB22hN5F6MEaKc+D9o0okDA9m+qdrc+J2cJbv4J06fQmLtwBUIsoWQ6xJtX++MNxS7SWdUCwpJnjcPTms9rCsODiRrGH4bebtjgXAUQ8n2MKDRtl37fJiK5n4QyvPtq/3GEOl4yhBwqTI3EV+FQp1XQ14G/hTRN9N1vKpXfMdSFjLN+ri0/CwAxM5qHL/5K1ywYiAaIHNLdiLYBZSNDmmD6L3wEM2Q3KakxMdzvzQcG0Rg+8olnEu6t5PjcPgdQWZD+05QtSHaE0EIN6sAD+Q+j6W1T4b13ghUAk5MZIusz1GR9DVaEzx49hp+BXU4Em4fJBPDSRaMD+xGDNm4RsK2eeWJiyB5pyRO3l1uZml/zsUV0Gna68vdpBAbqklUc3uFd8+mNg0+F1myRuvYngdIBKu3Y60RZqhXpoOTdwUKhgQehOpnZMENZbkg9OzXD8gB/wKDYVR5oK6kNZMkxG8rXq3dowBveNLhKNCFvmHRv5GlBHi9TjChLcg4dms5jcr+7dVDBGiD5wQ2eOtwhl04EDOThp5jxpPp6bxs5XLPbDPRo2QUCzLwvuqufwq0mHwwCYRzOf9NALoYTyjp7cDpKWkssYnZyUgbYtZBjldu/pAi6VjOi5BFoI6KIqVW+mVqWhO4KKwdxDpgyoeJLiSWpWZ27eKLjQDknCToGlJPnSJ2pi3fgBwIv/3S8ZVubz8x+trg9Bh2BbnrXKKbMnYSaP8ZKJ7+W5K9/Rd85/k9fXinVqh3g1ruvBSLeOWVth1l3XmmI8kmddIbLf91yKRwZPd/aClOJfCQE/UGtEMnpLmqjLKv++oYR3/NZ/AGF+mVOhe3G/iXlqZ5dcsM14+yeAUTJAa9wMMq/zesIyYN1u+zGw/J91kITcETNvYHsUz5O5qb+plBE1ypA0X7UYA60k9uuEl+vSuvNbEneRCUZcN5mmm5ckS9orRDOAead3/jJmMMBMGykHyTqnj+WHSnWDH+LwWB82Llakjm4prGY8CmT0dIOjy9q/6hgA1Pf0ylZqddHshVroSLL3jXpTnH8Q+XVoi8P2OZCK+QTAt+QM7IrDilcAyxYq5eN7QSLxoqNrQjaxgCwNZexi9IWYWpBieuL+sTzX6NJgsN8xF1evlfOYF9vuryK2rXzqUQndcBibkHpaulvx55CzW6Wi0/dM4CWupliu3yZFQLBUArGK4Ufb/+b2gcDpPzWFUORgn8oxRwkEU80pee7S4mVSazmpl/ykJzUJaB3cIG6a3Qti8nKgnTAMwUy8Z/rB+Kf6OAEvn//7DzZY1Ug5v98knE1XOtcTEZYzObCNaDS9FbpLuIAl+U1GNfg5GaDHUJqLDhlsMm87AI2LH3T0PGFYwkhynExQ06U1PtuWDKs15TpQSzDcv6DcSfRbecZFTQTDPLgfwfAWfAtBNZhxST99XUqKqPj35r5CjHgABEjWhbWZHwgtjZyz3Rim2vY8D9luh/dqyRwek+X4pWrL3FZ6iOyIRzhDanBoULThxyITG2XmMKjm5TYVC0cOS7500sNPuH5cFhO4PNYsMKhsskXuMEDQdjDfi+g9R4+wRfsXKtfYQD8uFEIocg3Jng2RftZjNFcmETM+w4HBWHpj+05WuCfbub7xusNkwvpydGV4NXL7VRJv5PAYAFn/0kYpKy5u6XziL1nNcFNCGWjOMpm0W2J2V0NdZ0k24JEpPuQY4NxAbWJpjJhqE6cIvQQ0CthEpKDYJVtDk5DTiaMtZV7ZTPvllDjxzqN5w3GtTGHlsJQYaVTwcJ/Z0moE7o87QUHF7FVl5HURuUA7k6VcMAL11Y2H19qJuFw8spvzeHiYlYt0tnEPr1bBji5SweE0N28gSgVraNTx5PE0EDrYeMaPtFXlziV6sJYEA9aScfMuHx3GNruAU3LbN9OVQnjFECHjqdiWTt7qEHEPHwurEEGtvhw9SuP/RMJvFPXbhocsFAfwULWl+2pPlURYAxOjIh07dEOx5yNLD2AUVHD+B89cI0uWkz7F1wnsc8RfTjFVxp8Ai1E6tjTjNBFdNXpSqShsw5MjDQNK/A96z9WdIvdVgWVCC5YXeJ5RJlFvXUrxVZjE4hA2HyudLPsqXnUbHwKIX53CHSv+6l/1QdbvUe3LdD7MlmIEVU9HMA8N5Px0IVVzkcApVHPpSbdW+qzBSs3W02OsrNWBfzKsWjqeesAJbNulRttQ/vgTZ27WQWeBMBXx2mMFROyC40mlZ0hQ1wdHMSNIb6b1f9m75LvROpnE95Fp5m2ij86QwNhkqDDLLmjL5CTQ7pDDQNC9QCDTqbf/JieA9e60npMQPM8WSUxkwu2HyFc/9GrqWTywvqWtXfpseHdg0yRiF/v5FoH8DbfGt3LfUJw2skw3Bv8mEdxe2W+np9Hn+HZNccDRvewGnotrZknkMQ/Hg/ZkYivNLK9Ga/HdPts2aWKHjTlTyJ/zmg5mREil0+nqwF5BvZdaz6tLg9UB8EXdfHlKs6mNRvlOysMIsqpDZaxysnzL24eMVB7Cv3W8ZifzBd5MVkVxhuWTP8K4ZpCW2BQwxD0/ZRlhe9HMl4RLGtsDquVGbnnyOL1Ghho5i6nT11F29lvJmcMnoKGQVnK3LON2mpG2SL8M+qkLYuA8eHkNABgGkKKWWX+8XUdjzf6ZoQGUNjszFMYQrbsxoqoOeohA73CfbA7h6TIP+Xar0mfiTfm8+HE2ycLRQX1wPwAnDTKlpAguzKpH+cv6+4vsbqq9Uh5KwSsXCN3INeTpFTmn1LjuIbZkYNzizP96umdEirJDZpBUf/bnFtMXyPpUXazG43/EWoKlFvARne9rcExpsWHtMYUFK5ew+bi2Z4dE5jAcDflzzDw7zEQC3E6mGedSkbsWT2bjDWfmhmmdBY/6B3wj94kagHPg1GJzVxQEqfBQFQIfqCsbXh4EvhsbT46ku15h3udvNFVQat9H+VrPx6cmQ1XEnX30bpSLWZFX5EKg4+iwwgGjZ6buggU/F3AcX4MSujse4so4DP6FinIgS8F4sGjdJT71sJ/7bd075kWxATJ6c/tX1UsUmEeIoTa0K5vYR8rNUlKkACxp7BQRkz3fYGryv98T9wEEXT5pqFI65aRPHRejbRsY5bcms56cPXl0uPmTlTdR9AwCe9zCk08iE3XOC2rxWi9QeEXmGREYOl1RXpQd8Vq8ctWrKqgMjX73g8wEZEWFigbGNRoYTv2oPjxfQ3jM+nOz+/ZN3FE6ELoDe0rM/chHYhy31Ws489uYcC8A7BDDEtQEN0kl1PV1Sn2v5CJAukw9cgtwur14Z5EwKxbqobTMOMNKPggadMLzSSBJsJp1WlD/eVxeMDPHpVzJc7Mxec7acIS87bpZgnyCP1bDBBUDJF4e1Q9c5vQzVOKV6yjk/iHcP4RjjLYT21lbQqIZIQTHe2dCUZnncu5PSZIk0kRDGWxuclnOlXuux2lI87sNjSpvWJoWNDVfkUrC0KXSqIslNmuOtHI2eAHp7+SVZq43wDdapsX26L1qTB7S+B6ytco1PItZ4RvJm9u4df3a5v6NVg/g6mhq4C5fM513Rf2o4Vt8VvEtAmpteZG2S+1vJlkCBbst5oxUhKV/RG4HpTbVsMiXIetuD0aGZNaZAWfokEETQhDtn8pBDUtCDOVaLM1v2RH6PmP4MQtpDZ25oiQhyjcFrpHMWTw2WVGYX4F6Ko336JsCrzIhQUm2lk+wT2agrdExHS5q6TLzZR5va2CJcuNR0ePhw1nGPkp8/kHUV4QOG/W4a3o91SYFzEDW8+C3iU0AGkqqDK+SikWutvBzXcaPlCWYT3zfVp13RtjKBitbapumGHRfFwalsOiG+7qzpASBjb+1vjKBKttROh1gJcgiWwJ9yBjKjsTevIOk/mc0LD7WwICnJby2yKjaVpr4IWEr8f7lxtUxraeP4U3cSI6tIp+jX9DOu2Tr61UW4hhsKwpCjbU6+Hg3q3JUq9WVCWrl+EqwX+YaNV6pEx6tqanVqFiGn2k+V+Ys5Y5JjrNOxF4TFf9vjGQcC5FSqdM2qsiHymoXexzBFmSk9dyEghAsEX/4Zg8MK+zyqeuRF6zB3RS49C8aK3aqEkjGp6jeQjimidO7JagXVihQEtGXycAjwbBP8eq2E/2FY6f4lpQbhjQFUXd4q6dqy66pW+gsF04qIKHugvla/5782Jl7TZT09NFeQG3nbiSF8oar3UaPqcFae0kO6OVagBjN4TlECwIZ1hS5nDHlLF3LbBP4REHaGFSb6qXrTjvAJkuAanjhVzIfzJlx67VYCJjXCX6BYiy7fTZhGm4Ho1xMf2B3lSh4PBtpH+PXxSbZcZeMLLvReLYXE7YpS0hV94DxOD8wg1KXsODCp82HaSNp92v1xhE4X9xRDRXYuiSp/rEXHmFB5FxncvNdNSGorRucxDG3jHA5AYlWx7DL7Z0y0vmkO+iEFJZMKQCA9p13nEdNy95PJBug4w/Vt5EIBJsT35rPa6dP9KJFS9/0n10ydr0O+pMm0bdmSqFJrBWZjALoLUDPklicswI2bVszPjxH9ZGkJFcWPUjQQRBwabMDHNJTchX+2DSYhlhyD+a8/k+l7C4t2kYTzOhNANdR+d9gPjy1jPYcjfizPtwGAYDoZ6m0k7HQM1ucaY1THco6E0IRFtQ/DUy3tRXB2j3ldHzGuP1eKSt/E+eBETPGEQyIGhWcLLyLu+rO8GbWZhKyPMYfz+CSMK3vlMPp1nKq+yzBiwG2PDguLbBCgrmjUFJ6y29iF45iRpVctqnBQQucJfld58mcP6C8SV3uMlhRe8VUwuMi8dmj+THgjxilakpzLV0n4Fpo4MViPUs15d8WoFV9n5NfxxA2RrtD7+F67KUuti4jHx7LNxjQpRuGUZ21LUXXN7HiAUT4NWcZQqGGa/b8TAe5w0g/onQL+HCm+16EBoTH91R2TVqsVc9nvzuVRjEPTxi4klmDHbwVLTbrjZ832CLZieTtkvYsRusDz6Yc6brR2PSn/QeEC3J8vO1U6TgJGIfzl8RKqcRq0YIGkg13vKB7glq36wGckGcRsSYz6OsIHjr6ymiFrXrDGzAv3SBjHPE4jDP0Kt1p9KcesLTAho0iuDzq5MqrRbWvuW/SrpWQ73a7rqaI/ySnKHjNCSn4jnEraLy2IioYVS7Z4nifionEFe2UeKhXXxsz5WgcI3oCFEuO3xfb+s/aNeWI0S8DFBHJKe/YnljYZUvGtjCQHzB04UmEuLDyG+At5iYTNrfuY31rkSjwwZ0+8hFN4KLp2welWIJEm+3/pl/rhHROPg388HOvC59eNV8fB8aFV4zeTyBhiXrjoOGVXwsJDC4DPDlgPn+o3tg4nVCYdB3IvucwyhIHmyXJ4fTHOwJRhbAFdx5DHB3nIkLg2ZpTN59mPFr5bNpJj1nLWhIpB80RHklIakiPexeJD95x4OiW/Z1zQ1yMdVWKh39/GXtUc7mEWYKE+elCrYU0DSTMQL6JPgqI8fuPY/n5T+/VsLpKfCZ8yR1K1V5ZfXRrp4xJcFzPMrRnjMJ8eHvFdM+IBwLP4hPMxThDSB7WLwEg79494kROkTN/0evJFcgjw4o9t9dt/L1hbOo6QlD2+njWn09/h24KA2Vn9u58LsVxpUir5pGeJpCgXJVweDRSb4K8PFeg754zLQaBKGbq9l9sKtgCR4a93VbFFD9RMOPDLS/jGJDm/by7pRrWNeIoLB/gSaUy0x/n0ILms6eLyPwShxQwJowe1u7FXGs6puIJJukfLJYUggvw7FZdl1+Dm8sK1ElXuoD3s/gypSkAUdD9Z4/BEIExhlzp46q+L0GnZhJgzak5kTeuUl8sLZ5u1uLGKD0kgej3GYwo96+7f/E9+V70duTt0adxeA1hB5/dHZ9fqTZgoeQmgJQol44jjJOAT6SGXKpnfRYnFwdxq+kox7GWqA5l/9jsDcw7yTquHoamhmwXTIfV5bo+5QohRc6ZqSq0SxZDUYpLPYgbd56JiT3ysoxIB5cFOuV/VQpCQQ0Nhs2ECbyCsw2WJCTl6/I/wggqdKjeij7VisGSwvazUfeasbHLCH+N8J96Nk5RSNkK8RIGibcEAkCIDSGFF742m0fomfo5FUY9drzbop8F4FnZrzqp66RU5hjdShEE5pVoGWpfxVcXjcJRRvNCfN0QTjSePKGzRPdC8EJl8DQ4IlaOyLFfru9RB1lNFPmklweBowliply2QrzG0nU7afF4hMdbs13S325n6IFhHU4tuaxgIAkgmASLAww90MH9tQTU3g70MUBn465CRXgpj4i+NOY+pLezOoX3Jkc6hSOMN/JE8aMBg+GrAlBgtlcIhEuZ3AI7ldauaQ9iTliQkbNeOcESD3YLnZQnTfiXWKE10bGPB+hHQvnihAAbv5LshWHtc8cvFeFxYgmym6IJut84eF2EIrmT1crDoLTsQbQOPx0P+G3E8AMyN864Oss3t95P7g6Ej7i4R0fMKZG+0m5Kc3GJLd5wKIAR7m/jl4+Ym9l+E1c2d3E5x0bOmu1Bg0SyoophpT3gAxqadHGH44Oh3YgQ9cXDijH4Jwk4fjCMg54GYZg9m9eyvS3xNrHlhY643m6L9PVow1B+x/A3M65ZYl+LbNtK4j5AIXgzUmGI1/GQZgf83vIcExmE8UrjmzXgdWWxWeC22hgIVFepVy8ukbv1GN8evHo6IwbVcSo6pJbpxLFjuA29V+Qe4A81PFNY9c9ZEIGMSS24nePtRpV4x23VAb7Me9MTT/kL2cJeZDhmFP5UC5835zHTqaQ5tzwhPSp6QNBcPZzKZXqYPZCqN9gpWiGQR1P1vwLeSF/xmSw4uhqMb2TNax80uczMLNODPnR33NoUlpCtxCmDDPLl8DlmZMTtJMVMy0Z7kJbXT3qizA2fKNuydB0pb7GMKiJ+F4rPfhm2dr376aKB15fvzcjG4Ao1f3a4Hf3W8D6zaZ3ef/LyfUhIyXSJEX+drmKSfp+RD1KvQbJNjHQhK6EclC+DT09krGViSzJYUfAlOp7QvB8kH5kKVV5p5/k9DnmtVNKRaP8gr/LqSvRs79ebBbxZVdNXRGquTfVvJtlDeAUpZOdCWdpsEHCvSou3vchUWpin8oTNLHP2s+xdg0dmFGLAQqBQxtKXD+xbjW+kOBwaaKt2cQ/fqKXFpntEotjbiJQ6cdvowJqXKP28U6WDO3UEeWdwRFd2WJCA2fXMw1V0LM8idfZlnSN0PurGuocEDOqst4Pl8+nujs/gzIzqGG/B3dmoJaxaEVfmj3ZuS48duDolTvNBI5FGDOWNs55xTj5PqbSKcpd3GEl2wNefH/DdsNHDwT7XvOkcuZR9Sa8Gs1Q3jWQO/HDscbKg8y7aXnDt7C8kunWvo3MwzW1+VxboVgrfFFG2e653GVInJ/7sG/6fS2SG+AeYmBESMaTtiinKQf7q3JBkaSY0wRBSoiGO3Huiu16VioqpdRtLVvS0dVfcgqTRjcnH6PiDWR2mINZOVzw1TRX+FEhxUb/RuZyKuwltZu4hhat50Q5z8mnOmbd5wnXLCsq2B9pdZ/qFeL4ePPKsQl3b8emMU2ZLK+/b8fCmT2NxexWjY8lWhDAHAAfB2tULsMjxXc4nB//xnWPCCGOpkNcGU8u7nUgC40tfvHloDChlzDxnq8XV+gPn9J6Jz7+e/Q3bXr6fLxZlk1UEFBibrFhRFELy0E6ap5XmQ7RNuF8CnI4qI2DzWisVjciMI+T/bguRpVlPfuGS9rSGjMu4ThlwCZgP7NUazOrlLG7lSUDllioEkTLQlm/61vSt56WT5ZJap58srrD+Q9tGTduPtWzUQ1pU+gY+16Na+6UasMCnsB6vobtK2i0RYwLLCwRR78Npm1vrTHyK3/EzeIAsPVkCoBJ85MXNDyW9dw5dILPqhVeBMN5m7+jRoXHS6XDAf2JnWXfm0ZwpBtTJORiEeDVLni1gp6vqisRSJ85iCUUkAx2e20NtOKnAs3Ep94CpBf8Dz9JkNYdn/uDhfIpXCXHPmteezcxcDDrvbD+RRx6EKyXqflIsmJojwv3wWuFyfhyVCl9EWNhSizJ7vAe8oozQ/BiBOKWy1yLs+5Hbr8TzfuZ9IbVts2nsSInXyr6d6+G/JABNaOqOU92vrHfUdfE5Rb8zZzL5BvxELFOogwc00ci/NVKu39KWES1CXeWYumOunHps7v8Flmntm/EYgox6Lcz77367Pdhw0MJrb1P/8HLkd21yrmoTxKFgeYUi8ODYMFvh/XuGaBOygs01Pm+V5jbu69uAvzcbx2/box1SiafzLax6UmhlFTFiD0DZEMtuJVRA9YvFKU7xcwHmoUpM4BqBihUX8wAG9k3TqbjkaAMcr/hO2n151SlZ51N5bEj/6i9KhBMMkwBAbuI+JLMMvjs38Ly7ugCkJEZauo/uNuscigRrfCFW84ucC01Fh6uHkeUYQ9OAPDVvAJNmw72UgWKUE/HefWk6P1Fklno8qrKp7CAnHKPcnwg2OVm/2uJVhPxJSpCslCyp9mSpDkXaMyKRrWSgb3BP84dx5Vi9FLFAjggsBnVurXalUNLOFQGHsV8pId0Y7gaj7NWPeh5QTZgYt3qj50ax9q1MICZyxZNRYHj6D6KW7WpXFYdH8hXUUYohTGrzlCj+6IZB7ou8SgqIxw8VMqMwhWgu8lwoPIXDSZGUIQJrRJ6a3wBlXkPSdGlYubcZFhh8NmW1XH3OGSCSvS0uQIO9/GHXwveYloe8RGpkxQK1DWI2hlspkVKJDV/f23kEql25oXhdvlqJ41wovstHmI3ZaDu6VBlgsKCKrT8tWvS6P0sERfOQN9G2sSOLZYK02zQ/iUEiwRxt0ES5kWH4e4RaSyO83IPLKmddhUfQEdhw0MiOgulTpEhEuLMqY/1ie/dVlwusKHHAETVILl9qS5SddFHqv+v9lk1sC1HvA7wRh0/AcQ8e+hcpmeVNkrUJjO1yGIoK6qqsHthcbuk3NKWdZa6XPkkT6W4/kwo1HeiGHEVL+ZmQBtuRgp9ALfbISq9Pbo8E+xqqz5BXG57YbNEN8MGh3xVQ83lfxxkNEzZ6gvC19qYbPoOHxCmJj0BkcALU0aZJHX2uJhhaJuY9HQZ4TcEUUUrN0C8UYnTVHsZGw9tfbzd451kG6tgOnD4t4kYHab3X0s/NtMK2KMWxW/K6tk2sS42Q4vFgCLiSgZwyTCAhH6INUIH4n0SxD+X8d4c6Zbmj34VGLpRSdQlK3cA2Rci2UcEcYEYVpX+eTADMBTMhyaF6JI1qd+dSgO2/Jdkxbij/BqxxItU0CG4EmIB7+UVcxKAM75MQOthkvTBpBHAP+5MtWqmbaUh5QWsVUgTC39Q1B/iHvINQhwsyw0hMHU0JNPylK4PuqqgE7qphvnIuBw6RmCEJNlRCmAyK9bs+WJj56+KFu4q2g/9EmB/fk/GrJc0qye1eKVcSpPjSDLuUQVtIdjvIErO6iJhmX3d7rFmIfg9Ys3k8iIt3qfUtpa0hJAMBlK+iQ38yyZr+loFU6Rn+DYtdcuxPFmXwId0rfJkw9hUc9xu4xaLcSijpoyvixeHYhvYgjjIXAn0HnHD8jz28nuq9IHR7UBtYiVSu8WIpiVEk5VEugqVoZLUuAHSumj1yMJ0XhalWsUwWzKqpSUruarx08+BPEFncYxOHQ665a0cZmpP7HqoLwSzxXRwjeHWv+yfb948YIaoA+94rwyaFsZxqaiIZ++eICXbOcBk1L5/I5m7K9ix3uL6Zt15ldRDZbq4Wqv+YbCRFx0NxsUSDn/7xuzlrbu8xqfUEWjDoecB1hJ815BBpn2GesM3HdvD7aJQxKf0u4fQgv0VGdN5XSQ8yymMRDqJ1tz8Mfld+eKrKXBFdSSG3nCUSlYs0j+WLwwXjO66JRMhuejZGuaYWchcI8wVmdolWP7eq0ArvRXduLy6iXwdheZcIwytlfo6moqOPrW+CeEDixfRs6TfHYMXxjMGimS1lcw0xF0gA48OkoiULYnHj7gl7D9QNaUL1E6sVOWoLI67smZHLJwcVX32FpPQY25yp4/lIImU1yqur825suQj3262Jj047Y+Uwj/AYFRpz4mqbiOgeOtjg4sPRiwO/rAvftVOKiSpMAhwcA+9Dic0GGsBYQ2+KTSzrc+dqT2XvM1TnSP4uZ/WDk4+F62fJsv5YWoV1n2PkDhWWbXUW806sgJDsL9ITjn5eL/+NVP5k7nlCOXPJ7oLhhMb7RDW7wcUpKQCwJ5CLhAQ6bK+HeORdm8BhM+O3Quvd2CaOkEGTTVVe+jnLUQHtAS+Mx3CGWtWTZ8H9c6SZkwwVzT6F9W2Ue5LEsVZJeaKeYGpx7umqyBjxYmADdeaxfqs6GUX/jcDBZ3f6FxqtY3/hBct4Ejw0xz3DzZHuFwMiYRwZeFYGtIaM1DEEo1rsRMYPTlbZTGk5ni6aonASDy4xMpe7mhvXnNC3gmjdf624CmbT5CeZtLibEg8/9u5Q3mAxu8QWumfMB8sgxvI1qOY8xOr9+1nUJXhXABTZxht5V7ltr1WKGBABD2+gQDv+fBdAPPdmXgwyU9NX6Wbs4Av68uZSRZ2TVHLWSVdlor0TeGF7CHMnigjKHUHwWMEbXZeXvtxScv07IErRZawx1McsMNx9pwAHBLDsANHRUHWR9VoL1GXgQhEzP/slhk1et7E0bI5Q2hlF/LEGwYQWUiwmocmdNI5xOSpsDDvEdrQAriSdQMixFzh/ofr4s0YSbP2XP1tVt8aRXfHXlW4yhHewXZLM4RmkaaE5m7xfrVLmUDq9i59gQwCws2YMxIlCWqd54AyzTaYqYfQrddnNZfhuAS1Sz1VbxDLj1XgCuNVEl6yV9VrteC7HlpwzHpygSOcVGfeSXCFnWcQDpC1voqjRIuC+WJrqhaFZDS08e8DTKowICSenWT0GV2kaKgGkLdKgvUsMOjLVGPAUKd+/0Z7Ze5odcV+9C4a3KWHe79NZOjyuvQegsFEhUj5RPegYJMSc36hSYaSS/b4sRR3tlo/M9+4Q/iNMTD6vGqOgYIytci2wn/W7zF8RjvVpffwsUrht5lX/9dx+N2USKOipuz96OUrBzjn4rxCOfJifKfp++7BYBkSlh25voOBZwIQqdqxuLVht762Hcor192mI0EiiPzY1O1ku7bC/trIh7P5G3yTbhVQ8eiZ02Mhqjtcrwrk2zdLTOHcQed50r5hpdZeKTlFpxkBtALgpuABidxV/j9A5MyNZ9GYJ2CI5N4dAs4Gc0wt735ljW+sc1Qu02J++mdhfNwbIDp4k/hYGL2a1b1+RWdbReeVRslQSlbeqyTatN/h+OEBH0dU9LPUWIgnXS0rI9NGua8P4/qgBycUSStd6lIYwHCKrCMHMY0gyPNEJLSlMoHCO+iZ3HKuDzOYNgfiDgqj6t2kDj1ubXX12tCarvo4TYiwtmWHYkyAsP37/6P//KA581tHrUlvkIEMfPQZ/D/RoNEuBwfefAEol+H46LRI9QjFYJiKMBJsWX5hFI4I1i4TzbyINvPnUUG9zeHVcHnVuLJ6t5wgwGVqApRjyWspV76xyq+KFBiMkLtczCoSBnMfu1nFf66pNum6fwzrTXVHrw++WOfFtn5x3iKYB2TRwMJnS6rQq8MHAFRvevnEBhPZD8kYt6AJjP67jHHkZ1g5Z29mUs8X2NXIeL7KQTjMzcF07+fIFuIN2mpiC0H6kIQSuxbUjndCCKSOeFPsFJ8RVNRrAbaGSscaj9ONqSC3OLbmt5/BTZCgdbWutWmDLc9f7fwBkw9tj1IBTN65RXEMw4q2QhhuVHrNKGDaU+nIc1q5xjuJu0IHmbjEI70AQLeLrZzs6QninhQvVq+vVUC3KvZm5a5JAr0KqNxC3nrTe7vEi3/cA0SOUprXEJKHZsHu2VCdBLPpIXCCgCHZafHWDLVR8lJCp4cpcwDcO+ZUCVBYee8PRlNBcK/je6Wh6Z+0ywwVucVD+TzWi7Gd9dBUp5eYq9jViqNqPz4YaQETgC2CXdGsCQgE2cYhd0T9KiqU4ayvYtfBQmLJFCwsNrge9aiASRFT+f9WYLeHJb4gS78YH/MGD47KBO4Xdf0DGkQyxBqYX+lBCV6mzbgnjO7NnrYJHJyvkFzcRdsVlb9UVQ7nMU/5KmutDOISrcxA29hDAO8H2/hY3Xn2HH/IwueQ8eZSr4QOaG9qCfJUDRLujRkcqR6iNI9pKNIM2l8Ht1uWKc4pUYURoLfd5nYi95hPdne0MDBF6yBMvJAvf9ayMT5jM9o4X5cKopDQjHcPta+17Cshvpqdm6kISaGQpx4+y/T9bnfVesKAxE8PixK4dEAOBGE3sxiGpIvZpr7goSjpuiXyecT/pM6UdJyPwLPw3mVUEmz3/P9IeRtLsmKtCEzwDAwJWLGTzZw96MmLo81M5zzRPdBYhabxhPTTaOyPInQROkiTCA2xd/65BfLzPvY5PZp2LP3mJyEF2H9qXhw5u2tcv0co4kdP4LLqapH8vlYHmg4XVLcGX8GXy5ruk5PK3YzGe5qnCgoKS98M/c7DBea16wKNb2HZYfZHrEGXtV3ILadLaCgeQTiT2nGIl1FeOVIxNsZO9gsYjhEA4FPlPrCZHS6A17VoQJkkhaTekHCD8EEJNgGf+2LllRSGjr87qJt+wd8h9EFExsmM2JUyYHlMrytkDJrujE6Lr1T+kc+C1taqRehGr428VMC28MRLwGPAoapy+0xT0d66W55QMTDxYXENs40VY31bQE1t66u3KKRzF2eRPN1VtcS/qmjU9BrQi1CDLWCKJENg0RNxkdjlyGgPISTri/lKxlXBaBowfQ3uqJGcN0LYPHjCZuxdqEu0UoY2mgH7e3zsy0XyzPXFcQDKKBQf53XV2XCzdqaNNI/KlVf1HlKGMKHT/fi5bBA0QzrFJoDMAnrJ7J/PYrSKMQdrBbjZFlglGiMBE644kxXF8nFwzqC6M2Gs95kG66KlZb4VHvDSI1AGYoaTjPxD9Pa4M4G50Qegb3LEwIYua5ef56MyTewXks/JNmPVxm0vZcDLobki9B36AhU3gQbeq4xxHk8ynpsZwE4HbFcunmrBldHcUC2O/dEAKZ5GyvG45MSZlt6dvA865M/l9iUTkdM6gKfIUovI31rJcOqAdWctugNt+SVNsjPraJ6GIr/3Z/Kw+b19htlm7vQ+yAqamWWVlBA5u0XKJGx2/WYb7cX58gcnyxNMJS1o2azDeoS1YLqg4xCdnyRISo3ockUv8yzBOiKBFKW9SpPtI5wXpp8mVLaLZLkkBf3CV+VEuN/Yp8lrG9yJKKROOnGLg5RHEmRubMRt9s18gjxPp9tlW9IqPsrwpXVBSjaNCnxoDpcpnbuw+IV9eLwZlW3PvjWvqnwRim1pACilqyTO5IKBWwSiPlUZ0Qd8zP9fJG5k5u8QihWx8Eepd+O0TmQ/ZksJXGni49qDMScYTbprmjIhNmvU4HlhuAG1wjycA713IRNj4nQl5xGfOPk5Z1yT7wmc4pO38siXjvJyvK1GGFIExHJ61q8w0IZS7RIBK3gRS9ZFkUe99SwhxDf+n6qsDGRD77gAvPQjQbnIV3U2K2x+Gb3aIDuYuzYsTyrI+HxV3eTpD4AA6i4YZK7JXCRBdpvKI/jzCkhg6CZcig/th8k/Qij6t7jhHLFisJvVw37R0EMk2B8M0q36jMucM/ov/c09tF8SSCv77s5htlyAAlZzmbERd4tdkB0fB/4UN2tuch6NRHxn8Ec79YTL22L6E8K3YYDJnLawAXxtgKgKwXh1SmsS225dwb1mBPG7f/5N8WOwcP7RMLxkmXgLd/bPaUW2wl7uKnUVqczxcZk7TPzsjtyoUqMtqasIPA/6uRpz5rlD2eOCyegKMkbMthh1RSMZupw6qwP8dfX4wrs1+ENWzMPeMRKzHLhlsZiSgUk7UL+BBYVmQllWv1pv2d/5a9fpRTvGqPu9DP34/4JTzpGionM7oAw1Nu4bvxmDPaomemit7MvU1iZUwJ60DOdgWsPLIrPeV7GzNjPlSbYYbG0Q5ghfAfxUi+q30qN5EBrf9BJL74Vfp2tcw4TKVIynEX86G88e7KRefxh5Cm1zgXqx/+cvIVOPQwPy1Mg2PgeyEQ2K157rmrtbcfD//5SvxiP3RQfmvXdpQppNB/0ly2Oip1SDrkPFiyZ+aU7GEyAsIWb0qvrhFBiqAVMb32d9B2eKdJi0sLSmiemrFRWLJwimCS0zOPLWhZuJzZDB7yfs9HrxpaTYFynOn4gLlvF2TIKO7m1MpPyjbpx/q3SUJTUkEMIdKkOLUvLIb52lk2LZURCgn+itpMMyFZ5QoZrSMkgj0m/78W0fkIcoyRiV/oPcSnAs4lcdeLcGku9Z+N5LJjpfJO6ab0TOroYXLY0ZwOQpKulfxvvT78EM/c/7g9FGqe/nZVuahY0h4X8abdqS6mjMR5Aip5pDORpJxhtG5/+1jXSYS1dS2Q5m/4Jb0i8+kPJHA7Yw1ya9mT5XdJJR7VJ6VSCM6AUx8rgwu9RVqXcnNYwC0Sgcnii0hw0PxwLUZ/A2f1BjdnVUYWuczowAn+EkNDXdGBrNEkXB0ZHJe0HhAdYSWWu2y6WIHOoQv/TN6ZndOcbBJoKlJ+6/i51EOZ7a5zkx8tgVLhBHGDC7yn0Ak1ML9X1O2DR745mNTiVJQQrwJrTxomKW5jrO7BQXMU798VN6RR6D00w6uv5YcrKaD3eRQBtf65ifO5EC8GBdTNL6ovluKMqtFR8qHrJSgZVmrJ0fqqEZiXe6BFwxRy0s1nV0c6NnJAUetgt3ojqcGWytJ8S6sEEdYw8Fd9h/KvuLzkHaGVrM3x0pYUEgdkbSAZDOQzn6lpykxs/klAvyQHlYuhaadBg6YeWoXSHcwq6rX6DBGTSV7taCHQRu0q9Gx6V+XulhQZlGwmRJwGQd8DHHBkdVAL4tydSZMv6EL9Tn6ABia9zSBu75H+KJJQ47LT/BfZ/KN8NTekH/UjLZ509YZUstHbLSBYPhwZpnOXFPgOZbdC0mhGeYRRKr3Jzljrzi+hAiAHqnDMAgmQjM/Pqbgah+pAO0iv7hbVjytcw3sJduKQ/fP5oLQWWcnh9p1LaGT11mGD/+5Ult60tTXpzcIWlYgxALD3+3rGcraKJGlfTqPvf1UdwccTB1CNDsl1d7zqKWgX5GG22lkmOUYa8vU1bJwDKywyUeRoaIO1IxI/1Q9KMmovSBtABkfWKPZwhhv8TXzJE98cgJWbO3uPU0WIwg4TuMPsziTQ1ixkHX3l+NuRHWAqaxsnaTFoxyf6ONJzoBooYVXh8elWSZoRme5v7T/1bkJEIB3km3qYOlSiXfMDMusKPZLDpgnh4FdTXu2mpqWF2EwDNF8QV0jzZ7+4oq4Ezd65TH+ORsyKjOGWeMZrWomGMpI/CALdsRuvdVxMcD/UCWf9DiH70064xkYxAegIZBFzSi5w2NF+qXPt+tXlQy6x2mid+L42RTcsDIhGmFnv3s1uf15jaoy4o2BC85JcySxievUzIrJD6EjnfoqJjMZ7zGOvBNvRJdYZji0Jkd6iy+kUoQnPIibtlvgqCkeQlcrbSjt1bf78r+E4J4tqB3yByR5SpYn7doDB9feRZhviMHe36jHlKjsGm5JLZRNoTDNcrsYgtWsWqMe1RtuGYdHEWB2cMaMGNxRK2P9ubAYcU29VyvpWhCMrBj4FJcOhwV097UgGlMVJTSCNg6lCRaiKIoA6huh9R/HlAr0SlHD48QBIRnqflSHHnkBiIh1UmcnpciMNFUhZ7u3d0d0sSNOHvQapM1CdNBVOEYtDo8A77ucvOLHmGOFCRmHKNh9cw7AohP+iVcCZP3Uxm9eyqOs5U2Hbv9kTU2xpl0eXowKgXJFDybeJBEDUd6tv/R21vM/D3nY3bShdx0sPX/35t6ADzoM6lfzxFBCNFYZ8LV6gkJhNovSthUDZmxJqtAQH477W6kBZu/TNpJXJ3++sXvycNRma/54QhilmQIJiElaT/c8cw0e5DDw5M1SUgC5l2Zx64I1Uq4wB3baj8fTEH5EfCR4eqSRcEyOji403IdpArNNgAEM7k/OsF0pAnOVqL1Wnm4drVbZv/uVEJYIrAB+X8mM8M8NJqzqbWsijtjf9xnG/WxTHwxC/+MYTrg0Sgyx9NxBCJXMLI457QJkiWK2C23bOh7CK9rrPu+P3rGJhTvMOLCni2TTPXGdfHVWuaDtYp9s4isGgkVRlsMK0944Z+FpkLYV7+6xcfjBAuVgXFtK+r05Y1sHR40rf/lUKc+nh2vHx44s/orSDd8xbK92zdBxVWSb4py/ViDiOYYt6FtzGYI3vBndXhXOJJWID9HgrMJkghp6z+5z/LnI5n2AGzb0ug+AG3BJwgYHxj3/HR8kvK0uRqmXbGdaG3jx7sLE72wlP2KWl6m/9vLzQbEZlFBIWKzKD1PdFRrQE4+ACn0DjmrWG+JWgzreRpyw/axkubDtA5bc19HH8n0EFLpUl2d6QSap8uQbNGCzasHhbeiC/zT47t1mgHLQSW1pMn1rwKkqRBEU40AacSXXJGEbgBwFd1SPvY1lpHaMiRcSDlRuep9WS63dycj3YzjBBV4gPkym7x5DybT+kvxIMb2a3czuepMKgR9RgdUBb+mQG7NIz6OuhI6x+aVEpwhj9fhj6jVlRtbKXnqKyGUW8VflXb0fo5H3oSSKDxLvFihRveH+36NQqwnE037ptDDlLR4aF8bzW/DcMx/npit+XP5ShK20pjoWrlDCaL01O4O/H7NLXo2fXBvsClA+q3OIu0vrO3lRw4tgje7co4LpL1jdvSo1nWzv075l9hqXLQMraNu2HbeCb0dQHcTVksxTztceplkkfxlwRGpB83C6MAvUH4Y8v8TpBdBAyDr4ySts/0Okm82ldbNv7JA4dftd+6lSonoOPrV1PQyP74dzTBzCTQtgyI9D9MLwDeAVnp7PTiTRKpMvbcGIQ4wCx5rRLkiBnVGA+OtHCc5g6oTUgy/NDhluzL8ivg+/jkkSdufDf5J7P80KCrm3yYRLRIhRseSaACo2B+3+sP+ze/y40qjR1/f/1TAgMvvRPaXz3V3T/d2FBJcWuT05Rj8Sn6MGXCfnrHFT/7scJ52njQGBXnL4eRZ+3nNjJbzihRuRKcDGOfoVabvlbbGx0QVZKeWhNFC5XnnnuaVUKK+HDg6HVzd0S+Htt6wfA7eCMdg6Mu1Re9gjyfvF4ikD+cP9ZP8exA0jer8C24F+EBwaCeMhzL5GxdPPUpvicjZNj1dcIi8SWVkHGEmP3o6T+tnw45KnvORzKW3k7E9HFQdZ95u5vxg4FpFZvNoiy8qumoBaouV4p3Bz3CqrSRXTcaR8QFRyPwu4O0R1++YtIBKZinOMkAgFca1G5yWhqoa4++VI48XnkunxMHDe/zp0cl6e0st9sjxIQS9kfwhr+7oRoBa2YDtwjWyVjriEYAi9XNiSvH3CHhJ7WCWXODTYUaM0ceyMrPaeriMp8ThVz8vq9WFvT4pzvks28pZvPS1GzprzSeSRWsiZ6byK+2oeNk4g7r3tQk3ynljOikz8TwsbYoVpKRRwp/anDhaeANFFwk9nF3uG1lang2JAuqPOtx4x+J0iYIJA8iZ+q5plai6i1fPvajPqzxyPzGd6E8ZDnZ3WUTLEP8qTqvOh0Nhv7tinPwUHCfS8/RNfgzqpKqs1meEa6vA9YUqX/0ba32c1oaMYa+Sie6e2jqA1bZnQppkS4QfpthMZ4PVxJBEhln98nC+pyg8XsR0G/FKDn9mrbnJsTiQK8DnFm9tRYJjY8MuIkNICpTfLzVWWFktut/LE51uI0yXYNbgxAUYnZhaElfRoDf8oo6nJIiQ9mOKjVku+BrFppeBPBnNlCvRdnWVhC4MhWfgZzrSeCWRrh68dUDjbKYGctZ1Lt10wpJ2GqLyj9ib/wJYNBoBNzLpj4y8UBO+nDcMMmxZyXJqQDZmdy7ZLZOE1scqeQTU5eRaNCKCHH+wQ65hVjcAewTYaGHWANbTEVePsuFIpJJQNkE9Z6FgOneRHjDbo4RQ3WjXibeCrnjaAqzRpA4Q99s4F7ZDYLF7akhWbXuTS35oKi8ptgu1keSHZVdYe2dJB2pKwInqocIM/kqmJ8kqzSaHZDRGe45/qv4VFtL1TF+53JcciumQzZ09UhYxGqqWtfHBaBIHvJkYdi1tUyT7TLkx5fDhqNQNcCbDREBXk3Xd+swBuAWyply9CPOm1W6VLjVmBoDfIVwK39wwY9lHCEaGmb/Upn6LbwblJVQqL9UUWEdXDfY2VbG0vLOIg5fwU96+cAyssMlB5yz/xKn0uChXXP117/7PApwFhNCPU9xzFlcOoEb/+5xbhriQHjEJ9Dq4veYv110ahpd174/dyx965WPfT1PEJXxA96Uq/wZfTrCauDNneSsX7/f5sNEfDMngKanQVD8uwsz57tTEP26GdEC9ESLx+xrwS4FCfxzcNW7vk8Kg65tHXXbCxuoSdCBypss5TnDzMALmx5EHJvE3DpMsO6YhPCaOLJ0pPEfteC0dq0FYoGMgInadmFM8+yNfNZlOYmJnB65uc8fSvsLuFxh9WYABHtznEoCBlYOY2QpPvi0TmRxuprXOsYw7i5O388EKajKnpDiMm78+OmBF/bPMzjY3BQtwIuGNZ03EyIsL2acb4ntjV6Ie2zDVd5FlugXbxGIizxQKHc9LDAe2D2sDP+RNRdniaCLdrlGv8P+haQcribp5I+FKO9oIkrUey8obfvj77IvbLliu9Qcnk9vg9p6Nq+vFj1Gq7sIwTG3V2O0hkejsIub1fK8pUnUKH0bY898ubwGKqSZNWQwQu61nwxNssD2n4Z01zVXpq3DgALhsHqrN4rCAXbIZMNNjxkbdGOCYifU8akP9IR5ZNPhP1qGKEmq01cedUwMWVcVikARYM04cEBIwaHID1e1enOVHiXrLvI/VBchcH6BRwHwWRYkd+NjepUNneSfFZzPKTpIT1UPAowQ5f8tY+qos2QwvHF5okWhzXcQILoABE85hEqT4YfVA17LrXNsAT2H9SMSDLNcwcIv9lGacMmtlP/JdK+zbWPEAXqE+emR7YnCV1NTPuy1uAbngcyhJVZGFdGrvnIaVS8bk9W82AKh4iKCBK+qRKj8Qfg+kWkO/fCcy7Teu43p0K0TVneq/3wz9lTJShTdt4W+D3HqtRltZ/6eXleQxeSdLTtGsGB12iECy02RuJtSrwlOXQpln4GnS5h2lqdTaLwA8fKQOqw3LU3mpHk/e3YdQ4jHZiAYVaDaBsoeblDhFGyQ0dxaTzH0kfKZnLNO8W+wS8abSrepNjc8YzpWldpxXlFPCDFZII9R4tyi0byr7HKx6FltIZ7TJbsYpmItwQ/7+huVqNFzYw9pv5rtD4O4NVlQ0MnhFMtBN8Qli5mo5pmUcJmcqaEZBJoL152ooLrG4Yp9204DChMWYD/mhRzM6DRG4IZo1/jgN9SasFeB4YhktJbqtWgae1EUIA9mukcV/gjULgdvWZjg7RMqJMeUOTK2dfdyBxQLhBfFph6qsszkn1UfyN69Jx1tGvPjy1gzpRFS2yTc2VqZUxvPqV0kjsaylfvAIb1880Cq0aQ0Um1QBW4Xvx/ZJXfjuH6Gs1+Bxh6qo5jgdtUPrYDmBYBUGGtG8elq3DQwa3YHFMsN2ms9d0Igg3B9Ww5c+jCj9vK4y8p52f7ft4anj8lq1YlnE9p5bA5v8ZM42YkHgKMARI9bZ3wWtf4cGYoMDqO7GM2Jo3j0ul/wB+q8ovISynCrw+r2gaKqtLUe31xTurQWJt7UuWHOuzUIK6DKmE97wjXtj9hLXP1ZAOPiQZ9sibbj3+6J5hE+SLJ/VOB/V+Cub5coJLu88K0IfCOpARt9pH+jnL9rh18TUfhcjzf7RZgyunmTsl8KuEFI6PvMt0SOUascehj+2+zTu4q4iNIzlaIzK/AkHLACdxHW9X4ppRmK/fZcMNHoHEvY1mfpkh9yklyozNRxLDWHZZEt8AqNZP37MdEtr5zDKsOvP1Il7hiJXuLDPc6xw/y2hYE2AKWNllbIUev51E0ZjV38d0AfUjn31xo1XBzCi3W9aTw56tC5ilc56KuD+2F31javVv98em7TvjwIUCRThKmr4xq8oJ0/yti/zAha4WL1EfJOUTZiuX1CTE/L2q7/YjXIn9Ge0vMd5OpHp1yX1dPpIovAYi5Q8kkDBDW8JV+aCIDFHhB7HgCOjbaojMFbBaS5a3bPafAg4MuEvE1uq1+EgjnixIH8IEnNhCVQ42Ebv6hJHT5odY80vX5Klql2FzcXvmZYmlZO7jgJVKEzlkCsqssC+75IGqHNn13QcTdL5q5S7/10Rz4geB32hcdHpf2JILCwTmGpIAHYX3nsNBLLFp9zCfe5t6lVD0fLzZXamqGJfqci3PYGH979gLMFwFG2nE3vR+vLscZ1abp3vPebLW6nMo8rZCAxXHeE0w81tsXRQJx6cNyulucFO+0Ln1CAc8qxExT7gofrXjA0w/qkIbI3OnP4U6kAn9cP3UZ199mnTvLOE95XAk+94DwuXMfQiepCaSbSsLQsfdBD2BRIBd/uc0/nDLhS3uz/1CTsFvzWW12/uIEYntZLHiJE6hDDL5Jj1PQ8wVEA3847xGb/OGNFxUht+Ll+3ddXdXOBOxEff7Mc+gZsk96tS8SIjUrybcv4pSjKmFfwqbNC18FSfqKoUhG3kgdCqIPgCun5T3UPF2MEjsqCyp4qxNJe5pD5Ap4tYaz1byvnE2CxviHHCKojQ7E6L2iFHJstPvj4lr7LR4q+wSnXa+amAzGwdbUbxTBqy1GkEjeGzsQN8nJENUDcqyvS5l4zpr/ZegjcG8U1SHNiLRVsdF2maU3KesGrmutRL42zWJbjCZLObg3EY4Lfkej97x4V5vVqw9I2H0U611yjwYXUHI2wxgHIrMRdHrlwRXU19tIlxs9eotfLh0F09qsjnZUQmIMcYscideiIoNVCTm+x1D5lTGDatYs/Z4hVv3rOS5G5chIarnwLqX3/BqJ/wKQE5sfkABW78oKU78lyiB6ybDuBc8y1qifCmmqpY0wDhztm1xrs03BepDaoXTCjCjg4ncaG84y4O2FeUuMYARb1JcHjSJqrnFjyhHKZVcr4aHsnEhB4785QqnfCNAaRyg1bGsM5n9/nwiRuKnV9qrXDzBA2LwGxy7AFun2oGsMedhj8hfLvIvd4AtKJYCwqcFEeKCkzTGHdqcjKAmmP2z4DoLDj6AVMgfkQg+jx66ayIXPvPHNWOzP5rmkwn+45oMTwYABffLlnwSoSbeYLlB/XDj+VUlrKFkZuaU8uSy2ZmrMaCZ77jDRktja8Z1Yc+/kRv7tAq4Ri6EYdYPZYhEPRsZQTXd31RbV5VaO3GFnCqxPZqj0HcIPYWT/n81fhaJLmKaVEh111R4IRtjghEo1qBvftL+u8XMfcPkQfnCEMqO9RIrUZHevselMcL7MyGcUmgR/p3Cax4P9Jqm5Z/1rWoCzajex1GAHfjnjjJoYJD+IfwC/RaseTPnOkapmSWWDMfyDxL7gwxKknoAQ0JRl3PQJCf2UphcwvAIWanDOx8BOZZLYsGhLf+dBU5P0UFazE82jw1i+Gq2o/wVdY/8+swt780HOOwlD4KQBDX6bq8kh4nt/bU4TOYUAd8EgB2dH0RjuuaDu67BVFnrKHjjDSk9wRe9pfbZyZHXFlK+aRrAsJSDA7u0OuH5S3bkIYEcdauFv6OPo2yWF+TobEk2csZy17QaES3Mi6wVtB6ckvBdCn5DLamYVMmReDXu6g7g0Ew5mfEENSofVkv76EQMusFK4/Mu4EyiIMa8Ey4KKSuNvglDOSPcLFQwsSzaupCOn0Q7RTKf4YjjGFJ9wBL2Gn2LWI8mTSFsaab6rXTx1RlUQEZDBNLJ16/GU47YH+ltdqY7kz3DV9X/wgsHQe7HAnuunGoo3p139zfxSu2ZlbclFkecTtXjZ+ZMhqeSNHpiPZpH5pVKpwQmF/O6BcQU2GYVDMbxvKSuEbQWciu1cBoofPgASmaQLjpCH95XsgCi/c0ymTdo9Q2AHX+6ZQBRsnIZ/Kc+ahaxCyqdRgyXr10a7Y3Oap5ZGZWrlHj59+jPGUYkXSKRcLaNxm+NhBcmSxLnHAhodLm67fdjesyZ9MWJ2U40DK3j2AzXavP6xnoMZEXz5QdIVrojKKvvsacLzynJB1xdJAM4SYw9mSPBZjODT4E0ORho19tsBxzWsAttbdY2oAl5sCKuMSnztkmjKYEbNBQorW/5sK0AbkeZbwpMl562i3h+lZjEYRo8pNli/6arXpfc4cj+sRn63mm99Ek3/iMVH/I0w+2HQLY16JsM00A/AY5Lza5k/M1nmyXLTECIExheMiTJXmV7HS8qpGCo8WwWXRtogRTzb1cNOH+GQDGZq8wkbxo0aRwGGyBgYwxrTJsN7a79EufopVRJGLhEUozY0unPfjuJDkmVuezm3TWTo5ESswuczmxwN6evKo8JaPCuCqx4Wzq3cRQd3sBd8L97P9aWTo4LMtLGuzuIaG+0ZAqHvT9sgxuF1QOD78/Qv23PjjQMkAsEM1YUDfxccLL1QmdObBIsWgdJmt3wtp6yCsOjpDOEWXhZ4mu9iTA+Bc7EQ93bcsSY36HFar8QdKYRZsWiCurlS3PcJWCa7ZzzUmKdzol0ew6AqBmut4Kd0ec9zwofxzHWr1W3BfRz4Kiv6QOCM8W7+YP7+NG9XUew3hylEOj9DX5SXl6bgWpNMCUtTIUz0s1CW/SWtOyLKdTDSJi/VMGByiHjUeBa/gJaEpcbaYQEcVPEi7q5A8NFlL2UUfVdBKdDm0R5hZ33QkFa50a0BZTzd4TM6Lv7MhlwWQBlrTVUTtSKgQ1EphQPYYWthmhsJCqCmfa6jP7vaxUNk+KK2joTXQqWIfrEhjRLD08sngwtt9RuawN5OGEjuK6p14+mdRErmsdEM0d5FCP5ia7nt6wWXftzWwfH4UFSbXufvT72sEz/ZTf0doiLXXD6MWi20VjxQA2mJNvpPK2VaITMkZIXZVPbRVh+RqkNopavD7aDQGEHf2jUMb74LsYbc4hqOTFSQjoruMWyu+szdcZN4roBAZrCNRSNOtd6lKwjFlmXfZh/unrKuNSjcoZAs+r3rDVA2nTp/ZhX6pYGl6IGNuMIFxw/VJTy3IutILR919BrIZEqj8JuwWtgJYFdvpy+BrZj/ae7pjMEi1sPXfPDz/hwUN3GHPaXQYS0p9dOK4i6OMtpIn8kGoYRJ8PsXeCet433pLmMPGJVJioMaz7P4z5gTjfhoGmiJYtNSTf+hteSLg/9TlJi+A3JByDIPt/h+JL+j8QfF6JIR1nF4UbGETXZKC9GK47bmqG03EZRrRpPAE9Bspg/rlUFRhnzzlvZOefuV8TsavpsJXPfrCSIbSckBDhcEDP9OetCJJmqGxUf6fuKc5ZJjWwABHBoeI9TMUQyYMcLq0kauk4bQz4tWx3ZuwO6YVLMY64gVvT9N4homXV9hyOEhg960sNDzB0EQzPpg/unabEr4ejwwdE5LMDIZkiFJ1V8wghHrp2DYTUJoTNB9nT0f9cOEdQLIFMOhXxMJvl1W9YyMM8XJ7A0sudEhlFMxqdJroqCtU9/Gz29WY/He9vEMyKU5c1ZeH9ik26FAyX8XcYCE+9i9ra4dnBBVIBnLTIZKdEE69FZSf2yj3uU89IXRrMyG/9ITIsL50J8VGyNBKuwZSBerYDeSXJ5ajS1zm2/Jvx9BNGZnjEN25ZBC/jI6lbV4YpdgeJqUtyMXmUXwQjBfYCAhcjbqJlIglskyzRlV6eVBNmP4yj7KqVf46dBb8Oemjtvjd+go+qmXmcKAC7+eNmfHzu1DUfIVOBdCr0/x2eGt/BKPZmgMIQkXswGu+L0ZEutkAxu8+04NXGJsCLS5UWRpQren/sJr+Bx03xOE0KVbMkvoDEnZOmh3HNXMVgPNyAE8h5VCyhtKGAwaWrq8J25EDi7Tpr80nn9bLq1JRjGJPteQJAHwNMadgVqrZjrVzJGe7jYUVJKIqhArC3l1hl7AVM8WSXjFHAiPbpNrhwHDaGtLM/6eu2leQw7MRXMMDJvYQ0rPS1cgkcOdks/CRenopCytf1sa/y+26/2YTE7gFKiCL7ILHw3y63J1z2qGVxoAJqLght1uzc6iyGLagaQ1CyKJcaRx0yLdyhHcwWl0drpS5g8SGhNXWz8fsj6D6lzywaeTxMyYBMlLLMOy5rYlUsVArFL+1q7RASlqTfaUUObmCdNJsLrNMrFFPrIGNtmFR/HkVXBsuUOVfHOBvyXtIfQ7PraoBvg8UyJ0Of3xBDzUqsdNIJD5Am9nON4M32N2s6oehNoRy/Q2J3q97U7nGdV1cI4oKYKEfMHgtKtQzi3TA9y6qCd+5tmANDWLzbV/fNxXXGjMQ+r+/dXFis9RI6sgJ9ClFG34M6fXrNTddTcpHTHfxHCCGqeDXTIXcZmy141fsni+4BL7TsDkyPmC4i7UouwM1XVEN+axbywG034WvE7fxxV3c0fLtby0hvQoH9ZsTUZFrTnK8OhFPgTo3T2D3vswBuPQfjM8/hcvz4oqihn6UqWk+I2sXb/PnatfjxMdhRIGEu5PbTgPjGE/lQz84kxM08OoEu3KwpkaYPYj8rNoSgWUqFQtxq9k+052avmCcLvzPmM5qP6i0oFxz9aHY5DOxKn8B3CpPltMldLnkwbF0vxl3oyALLngFehGUEPfnSJ4qInZK6nOd3XQed98J5DzD97HA8PPLMaaRkJZjazlD+/MI6En/wV2kK5aBglz30B0kEw8TlckFrcTz7RobTrXXIfE2tPyZ2iWDRcLpcw9fGGzlYyLy0pxxuZ+3TN9gqCT/wMGfvTfrbWTepPGwUi7Pt3LqzOSxxnWWJ40aHBYgwoi34WFecFeWeXnDANLLlWnGypUvvq1OBH9olgHWR9d8Y3WppNUMyZdKSYfhRcPXKZ76ECcsRcsb8/+Hujzsh1xZA584T0iCrzFFzsX3sM2YwV40foeICpqiVcmUJpfQW42+3G2wpIm+wGhnlWtAsOgWlsSA6wrwVGC31LqYIVyXqS8K3w1Ou1NKRkkkwQqmurzS/4g+ftqievNtq8E16Eb5Qq1h5tHdstByEOn+hzqriKzzd/Qihql67Uu/GvitwAAAwQU7saR1pSxBSb6UyP5WirSoAShFkFiUZHjRpcmI8PU0sbolJEpWq3cTjWg9f6Jg3yPkTTxjFJZ53pbfedtju6Jhj/Yv+zts1M1FvBE8FLkl863XOMHhyiTkfk0KJQgbKtKdn7w8d+9lSK67DCJSuwtfTZZ7NBEGRJOuHw/vx6Lv0KMBW5T7hVeXYp3e/qzaqjAbYPDmFjLtwNTrEp643/8fFCckFDdzot3wGSA3uTPnvuVlcF/SlGL5Ui03SCUJvWLL45sbTa+9WLxi2v01UUHFFXQ28njlphzJ6kdPM8hRDsL3B6rHOlDYhUzMZaCelKREoGc5+4E/j0cpdg0YhYd8CEgECTGMJ+Do5E9bm9K6x23EvIMozmUDtpNOMwkS5qLSNrHhhM80RRRsEPQo2xuT5OonduaF59EFbX8Xgca8hgbe6ueaAc5qRe+gA4WEAZ0bWVNZsGKKusmTgwG9QAc7/ywUGiw3qW4syBBsUzEyQcfOSLYCXa4MEWsHpKc4qJnXLJ3VEhJ/50aJ1ZPuMm8ly8eauoyfOnYmymBuCVdC/Db0HwKtu/6AikKGMhXnsbk+ogpKG6BNpq0WnBBKf7+mzSwJcg+RSOZvOiEviYqzO67HWhJJS5mmXkUIp9lHEydHXX+ZVr7+U3852C9Mec42iiNEpoWD5gPm112eKxjjp/ETkMKUSk337kfs1L9mjU9ucX+vxePA5UAaMtkdy5pFerv/Wg+Rb0ojQslObs2EP9ZBYknYxb4dLvjcCDxYHZX+O+e5vlSTZcaFrURklc4FTNIZZaJNB96UaCnp3hqBRqdYxZYISnKNqG31eI4+AHgaa3j+CViUEbMrr3DpqNF0Cmq74WRHT+MILHlOTCbaQE5wKa8DgHB7iR0I6KJySIMe5y5KcdOk5i171NpVDlOLjWtdpYa+m8f1+Wc3CQqOLx9bLyuMixFe+DdBFRLyAA8SuOm6Q2br7RvEf7x1kvupPtxkxNrx34/c+koYNwVT6hVfqVoazbxKbuNXnong0XaMZSsM3PNzXLT0996eV6dY3ZU6Gy4GZaY1d98M0UblhnTj4RDErkvM043WBTRFpVuUDcz9ojEzg1yUTdCdEabsymN1FCmAdLtlsw0VfKcqH0glPqgCA1lK9tXu71/u7yOkHsBKMtWvwXT8nQGaDuZtIpagZ80g49x10WC8TKYrk/hTyD31OxmzDhDcgpZTqo5WW+rcCwS3X08UtaeP+WBRv96kPvxoOG2obDX6Al3BxRFepbBWZ0vPhVQ15k56X+Bw7dAfxeBKu+LaDyZx5SZo19Fc+eIiK+n9PFMIsZ48waxxZA6nMWdQQsIRy5kurHd8A9pqKuZNJSsm7/NNfxc+WRlj7ickHp37UXwvzSNLXZAN0tjdDd0VPVC3vpT9MqOIr02jH1uTRGWAssQmkvoYfQKm6JREGmBRl0FZUgF2XBU9HU3If/a+xkgzg1xnkdIAmz83rAxFyovsBoh34yidr6pCvK3GlbOrxB/JYdq46IVHtPH5ordHbzQxHHxBtKu7gd8diINBTObk85yG3oCaaIMLwf4rQG4Zj/zER8vAyhlBU0dwEKhBDj0cT7YEK7KmOiLH6LGzIP+rvW3lB/tveDwOOn2YvWd4t0wxYZ093MQ1LovY0OR3GQAN5kRzXBZWTg7JxyQT2Z/xVu2c9+eN/QnlMyMrYTIpwKKdlQXA9xEetWaCj8xMrgIECGPFykqbfeqDMAA+oidWcfAKWtjy2xGubPVwLXbT7XkTXD38K0dn/8hpf78U1SuS8ny6lNOKebBh21Sgi/Pb8fOikQSvhNB2LTS+9V3TQtRX01gQFqDhgAxU3qSJwrpOgNy5gziRM3iUg2+nBT9ErdZBr/dofGUPjP2jgksgkbLg5CqX9QptTeHkfsaySihJAQZId814H8l143caBeva7szTbba81xSMe1nLxaMKQgC3uSufKwsz1tUseauEHT2jz51BpgfY1agpgrOOYsqXVWdohnCaCLyXwKFeAmbeCQPHlie+s8KfJF/PvTsJaNHvjx1/6tYC0svK1HkmsrWwc4LRXQb9xdYIYrCbquFUyLIj5ntcTXb408hQrZqk9DuzH6Kynhqfid5FrKXbdMroDD0ZthpuZwqnDvgWU4YPRcfqr1xKyRRD3RDJGQ/hfcnGP90XgEtxhb6mqyDcOk9BtuB/rmQrVpCrwXR46XoN3JAqJjs4+v6cHjcGTc1bXKt3ARaj/1a8cYMOtYyI/KAdKeCOBkuJSAv44uuMvSkaP4VGTZoAQwS1iDXw2B1jRrrO9Shbs9z6EWHu+BjyyjPv/foRBo/SO1aQQkHfRZ0p6Rhhm+ZFfcj7mQzIMNa/ZiJpsU8LjDP8n9YcYbSlH3bYBzHQRj2KZBUUPqdb0ynq07I8jG2ZhnGMVJNmNfknpOr2xDyk74DQ2FOGfvcIgieQLS2oopupNh1q8hYYeIkUG8kjnUHT0WZDNmXFgzYWGl9z74hww8ZYS2hidbD6lCUbOlPOJ78Iv34rmL/gaseNbjKiT0hnmRhD1eY/dguh56VyEsnVElrIlLTv62Lnw7nkCz6s+DW42oB0POicCn1RD1/yInS48hd6r33Jsf7mHFS1TjbM3rznQkQ2d0z1D4kx3ASdlunN4QMXYOCDnKe4xo9/nCqOFeU6ihJgRK4EqdXu3QVzVidsU3IJWLZk2UH/DZt2/btPYFnTuIZbfyFLf9el4uhzm8J9FQZqqOCi0R5Y2mJYzqLQD5nvh0JNngzn6H4KlVB2cYvmBBZgX7jGaUHbngtPBSlhUwmLeEAp3a3h4juPTL6J3Xg8bbR+c9rprk0pwYMfElJAp8BeWAgX3xdfmhyfUkVqbckO4V7lkQDIAcJ5YvH/qov6ZfZr5Z2O7z0kiYDovMcOslx+HjyFBZf51+WrbdhnLavHvb/F7RHsV/xnrCS6ImVCg/f25ctt20RfOrL4SQ+/5SxCz72Jopc9pj43pip8R36ram3/aTB88pPZ3zMTaSpsMZT3vTiGRLga0vmT9xbH6vcBmTxyQrEkfRiDenmByNLUaWAIAHO6Gb3p2LWODimxEokcfZjWsqIVt0GGcMRjFbolbSkXvwBz6NW1DkTaMXiNuj82n7s/iA3vafpIJWW03xYqQVyvpv33b4r1QynDOEsCo4J4wEhLeU2h18PERT5Hu8EinfId+5xttPevcZ2TSq83WlQFi9/wy73z6xzFMKZT/an2obC3Ad5qsYyW2Dm6+XqYG1QKb7vxmHpK44cs2jIVpB0xDuclHDUJwygd6jKgE7eQdZmPjo0WwG26yivgVW0ncS+8Xzf1dV4sxWm6OJOOjGb9xE6JboSe2RdS5dYcs29Vbf8C4zDUxg5BudWdl278HKrgn2qsOafATF1gHYhubu8pQ1TmIyRkh1T8DOuSQaL7Ao5S/Fb07lLYMoRpfgqRA56iyxm+Hx6ZhlKXznBCtfFGeAFGe1LIrdCcl3flnsVlTp56fZhOzmqewMQ37P+Bqw+gT6XBL0pOCp1rJCfD0zpXLic1OFcI5NwQg5iLzaL5Dt74G8lzXToBksFRHmtm94qIS2m+zfhItk82oT9/KVNwv/rZPsROFps5IWfpgrtvPVCdLwpyCeJI0X5EJNJve6F/U42GHDb1ZHWkAF5XqFcunboHLh5hn0OM8FlTriLYn02M6fP/VL/OSbjQv2dQ7gYnU6eF/FMwzbrl7rAhD18Z5+btsAdNj3Qc4kSuwwVQ1A62l0sQQCfmebVXOdFYY6buPm+2o0mvtkcnAG1a94XA2mWEIPBR8yVF7wLjF+Nv5Y2sFuejIjwSXtP9t7VzV4pRkZGH3rGKTO1cE4NO4Pxqb7sWVSwEtpxoEn9y7H6BGxbMRfHFReK2B6mMN4Ro7iIHD4NlC6p6xsUpUZCWlv3qw815K1s9ufr+oZQzxbFV+Jfw19kC+ivwak+KXZnD5lPozyGvRHSkvWzbwteV1dYePTZB6MkpoyksGkUk2KTixepPu1xIoipvCrpYm0xXZDsF09Y0YVTKfoNYJogA2mGuHh4FrfxgXgrNv/10K2bW0fQ9COdiad8ot4rDuAfEVAniR8Yzsdv+lQ8YhHmC8gQw9oEPDi+ibW0mpXQCfuB6IlfDaaRut+wtqJVeSZCrV/uHxczGfwtUeAAMD2lrqqOrlCgBy9ba6mi9GF8+oHuNBbO8h5pAJPkPBiw86dCVgXvmbYLH5vRWyPmsIZVcuYw2mWMJlTCmStG3PtYl+NphCsnDko7g2i0akxeQuZmgu2Tyg9J7P508sttlT/YfdtypVxS4CXi/LTFrHREekV+L3KhM+6YeH4MdqPeJ0S6Lewd/pdgMoNZArUxZQ6SEdHas1f7qMnCvZ1Kt4SdDUzI6caaIpcm8tk8Vtvv7NeDYYPgiINXyTFDYtFNlwKqtTJmxaC0WltSSx8+zYqO12iM0mfMxNP8gw9TBO3cn041GjdWCsx9sUhX7dV2beAS52qGI+d7vXMLdUwqDlKwD9a5/tqqwnr6bFq7e3F8hMTnkMHie7fmkkSeGSmlwTYj1HbKUlYCsbzb+cguIQ065kKaDJgsDcm0w250E+v0F93PkkByLdYtjctCfWkC3MAAlSZehitD7awv+FcM0Ga/Imq+f6MfRPy74F6ERuxeBaE/p1lmQo7wP3b3HkjGhcDt3IQVJ/TUn9g5eiS6trSVQZISB4Nz9Rr5CvKOx2yNrLfkF8+D6D6tfsZCQA5DEh50dWQxnli7GjFEjmVydB4ZskunGLfrl9S3CPdkgQzl652uFczB70iVEfc1gf+9SSfqI3iCuOImnICBzSwkk7vWAyP4bWrTxaWAJEso+XlFKkQbZ6Tn788zF7NX4CNBq6jdCK6xmzxoTCX0OW1IVEp/JYibde/2kZWRmM2EZSfkYQf/4VeShZjfBJTrmwJLML1PSVEhQBEPEM7Lnol0Akwimqo5jGhGAUCxHyRVh/K28nGhE/mcvIzgslEQ7UchxqGG2jRb/3mvUG4N6jZzZyNHQCzkSA7Jgs6WDoFkBDdGfEo2yzZl8m+IC9SwLMGR44YpK+G5UtLaE7YnJkNyynUtAHNaf1pZBepMu+ciuWWg1BSSh6I9QVgaPOQYu2A/5OMYyapfRdi+gPCuvmcjFQtWfTFx7tfhUPho4nLzVL7bVqdHgzmEO0zLGfm9iTeyXU0+hUXGN/ZBnSbU8emgDEeiEI6V7cHermVvB8bmajhGjcG641XX4enauSNzjEJAJjK/dvRpcXSMBqeRJJrnRDw/uQuluxGBrH6WWLosUMpLaNUQT+1OQKVyiC63XK2mOFks2IE2zLixGI+XyTpRq58pyJxvE8cMQTlAHKY3d6yeU5bD2a6UFyJIm5x2Z8Nsw/UBLFwiqTlqJ1QL9xgi+6MOxnx/zTWGUmnTFCLz00iN6IO9xChIvKpYLSXhr4i6/INCxAuAxCXNemiP+NaOsF2wouJ1OfETxs8CNy3E9Nz7kY4pCTSLnkvVvwNuNllMDs9KmUDdgYnVudTd25K3xNgmSJMSr1xZqa1JPv4yRlbtQMuQPxNy3E6J1tnFEs0iAxBhMW5CaWTuQp6fiSldlOLbPYAr9ma4J0NEbERVIYtZhh0rF9tdJHqCpYF3SUWWIwkMmbzijz/CxWqxtGaZYuiip6xVxIQfAZqoSvuBFuIqq9+BQKGS+Qj4YW14kgqj5TlUuErQDsbFAyQ/YVkU6jgSeABCbF6n3+CCI+TVqTGK5ocdg/whQHjrbY9QYWH1VBZL1MsFUTK/E87gswQIKeJsyGMtQ/bHARND5hv9Vdnicc+WvGZ7zE3clqHqlTEZbube44TF6KgV8G0tp4XHJX0GfBymkg4rwF7KegooktTspfMkkxNeB6gLdDYWrTOikKbM4mY3B2QQcgchH3JPlMzckanrmbZYufp2jgWybwP8UYmSGATecYacNwMSk8w3wvtjD8hWjxR4gNvZC2BWmFeBQCUks6qPoA4yXodxcR+AybOcOehcDh/amc92ZiavO83vs6bzFTfuqtvjtfY3XzFFXmjY8PTHw9pb3s24T8rXCvGC4q/ZiicbAzpUQoO6IdeDgGV90M9WSe5781GQbGrNT56LXqDVSIlPQD3vHsSXdbaCsqSTX5figYr3RGloYmbZKhkG9WMJO/RPnbfSb7m85NowNcLoWCuSwRDAk+dmWB+5V1QQqosnUW8sCPnZTcKs4O7T/T+uN+b0dj/cD/hzZj4IwjjvhvrZLgyBubPUhsU59jbCc5HDarKzb5P6bbgpU7APOa9UPNzX44wcLlpRRz4OVN0SBiO0mY2n4f8u1TcP2aO1Aqf3UkxALjQaSUOdCBSjwWE4csZG8XA1qmQDj6RH2vhz7aJk25FsDXsTNOuqGWz9h+qq1cog9eDcib45Y2PkPy5nYp/qxJkJUanDH2b4DEXXmtnIZ1fj5Ns5wxme8fWdThx17jo9LIBzeZOSAmXdEFeA0Q5y7WZkklADE2Ugwk4iSeFEeKdFEWWVTBZS3iyJSm2hoIJzgWCsaHiXzGUteG5nKYWLYl5UU/wCt2lzFVhmfb9aRpccBhXzrmRK5jwWJmFmUywCYCYA5tP7+exaYVEq98TDOhi4JuGK7h4vkSoV5NIaqu8QXg44YtJmA6UQTtT3vwH8ut/Eq9QOoiThzAUhLDr01D/v8o0wMVNuEB78gXXTxTqHDH3yV4fdGCWK5uvy4VQVu94onB+Y62ix3wXLm+lngfeaH3hrbjPYpDvFVQPqTwAapYlt81HHf6DySKnSZWS5eNBog34t5Q5rHvQYhNzN/1h5tV9C6lZ6/qWHCkHvmLHtiOBvNZDZoBfUFjVHd9KrCDa9g+p8vTnQ66Vapf7peUKQb9RcJ5/C/I3bf/3q5vijUt39UQJgM/tk5/kMjetRb4t2PQLhUynNu4bBUu38LYBG5Yc4T3NtYqxnkUkDlOxer1yrWUpqZBIXihmkDjR2IxIeNjjaY5yHIySicgKsvA/0Cy036ZlxcEJt5xLlGbWVtGuCapHmn1bSmR/1PkaGEnpE7JuHWOhHPlWKcWLaG/oGUP+YaRLoq16YsIq//luKBI8dsrjPmXG68R989BqN1agTkC9hTjHmXLRYAz6whebzpNQi9aeQ2fTdDVEvCcdqZHt0X7IvfHukqPXwlOU7PKcOs7sAGm2FYGuFKBNJa8P4LodzCJvcV2GDFj673St9Xj0JAqVMcnJhW/73EXDU/8t7/EUSXpixcWscEqr6xkSejSzfQlfBxzc9qcEW8qA+cShlkJgK366JO2N/xvfq4vw5V6wTUuiRjHF+6a0bqyvjHTYGuqUO5ESvlmqqpdWbE+Df528QSmPHqkcL7yoGvj7DT/SDwjATm30hwbES3DxKXqEo3cT5O/fPqIpIo87G0izQ3l5yicCc1vyKC3HHPtGX86i+vJmgbAPYHQzGTd0KxdX3O1wYPRNO2nNNsxwZKXDIx6Ol4pjVyAhsShFbWGYQk2ICKJhy5ta3OBgIImg7hmCZ8xu5mjyFQVC7jHLvc1ARo5EGf1kaa+q6PWswCvsCMZ2EdtPkajd4wJro06qmyHLPvr9j3G15IJ4CWzXPnbee0rLW/LOcB81H3LKdEyIasFjazjRQL5Ug7qJMb0q0oOmIUkD3APB7y4iO3xmaHJK4VRwyMGd/FK4hPTcwLlruNHle/sClY+H85vitUfx0E2PySGTf/62lUPOKVwy8anjlyC8LoiOGIN5+9OfPHjngiTnPgAU8gfqRBbgHHl0xJ5eZ+R2FHCcc/sSL1oK09c3BpUo3LQ6jnDENgvxxxPEd+8O/VYMWnUxDOk5j2R5BPRaNHPOBknS/QCEYBCYvoeic7nAuBJ5PnoWisGRuaxOwReI7CQdze5Il39oDoSa2CTR0EFSXy/eHSeWrVjo8RAP/nKOY/OuY/Z0L7flSzf9t0CXvMvv2S3AdN4KMTs/NlFRenovjWOWIfFKasseK7KVlQWLtziFBDjDeXzEUZoiFcrG7qtQ/aY5uTR+istc/MXp1cccT+9V9EOCTl6xBljURGTw9fZ4JDREaunaUIMbCl7ejS1S5Mi02Z/56dNYs3lKoKLoPU/ijqjjqEbLs/F5FPWhP0B1b4pkaXKj7fB7yjhaM5Ahgr7x3i6SflQ1QWlDjXRcuZzqHj6RA0hJNyTEu7R8/otdhVZfzYzHhKQ1JCPOBt84v4IYk0kFgjfZ+FClfXuo1WyKbWwyvRdyo9qtDtSVrwp0/0NHAyXKeGKquAmJkDUr5AE1N28AQKUYHvQcZaA0wdTo1YgoUkXGC2+s01wJ4WeLbJEf1eL5pUHll3AHxI+azwTEEDPIN3LjxQf+qN2z4db4Mi/aHSeQ4FbwwAMnzNOaki+MJN6rT70pNIEZhRa7URdPDzxtyXR1DFUNpv4IeWu+IybG99z2a/HLKesPCp7iuzWJvjUUfFyqE797ANrPsc2AWO+X028WyNPjedyK1kEOPF8mWg3UNH7wvLmnxY6ER/IDptL2BsEI2FZ7ZbBl+C4Nsve+LKmkrO9HIn0tcXmWKJ6J/PjHqwWQ5wx9Q6lli0Mx/WkbNwyQBLb/e+faUV5qWjj5k6Lcr3kKdCIwq+GXWLvmB6EhPy10/NhQIARthnWk2YRHhcVLmogDgkchYXuBxEI8nLtWfBtzyCB7F15jWIKGWqN86J7LtQDmPXbQkZjyJmNqaCNvv/J+6jdKeAmqra7grnnS9TjSta4UI/fz5X1JhHi+xrPX3loleIkuAPuzNmobzDYDune84hRV75ybm7VgED/R1n9gKvKK7RnoVyFaz7W3RPyYuIAw2LEcK5Y8I/PnJJFc6P2ghSVTfHu47JCY17647A6cXLDfh/ZLyz4+pNXz1ht6j+agowUbo8oXWtiqszVhKkilvw2VpwZZq7nktbo+zJ9TQ1brV+kenYeh9NtT5Qq7KwGIsu8HECV2tORaMI8qbEvcRvKaoMcH2xjqKHF7fsGQfk28ekGTLXwqHsyVWeQFG8Vw0LcCdOtq2iDrqnLQx9mWaIPYeVZXmAfGCMU80joTh4uuhwI2ak15xKu+DyDinNib40m69QZOOPPuRjVmxmhD6JUU0XRm7fzF85BWHpvV1LjJDfY7OAdfmqF41eu27QebHhme7PRKn5G3fqdTteoj84augcvoxBfcmG6SbWqUw4BjBEYgcwyfHvzP+uXJlucDEI8+MzxsVx2nTBQtkwjGbSVvVzb371a2EycjL7caBMy/c8l6czFPWyG6p+paQugRuiN2kAaGbkXVRZ0eXb0SVh5kAFNvAlfyLu6i5ue81651iOKZ4jIwzg12aPbmUv82Rhx22v0xRtqS8+g7j/S4kciLup0hGmQ0wnKB+cBw0l4k1ECfE4w5WsOUZIh0FTFv3QRXfYrJgxX8Nce4AMgEZuS31UcYN+YU6RaBJcIUXhbOOI3RL9uZxCE8C2F6qKse1MAJYJX6mpYAleWAvUCIvy5ZTPB3nwmejAEZWMrzjFbHQXXwqR38XR/RoRJPNNmy4Sn56Y397ukItfFfW81C8IyCLSbursaWZokJuEWBGUQVdCxEA/CbF4STB/t0RJbgy9krQxWU1M83xDkMHdjeLIprRQNh5E4WYVS06VUDmEcEcMyEz/TvU8nG+IlafNX7Muvur2b5JY8oUeZ/4AMETBVtD8L6rqoOx0QGolS5EH1SJH2bTuSiHhU0kMucs+h9OyOB5qNqux9CdTD1FyiS240w2PFwrIX1tuBw1lH1sfaFbvZiqLI9bmgVMH9GCHQGgnTYxZ8Eh9MBYASO2XNK9LjD1K00Qqg5pBV1vj0vwvcZn2dk+7ZeB1g3TOPl6UTkQL8rbd0W51lq1YhHCaHtFoX+jaic2PSOwxC+ZwgCea8dCxTDjXmBM5QSoBhdNTp8G3Tz6mxMZ+15yc9BKL9qG+T4IGDodrRjgonwykxoLlbZTxppdUQ+IJjacwJKFms6UO08xqvaQXty+itkGw57Xdqtb/W4e3LCvPKVuBORom3+12n/lNt4cp8tW25Kz9EvG/oqWa0R2ybo4lukTSHd0T2ObrdorO4W7l/YuQC3yyl7pBvuwtBMvLMz2mqybZruf/PKzNs1uMPngyNJMrQmS+PUMVDwAZi1RyGL0Iig85EDjDpq7D16I7bZtsXgoahsin33apmMAI5iYEAHA2EvETHqxu32fX5Ydr4s1HUh81opR1UpmaxQn6H6i3g8hO5kTx/WmsMV91yLh45p5fYbsnkAU7IphPfFN0oAaiQNwC8n3eOTj+Mi//85Z//NdDlNlipAAhD8F20+hRrxOSeXKqBtqEbLHg61OIfG5Tt9axnu6KETNUjV+eK08Su6iPX+/eThzAC9IYdDwY0wZhwQvXU9iEZCJBaZhS2T2ywHWNJdI0x2lt3tIwHacBSzbWJNHFWZZIKUaseDi6FiTePs8QvDxIWQaEunxN5ZPV7qgFv8zJzr5wClYUr2rVlnDTRaD2cRwp0J46c509Kh158aPbE+LdkKOV6qVMa52UlyyzkdnlO3s8cZJCKZrsYlcP3aQbDALbiWtZK/2rt1Fng0x/2IAH3K3BmO7IEMV7luc++6Zf7ssWlXsm0F97hPFhvN5uLvijSfBZFREym699jpCC6pCiCAvvtONjzySnDFsuFi3R5d35+2gTuRZDAGVmEkp7Yt+ZQ3NyYXOP8HaaVTWaSiC3zYdX0Wn9qKwO6QyDIyZT/Nn/Fol/lHttUC+KeVaWTB6svNXS0FvOS1op/Axm/hgRp+Ah717wtqjkiCCYy1S7uOsXmO3/qxARM0qUE4IjTvtjCtYTuc0Vsf5rmUVQs66+FG3nFvcwbdAEju+e60LU2w5/8I4Q8cCQpjnL+pBUNxxAGknhI+TqENAX2XZz0F2nEN120IoxKwcIs4S9uBznv5ovinVizUcRhD6RSv/dSMnb7bJvvkYX2is2FAwX6hycMOZ9lfhk4H1j0/RnbC4PuHheVESPgn2QMm/B1N/bNaSySH2iAR5QRjnZgq9BUuqj6OeI/fph0xqy7VBUuuLubqkZr3zyUJ394jQYlhBsek9Xu/JCvYXsF80etOWW4QzNBWovEhc8+pvz8fJA2VTCao7upivWaFxy6bWhuGzRD8RPz8ptxp3CW+y4zfJPlqCm0uo9ainU+QIfC3FbvtOQU85K8u0nzwZGOMTaPNfYS7/NbwJzJ3lCE6oGgTvJwGIWfPHUrhHp2AjSHnR95O1OZamlo8xMLqGLPQszFZv9nrlKoMnAdl5LYBZ7IP7cCRxlBdAOsvFuk4vMriYQ2R9XJL+vEkRh6eKWoJZz5DDEPB7e6i69M2A2c86YGALQaTgc/KCNv624/3laPMamJwgPCWqKv7FTdrLorTSmf+TKsrQ4QjHJamNvP13Ja+jLCEbsp7KPI5bVz6wSZSt703Wuk2ZspuczUiNEdVQAiVhOnTqTVsaVcer5VmM+G9Bj4MtOP1/WGnX1sCCv/tmlrhJOkggyqPMICeInBsiDa1z7TqXNxMtt2aUzB6v/rH3vs4QA3Y2xQzCCTt+sLUmMI/1QoTyvQFjofSxa7tEPRLPc7nbaXsZOAr5YLdcszmSzGiWhPYHvqh1wtx9UGp63+gSaTOhT2dLzwKr1QpKQI2g7jGNfZC6WHpkIRnXNUnR+Xx6R3iNVn7xc+hJ78ybAsLCSs/2r2By9lKw9Zepei2K0VBKyr8qfhJdnHqTLVqVtF2zLMNNEoQiGkotEyTFd1iGKt3Xi2K2eX1gEliEcjl5So1D7Yb2KpxkXoH9nM41RPZ39C0t9LYdqSfXvEDMs6N3QiemnwSnVGNDqCg+/oYBi1NTnCUEL0Tb2eoS80khxgvKo56CbGqDpwJeC3JO2bxqvD0FbUX195AE6pH0dYSYXRs3dk4fDJ9yvhG3CitU28Zqs8odYxf1l7pxaYCQV7gCTdboJw82sDR8Ize1zWZh4eN18mZjk7ywrAZ7NpDEyTGbkSI7DfENaKqqZxKfn+K0zPTga2UIsP9UW0gldGBj8UzRVeduvGWW1cGU2dNaiQEhCBQM8gTbK+NWYGTXzYgYMr+qeGZePt0rBBa1EBOeSL1CA1G93ytE5ci/q/0rS4eZ2OOUFHwVa8fhHlcWCwEpNic8M7o325C/MbJ1Z6uPICKSOPH0U8cDiBUDOW9FhZlvr+UlE+OPGWSAh7sYSK2vqhfQLbD7WIIdUd2yWAA5bDbyYM2vBL7iZwO4VsFANlpERTQPJH1akXoG9g0SnXkYrI70v64gf1dfioRPlJRXT8DdLX0A2ASv4VFWpkc0ZcdhLZQ4emTG6NVR/JxjJy0nTbrsTWk8mCmnTGnniuIRUD3JQmMD1Ob8BwWau+Hl40fua3RuvDgo9PBgwNO3WkFxohXuP38Wip8+EX5kEfSqD7bcLuEEhV3J/YYUjnvWMFFY+X5IdvE9rWK2Lg0tr0kOEXBokIt2RA+4+A5pHjT9JpCuG9Ih3EPK6mgqdyX3BayIVIy1ydiFbxfSNOAn/wH8ElLwjR6KoTviahG23ffjeXNyAhKaWAxjqHN7zccEOHccfBN+Ci7yjOjFz+1Eqev3vUXlnUn2O5ooqyH1buzfo/1oyC0mLwjKWnSxF801pzZ+ARjW9tq/zuZ41wWJG2c4c2N73HHSFUmcHbFSgV4ZYYuPKP4UjeuGCnJR0uSjkL/8RM9OQtPkFF1XQ8O37RaJErPpncuxzr6c3dbNyj3bXLBS42ZpDym39r3AqFiGn+76MilRaaW29mRHHcf1JUARAUvrBSYcWb6j3tVOWHf8dajk9hu9KKHzGdQBZNfQ7y63Ayy9NmpaeCLCTzJv3xEFNNEynblkkLOm95Vlyu3pkqDT+RNx+Bzg7+Pt7q2YEMHVaX2A7Ww2PscuR6A4Ol2iSK5hGGKtoTauXFT7jRoAg47wKvagAAAB9hi9RvG5RGCCAE6bgfesPL30hc6yivnIc3qx0yRvNy4LtOjm6FeZel6pBxUnyt7RpcuUYmke6C0xuT0Pg2e5PuGeKAV/ycZeXrSdoOGEH2PlKU472bY/vNNtFpSMvcZfZMG3/SstSpTc9rC/NVwQAC+l/K0UfcsZzeLGpnQR4wRaTYMC8JyIgm+V7rGcTd69IVQfVVW/GOYFvRMmPthv5vSlqXbaYEsGSQBQlwbPElM5PNCcTfBafVVzDoEj+nvvGVLPBqPvJDd2reK093E24Zmz/k1dNFSZImjhwfE6z7KAsrrgBzcrwayb3/3NKuKspm0J+TgxEiyH/LQTNAKU1CnJ9zEbDOHjYH5RI4J5TEayq4TNl/7YQdFPIKf11miE2E8lFNUqHxQyemR0U2f+z6xLpyC+oUjOsWZto/rCJKYOpetmGgT+G+wxTwYDaONmfSc83PxZh5pc3vSrVLQwJL7Zbyz2Gko5Dtads26/Kpyalb/yi1/Vt33rT583sn2LuYpamZ3jQwb85cPASND/5c2Hiuq2qFlcongfF9YKErxk9yFYzxvit7nli430nDRLznzU2YMet1cwDT1rgHkgf/T2ZYGkONG/ZaVGh0jGUFl+XRcrkdLCkyMj7ruPG7gcLh8SZxTWwxrrM5A8PIUVKe3IEijfLdorNilb1iKCM6uORcjtXhA8AIESDhZ7ZDmIuC0NtEbydW4OPQF5EPBbpyY3Dyw/Eg5W72/rZBux/MNsD/Om+/qkdsZDn/0t3nKr06JfX8NxJjobZskb830aaQYldbQ8sP2AbKPAcHpbfVEMYfMTvCcf7MFp92pscdTMEmgBaNeGUnbB/UUKxH/qo8Er9Q2oYkseP4ew504mLT2m3pJP8iV29QsF2GTPCAoXvelhLMJ2foH3vT2BJpQCFpJQEBtqOhs4JdX1Nxr1RLHFLLLtqSMGvFFgAGV6TK2WXm3JczNG4c4gbkfVOJyDa8OncU69707mmJ4dXGCTeWQC5BGCDd6WMRZfTpNIUGK0xS9lTsevKfViEKRtYwWejeNqKHzZfaKsGlNqP8SEc/WrxUG5csq9j3Jn5pEW8AFvQKYgihCbLZhe72ruc6bJigxCDms8moQ+yeXKZ90t9Oa5lMKUaZLChQFSkGmCoySdGLdZ2lUqCP8s70yw8IUjLSQnVSChgGCyHXiNcLx5/IAO/dlmqFpYaUwhs4l2pcpQIilwAtVwPkQqnqRYRu5bDfyWE0g/wC2jf6RLj7DsZzTlwADtWfXVpxNCupVnRaJyFlypssgqOgiRiijU67EJNxLpFYbbOwOmzQvVHchgA/MEUCTnYDiZAB4LWDWYI56yIktS1/C9U7s7cZWO2JzBLghcwVLmKDIXOjdMT6s/+ZTP0E/OAqE0AxPyMMyJ2JcxSXn63fueMfr1fy6oyeneLZbGQp9gRpI4gTOWJLZZn+ybo/8vJWMqgxrV+uY9f8qwaElSKTtT4xhVESF5YvP/xXBzCaHgFtohJN+eXfhcYX3sAmx3W57cVx1dvHHjTe5T1P7CN9MpzMWL3ieX6aAQxodyFq6EuEB4YSzK+BnKt8SX5xWuuHBXaSg4J0u1w9Umyl02ghh5wUV+/P+Oz3QDVw8lWRdNj376LALkEsEmV+m5OR+pn1ve1o5nzNCXVMl5hEJBTVwtjZSqXS9q+dMjFHNeiKcjzNzC0xqrWAEK2Gefgc73zzJ6O6OcYoPw+JgtvFJGT5KM7Fr/OoGceq5YLFyOlhVtQUN4J0JlbchZDppu7tVpkMkfrEuKV2S7e9b+ZX5ODSHWjf9OurYcmML3nUxhWl+Dri9OU5fAk/+EFDGr3T6RMrxrkz+GNK4uYcQprico8YdwujeYOLHtkDLugjXQXPnvxP36EoEExuybszgs2yhEEkNml+EwhXRJFelAppS+4pFs2CV9J3IjcCOYNiWRA3a/JWmKVvGBspj/Mll3T8wUFblxXwfcYdAWB/NM1aRAvvsePvwsyCcRBG6U/AF2LQr+rHCCRawQUV/4V0ehd6FBp7lQj3YAg5oDXLQeiKBANyZgsh+q8yjQ3bQNk0nSPpXDablmLv0ZgtJF2ywvLKOdFyqySNzjx7ZOInsBjxpZ2KOJPCYTVNyHS4HRIvie98az4lAvqfK9Rw4VTzzi8IhwQSUCDWY/eKhB3Gt9Aq9rgTzKnazWeO/5esLskuY6owT8iphAXTlYVBwI+Q6VckiejpdQivHw9LBKOT4vdakby6tDEaQEs1A2+Rlgi2iZZCjgAREuwt2bgfLPE1fLlmwgHhREswRE1ida+11TnxsqJnzS4c6BGxOngC/1R2F7HrBw1SnoECG6CFE1V6eB6vRJb/ICqiXT6FSTDQ67gEMOs8v0qf/PBNoNuj7nFujXfzGuxcadoTmjUz7QpbFeTPRNYAU95yujpYxdIszYk+alNVVip+uKmz4TMGaBMzuCRslbv8tXqxsmHHsBBlfJdtEYOtLy4+6bUF1GlHuLFMPgCldxJ6eL94+yPi7y+tEmvQmhesTgmz1LWkajyCrY+//5T2u7MI6YrI7GapbkaFJFaraGgLWMGyh2oAool3FMEPWfyE9ZDfhLLngPBJ7Dy9zz2mhBJ3d5WwoF2x4jmY1pkCVSms4t4nDVg63+sFIUWXODdgB5NLR6m6kcGLqGoIUHbEXAPLCMradrZ8UBiseaxUPKW5RKK9ltNZF+3UqPDYovOLoXWp2tee+JMEg0rgNL2AJZVt6LOUSYAX2IweOmboebdzGNlhF2AZdRf8pC1PPN53QPkXtWVzTsSxPC+1CUp669F1e3LWo/bI0F+B/7DGP+kR+Yeu+AqmAdN3ng9NNUQsUTkeDBD2xNJGi9w+yOLeM8CACjYWH14xz0ajmpYYAiLe+Pj5+9dJ5LA5DxVYLdpiKaOcHVInSN/QO/fj70LIRkZcgYGSbK0k8tuSpw1vGqhtoks/KA82wV866zjAgTkUpPVZeh8zwvC2MJcVi4fMLumhGAWvVM6scgozYMJzCqAa9K3AAw3Ooy7sSHlKSwfL2iB96eUPMURUDTuooupJGJC1GngA0yvdY4e1PbRRirJ5obMsN1VFwa5SKGom7efByNVFakRoavUJEAT1lugqhSUDBTskdcS3hGpei9vG1imgxmqPDjONQ+2rYTMINg/4e3QyveJ6DterZkUowDKoWqiE5bFmF7A04ZvUNuiBQn+wtAAy+qKs6jokYNjoBL4Vyej53qaJZvdkBP9juERWq3Z60wGqt3Yvb6t9EUxnF8WkjFJuVDCrUSrlQYo5tDUaVhCaa0IMQBjjERBH11EfO1moMju4Py2maQMXDoofCZfTpOu1ttVCchykgOrEtGWt0zvNQaaynZW/c9Zbv74iOY+umIBBBoeZsA/F/cPd0750Nugo2u3FCr1XcPWZnzkUul2CE7jJA+hY4lRPg2CcnU62uXpGVvFIMdqXE6EQOEk1+5bhvxKTaGJq+psuCbzLAGMrrWw+P6FloN4yedNJnJFWQ9WoyDF/qutIogdf25WJHidiRizdBvrznTrvNRw/nTvoBkj9fu1VSoshemgp1keTYw2xs8ggycmwKO3FFAnJIcsg1EI0dWjoCb/3/8Wpcs9t+x5IEjP93BQEY8PrnHihBK/sB8Ij1pOKipLcsWigdZyS3PVU9BoElzi1ekyhrVzn/fxfBVwbvy1dYdAEbUQAsJmLfk07/rXz+ENswm//XgXF0pAyY6zTekAXsuqBukI7BwEXb9itCTS3GHHsdxeJvAjrtL2CndMHp98XMXKp1sBj1RETMyJQTzt+mNXRJ727hKAMperwBhE9XAbIN8wnkSfz380ap1+vCg5xOa9yh3RbJU9na47L+jCviXUxYS4cKddDDmYyJ+KmOWneFRg84oRCmVtYg3bP5OA0z/LZJEugG7UJfPMxfmIgHmmnws5oMGyByan4SD6+uSa62RyU2XtcRfXSoBxFXGp6odYKVJO7h2g541XB0UBGjEa7Yf+4GqQP2oDHLsuAHG20wATKKLESGqp3qdzj3XOOlvUV3x3Gj1MrEOje9af5fUyTosxmsTm9UBIE4G/9dKYSZn0lVgE+oEFsm9UH3mVd5JaGbuuoZWn3HosVFoLQ92ZjbF9E912rcTFNmbIucjIjrpJhV7dvQUq2ANGAc2VD2vEv2VDKteIRi+/MOrkw2bTsL+hd98QuCk1IjFKmZ72GmFu3+zLVha13gOm7JTP8BaEj/1rPujCv9qwcMcMTGOEDxAAN3HgFoKsx7H0EOAMwotke/wQ8Yx/ONgk6/ItvnLC09vjM2lWS8m8Ns4gsXqH1aKt8yCOyCoQ8X43972C8srND0+0iNmUZXQ07PG93i4N1Mkgfz5C7RaYH8crfgVQw9Gh1dYyApWWNoVNx4EDhUtkQVQ5R9l1OHYOIfFaJkEFd8azEfIlyatVvDvxR2RBfREK0Pr05DeAjNJ6e5rSUYtS3i98Y3K0Dtz+6XKuNzOHvQ/5iBoHjRRywTZhGyyxsTYGKZmk0CvRpVs7VxnpdKuAFSzuapS84c/JDYfWQcAJvai0ycqkrWy+kstnpcbNWQlTLtENk91Vpk7wpraFcixxxWUolSvqGP/sOvB2/Zd7XCPYKntxxaxKBoDXpAiFRyQUTzM4lSW4b+8xHF5umbb188YpnxFEoQ66VZ7jx8v8OGW2N4waGI6QPxLKXzv+KnOZWT/X2j3Pbpwqt/iFr55SktWPdV2DJ6TiAxRKGXP0yTU2rB6qvNS7D9jG5Wa80lU7kpFW4cklsJPRCB8dif07ASh+8r++GIWNGOMs4mX3mcZXI3bgNiQMHhaXPaAPohmLsrcnVNupnY6d+2vSt0AmK1PiKfHCBtLFybfklOxkRbE1dHCeT2HTvR607TsFbsCzKnOtNsEzJTAnrxVgw2WlWBwdV6ULxusmoHMH+mrd2p9Qna+yjQs2aFaf/ZZEQrE1ZYUc+kodKEDBoa/u+1kzUQSN+sIhrMv9w0Smjutey/E2mgqJ3zrVTtEVqjFMuhpCT/kfxACrMPYY1hCZbItJi8a2nGHGiPGYL+PzneGxryz9QOuCLDDkrlD51GtHr2nKMKuV7VhZs4O720FbxXyixZPpBi2xRVV9w6A/T+59mmYZZJMvOq5ZIhhgmBikptu0GmQVSmQ8S+zyJ8yx0K2WXmKcK8JLDQ5K2hef3Qz/d1n3rN4/809R+EZXeDvgY068BqtWg/edAdPaiXjaQHuSx01YyTfP0T9Hqir43A7NsyEQnCl6Tk3lEsqV3W/5LpIpMv1j/l2Mqej8CKOqPzjcnBPVrNIdj9upuNwSJVkERM6q2YeiG7JLqLce8K28x1b7KQHprEsDSwqAzzc4W26wrC1EaVUO3QwWW/lVa/oocWb/xbP5AZrVTBgKr7wWBMbN3DXGlfETszyhHCeBAh9C4NTwB9jC7d6nnsrredTYF+c+apUa9a+BSdYUZ+vwQ7OjETMjH1AaW5c/SCJl3TiK/f4CCl2ensDdbdmIgbTGT8+4F9ryH7vThTdA+1k70fh6UdaVXqD0gjkwhaoq6RRrN5lMJ6iFIAKi55wwd/onyn8Bpipyk811TPiWmBROtCWrczDRJdH+GU6VnJDFpOkedpw1SdH+mr+nKPuzHBRL6ZHmGggHQqt2DYVWMLRNP00ozpioGpFCEIYwA0Oqc1Q9jU3D2me/28tOxle+BtTq1q+IcYxvET7iU884W5aGV1pXYtaOI0Fu1sWgL50axXpvT+5/EPjYBwaBP9swuZhIHLDXUKkkdJa0p/L8itkmLFG8nyjifhvn8xxHJ54OdAu0BrIS1k9JojlvgvdgBYgOiqd2Hu3gdjbvZcw1JnpLXaVB957GPZN8G9qeqAR5vshpq299+VUdV7eHHGzmi01spo3pmSae6PVs5If3+/HXQJj+MTsjbq2JzVGpkw+L/IARkwiZg4wwLvw418XjLguj7PSgAOFKuUBWDKVGqolMpQGP0yylTPRntonfNjhP0lwNDyAOhwinqYUTD1jBUrWIgif5bbesFJ30z8tiSVb4qC+jJ+6qtAPnWPsdQAq7IO/OTbwJY2nqOWPbG2fxOg3v+DVfZAQ5Vl4yiBEKGfQmyMhmv0jUDmf+f6vgYEsPnV/uXcBhUA0F6eioga41RudvWX72AISMNlAwI/jABIlLbjYURnDSwwM6ppSDhMIAN0/Kc4dH+fRLcU+oCcUUS9avfPv07CfEleL4F5ukNMcxh892SqLGGFgTtwKZZpIV4lMLuG26CbgaRst+mDV6i69EVLXQk4qBxd1y45lG/Hhd8y38cYGFO6bXuXOyRA44TZym3cXI2z/3mC61t5o8u/WgpNDgT2p60wHUp3oFGDOTwZPVkGY+KdQenqhctTehwdXAhABsRN7QusgZzCQ7DwDNx/XWzy3gOuBKe3MeErI5ebPXsaeOzLqxfC7LiFvjxL/sR8wH6QA1LcCpVP7kvYSs2nA2jF4SPnktag0kalEBF/8AioVjfbcsWkaZGoeEPPeR7Hf7vRgcTW44toVYT+VnK4FUUeIzxfjIOLLR5AN/CJo2rSWLENrkJu5fLCbkx42ERxxWCVYuADTyDRZ+xlpNTp8MLUTCN+9HfwCZUEDu5ZcFr3KDD1qvl4ap9TdhSTY8L06xcPDIUIkQndawmXJdACj28STm3GMyWAWTRCktDXED4yaerK2gACECbujGr2Qtl9al+Tz9xMkaQcPo4/I090wXAGKm+k5Xpg+GiYBTI/EBwR90nb05K8tOTB7pSFdZSkNE0a2OzC+SUeVtKqZxU6S55hZNNhBwA1zLtGg9vP2BroDTbM3LKCRygh/mKrv5pqPbSoStdDEIk/GJ6mb6sm77d1YUocSExeaM4k3DlQ4q2Qx0JRPk566gPfXgSmBQdkt4L9siLZzYI0HSfWJLDsZwauTlMr3Pu7ygbBWPlruUSM9FLS1Qo6tooH+ariSLBOkHEx3FNQsJVMyreHVol1RPwAj1AUPPnuQXdgkOOBaKQbN5e27mz0ucXQNlgRIu0N7AndkmtJpshZyI+T6hl7C0/kmLHUYDEhQAK+Tx8YpFbZ6bsww5oqri80qmneiFkU6Xyacix1QLWYapvNWMdSHrWpU7xDOkGXCSFzuyyQmwHvzUbCpsCj46TFf1w0LjAADPGtZdQhrAd153HJq8FZayEZMqB7tZ2+A+8NiuJsd66dzSMuYbhPSwRXB43Dm/Uc10NJCi7MW0rvoL5Lu+azZ5dp26eLVHRfO5IWE28zfy6pqONKsy8nbWmcQO27J/n8rnLh5YiEue5lhqr5xV62GuYzob2HyFKP4o2NhqqLcxkPP6IX76hZSj9DSV8PmRoE+1O41Ail1I1l/7yk35kIL+yZYwqsgnPzoXmKxOlotCkN1raEejmcSCTIMoD3k3xvAAAAIfDByh3pdHA7+ifoI7sjGdrbSTKZHlnOtw3nn5AiTzmv/3kziPEnIBN58qTbOx7cseNPZ3uMgctUGdIJipRfaVWg/WhHaAdIBMSAFNKspMQv8z8n6c+r5VTcryzTUTfBEFCOVchSHuBKLN+0OxEAxvhh+hBa74V0Ho3W/SNArKXoLlfbX9tP7CLFYpHxdx/q36YPe9QXu2sD+ijTSpW6+V2Y8zUz1Tmx5M/z3VY7+dBA4IuAKVOdcJ5E9fAM/s43dyeyFGbfA9rY7HyRYSp7TyS2JQnjnv61ezty0BpP40uMF/kf4zepRAttdz/uX/4fxCRTDWqgcQPQmVdqDAOHq83yymRUejxSoYpe408LkGysFoYXYUbCdopSPEyCu4Dr88K7gLGWU2ZEQMFnnZI1hKvIsxE6d+rWvwyTGUIm/8YGyEvbCSBHknqmuK50BdX2H0nZs1oBRWlUfLvA5h1Lq7LzqKuUK+HGa/kO25v7BGE6SHNHdafWdPWs23rNKklrXsz0ZL9jr+LxJ2gezcYRZF8FVhVJcieTtd1HfBZjg42lhWerUJSfpxPSD0qXUuDn3zHjWCVk5E65Z92pz2ok9xu8q767xU2aG2xZFvcqW8v1qbb82s0VBfPJ7Z+yS9cI9PIOTW5ZwKsMqNQBW7FuGzEykYXMaEehjp4icfHrSGj5XJ595BjR9tjjbwelW3PAMw+zTYP5ncLRVsj70R3yXqCJlVSu6pMStTExt7u7rWRUUI2O8Jmlnio6cOVGpCz5BeLaQEhpaGaMTtTkBTjC+agYamfWquYRyQs5PEHcyt54+HCINC4NBroDPwzWhRTupgDBkJDTTH6mtpb/GSbLSy9hmj51ZcbWLSEmm3COl7bbAMVjRK57lSJmKynT5fGyjQNmfjkkXrnROMaR4tIGQxJfuf7gfFbyJ9r7D21WRXNc5VjfXu7V6SAhSGz+IoKaAx3m6qnvtS3bUXB+gsjldBcPITSBJLI6IxwjDNfqfjRIYwqePVl7+5j0DXB2ALtQF4vPDLT63esn0Fs3/6qyiuE5CpRinsftew0pm+rRK7omgxStgBBO98qqmNRlqcbup0c8IUHcdOAI0pyvhGrA09lvBNpn7S2X4Dl1E93HCgsoc4Y0L877r18c8MvgMsU56fsX1QYH94iAk363K1yLE6nL6XNTx08FlP3jww0hE8iUmsbiP4nObiG69zLZ7oN0rQgCHmvRHBDRMZzjCylVdyRQttHcwuyMK8rr3XYr7z9UeBmIJ/FzVf0tplLYj08zJiO9S2UT0qjBwm107yBK8TDTY6xI2CwbOC9IoE3Xv3QkpBjcDJeGQqijGA7lqM85B9sJs/MK3CS2YwPHbxgfremz4y9NBq2t9wY+Y3drLxrkq1CxkEPgGook/1oBuLeA83mBZ8HlnoseFhU/t7BBT8BE4E35ul3+rZ6lPKdIUfN8Cn/DJV5GGxQ2hG46lKBQXkgs1Mnd9LoYTY8OxKeaT3OKEiDjPM3rjX9Cz+GZNN6BTfxUXaDJW9m4pZb31gtaq8Yh9qrhLajWT2FA+w5+TSV3+W1UdjEC8+OZopM3l4qP8FrXpasX9+BZGbKPpqqv4r4/POEVgB2NWkioTAkJKU5riyN1/v4TPLoaKROQBAwA/rxwKksgyRIoRlmtKja58d8wFSsei4Fz5FpefJN1XTyoajYYImGssSAELJkjApoUcuBiVIMOTqWzLtZ8ZJC2d+Qn9CP0CsTySca8vddd0Ksv0WuUHMmv7DNJd5fed5W+gHN+Wiii3SQq1U+JolAqgKswn0Zb68DNjX4WUXxLRqr/o03+Lr1ZRSKmjNuJjyTz7XyOsZhzsm8nnK/MmD1//XCbx5G6qrXp42cb0WW0c0y//sPP5WtGtK/oXs451IxBA2+Om5/C5UQqLML2cnsG2bSrD23SQRCcA5eD91lgaRsQlYvvfNiBOfy0w5rQaSQxvnJPigpfvjb/vXQohwrhvEvMDbAWiuPMWlHee5sQ3VkAeuczOr9ehrcxABWHEM/J3QNaYEE5c2g/WlbGTeROuK91hHRTbcpeArgA/bqXw4zaCxYKz6BqV0Ja5cO5bMdBi1jHRtuP6YdhMNKpAEH5eXTqOrWYly4fbilutTWBSELOxR3I3sBMZ0vqOcyUE7xTZnnCQy8LELt7Izn2vTpEExzpFETk9KDGAkgP3u4MDIpWNeR7EKMPm9z9uHkPDFZnbVRgqiXSO9Uh7/LugbDiKrgQf4S2we+pwd1Hqx7oZEKdcayVhc5P9eFIxlUkTSAawb7RKROQtV/HH9w1DaLe24A/noxsdNye8x0GhBGEjPDtmdWe+L5A2DLXCNwTUIWfheFlQZaXztiEFkUQ4rZ/IB5gHoPzi6m/GUfk14pk992MfAz/f9+UD9nb7E6EblN9FRwcZ96soediEbslT4oJ8xVaxD43phx+PH6U9Ep2iafLYpSYPU59fF3rPnOeGXAEGw6gmkTKA0mFmZfHM6WeKuNerY7kgShP9alxzOjXzRY3tPrVgNRojxAhcWbeevYFEaEaCLVUFrxHjRrhUCJNq9WYjrMwTyXjVNY0s/6XuJhvwStsYT8WHIXGxDyGrOE9ug4xyumULrDiQ70HYVMAyK3HJmXnqL7Xz5umronqoW3e7m2qg+6TT/U8jP+buCitZGOL7SNtPEeT7YywaAmeGMkFNJ85VGXplTxoMBsxlaJPCYt2/nkJXY/Fpe/L87ANcA79cczXRDv87hG7DUmolWz7FOVfeaN8RkrzDsQK/D7uTy9RcVIdaRSFv1ud3XWb3EMogGJhFrldp4/cGQhPGAUYAMKMBZYf+2EiKi5Sw6cQk/Zxgm+qVtYXovL4xnyuevhGzlwYIEtWD974KeLYphaaSkSQm/Hr+ofvl3d7KfD7PVHJW14iq5Zn1yw17iKKRMwye5pu/82nZWbJTxYGzBeXRDOumUh14wyKqAxTAp+zUwOxUP6hmL30fWHdBwpXkIm1Kx8LywQzokvKhTCZ/51SxieZWhSeg7dUBF0K1yuuFApnj0W4M5OAs1tOr0P6V9f1dcerH8+7XUgxkltAQ2OFvr8R9BrWU9fD69Mw7V25/2MS4Dsf+0JL5cSJ9VqRIhqQBBnEeaEQBpffAycM3E9zRUk3gc9SZ3qirfcWhOlqlzRWB9D8jm+v4lAHqrnr43Tbffi874quMCdLgBavbcDaWRi4hGp+vQnir8c/Fb+CDo7Y1zUM79Bj+lTrRXnoULF+zW+ML8VlZXbSxNNfBpBHwIA14N8yBXCecAmCqNu/MVFjWVTqrXz9+jEiJzFY3f7CebCKyMHbQeECX3QyuG1WX2GIdw4HTSMdCKbPCX1ewd1IM+gSY1zr//Nb746Ma/YEieaAJheG5O+q9G8q8NXwthXclQXK/YJnK3N8L9a/wV5QWgxsxoJU90mOGonidMyqKxLMBbeTY0S4NNiiMzK7l235DR2iWfQBCSROYxldSzI4alyZbmKBAA1eoVIT9gTAc/8yqmAnSTfEXGeskTDD2rlK2cjNTcAVeWrq2Kw0VJITMiJp3xJ5TGYZCR79vPe02ntCkPVC2RHAM9gi5z/xY3XxlbgVDOL3XLqG8nWuWWgiC5RlBdeR3m9up0mp6m78Www9oe1yKhqWF89mafzQZr4C2++iUgrYZxEwQkvqtLz0CbQ8cYr1NsAGCaaX1gG5QyZHz/ZQxyNCOAo/f+Ku0dhz7z7jvYxBBh6gvvwijc0snukQx7Lx7RAbDX9LENfSMenpLy7KrGJau+8uDjxbztHVaiL1sFKNifQ+WnCnjgzyGwt6vm/PmbHOlIqxsMWai1F0CX55jUOemjPjGViALblATFo3HffXRjDFwe8TGN79HaVoLI7kNShLrrhbjh1waf4i+qLw5Roywj2vUjC+Ql4OVH97+62fcjoNnJeHNzXaY9bvRGMBfCeRGqVi/Tembd1Mbvx9KuyBnaDt62QLuSUkpa4aRbw+nUAMi5PBnipBUAeghALVcSwCIa8MN3Ra1B4DV5mtWn3S5iPKhBZN2qHjvNkFwrq0sfXIAAADPG20Dm8AYC9TtIgZlYb/jBmc3t0gBz2ry2M94d74cvgpq0lDWlyJ0InA6dlPA2k416CVoSmV4YvzcyYb4k3kyiPlV882N6YiG0/zY7jYZ7zMlv6fj0tGJxS/AUFMvcKY0XCgX8GPojWhWYb+Grn/V+CSCgmhvjZ8XbEicTzIw+IzcmWEgA++bSondl1HNd1POjjX9Kxv5V9V4YoOZOPMUSR0CkQMO87fOm1+ysOk53Z1F3uCwKJs1wnFW/jr2dLUT5LcACBctJ65NPfZKMR04dzknrznw8wSunotf/NDBCQbgCLQammg7Ei7fFWehM1pP3fq062oLFv+I4lguyrzMFZrHXDZY2k7WM1WauO8JDpfA1V/FKytZRkyOcVeBkW567peQXxTurDgYWXk8aqUACJ0FxmpCIsmT1x91RoOfyqT6WjJsxdSUZ1z4ybWAMXabRhoF/Y0vfOx3EAn2YmnjcnBig2HZO/AHGxVeH4HtX/XHekGvH9xvh26LvsIfX98b72D68sFzTCcMTqX/oN6qH4EV8MdwS2U0YYAaMsgKjmxcqoZHajHzkqPDk2vGtTbIZeaNVZXMtBc9LNdIdkCCUkTrt+xdDOdjuHy8UlVLo+XpLshmDrnyLDeAtlFMsAajD2o29VqE4LFc0OQ3ycP/qKl7GkHbVD+6oMv241L1pL+Z3diyyxnp+3IilvDcaCZchuH21RU/shOlwnYoZmAiT9XOk+issF94HnOvoMGYsCXXop97qvKc0s2iNu9pF88SxilwBO/nzUvmySUhRNRUM8iqStdBiLTjWR9YtivKR6qa7ITAiFDutZsIG3bgJTtuUXNBPuctpCAs/TrXsWASxLtegC+oT6TUWYpsPUozYigJ6O3cB9GFyYGbPNfplEv3IqndtUjnAT4XmntSjdar2rt+o9X5aima7HPwD+Vws6pouAkWOQPFBAhcLTRKlW5vxPIcWS+3tjYTACtsmK/u+wYeoXAbXomXB1XsPLk5jYtPDtKa8ywCGUhUFzK6W8jLK0685XHGNhB0Ca+/bId4SF3x75+Ql1Ai4ktS9ekBBxzr1Zs2jHtuexaKACt+0bVMcmwij6IhObLc7aNp69dYkjTRvOlEijLH1iemVRXCtL9qBkka0XmcezsZMKc2BUB5IEXhy/HD0gkQvIbJ6s/u3ed14vOzqOcCY5zcDTianZkteikGweg04My+k8Prf3T6+dW95gnFWXYSdSCWmi6rQNvz/5XHAni/+y7N48G11UqTRu4nfRWH80D9U/EUshBFuV//Dx2aGPIOLifmkR3CuKbb4zq8xhsrdOVY6dGjNBGtiqAYg9/gUguO50tg/mHoAlKuowTssZYlGx7xwue0Q0QDzslgobkcJg0Y7Jsr7AldXyQY2wAtchxFuzPnrHb1T26TZ3Hq91xgLP13Jyh5LSCIPJb1wHQBHntP4aXt2dGNYfK6M9C7l/yY1RfZNhFuH9m41F53OjT05I+Lolw7+ytXoLSN9GbIiLItGcgsY2lCDixKyYEFCQVfVD65C4Io6PzzuB0rtid9+YLndfgpOqcfiNvviAQLyxJrRP7Cx7kWlQvgaW8MVVe21MBVkNkxUMhj93Ayoxd89tEvXiMirm66KNg3Yd6Ukrng5aRDsqIwb0bNr/QodnW4WRjhvVliHy6xm25rMdWma00NA+Z/NJ+IQlWIOXdbIu7hI2OlxO8QPEIYTG9GEtYndt9mrgIDSq9P3n+myYRkdqhe1t49tR7SohpiIgfXTm5rVGAUHNA9H2uNAHsi59V1gfnwWcGJF2MeGMAeboCmBpGCnal/SZwH2RkgjvHUU8Rt9xj8IBxoEGar5+DthtIiSwdMd0aYHiu0X3Llx1NcVjAD4vNTsOir3jah5zc0ltervSvZ7AYjA1EjKRzrEZ9C20XRF8dTUI5t5TYO+a7ykMs0cg6iSqnR7nQJYl3mCQsDnG3WmRPwwsJn4Xx+vUZPkAzMo6XsOi8G5SvReCqzrOHI+aD8nQ/uPIlWjGRC8LAvkLuvH3A/+IgC5pxD+fr3eJBoFzw6t4DITqkm51A35DEps6LDNioGnsxrLy7Cjr/KeRJKIEbS37dc2YbWZrLnCpry7IBgnKglRjgy6YOGP39n79ePN07rirJX3acaSc+umEuiCve16IW1D+LAmXnvYGJXu49aZClaoxcZY88lib9P7qBgfrFVE5w/M5ND6Q2hRPgo8/QTjDjRQ9M8G+Z9SXyX+axXGnogVTgTLK9LCJSnuKkK+bDthTZN9/At4IGUv5E9tCrzEbOnzefkK7KXe4VTyZumvniMNDaPgmaS0PUJBRt/Bzs8jCyDApfpLPCFA8r+gkx92+aNiL2jUp1Tb3GDIISUcg2kE/kRkGKpF9G6Az87QjedjunRi7RIHvo04hSxgV5oUpyGTjNlQq5XQIKhXqcy8npnTKOIkbzFdQYtSxbq5UCBMmp78lOvaV3U39iqrQ04GD/CoTf0XbmESnmj350fsA//Di/I5p5GN61u8dGYmhiKvrMm6G3O1iOt9eII+MtbQnjHpk7wkgGYmIADScMTJbEhlVnEwGjQ8XViMS89u0mp4OSx8j8cfdwn0nAwZGUzylQmpbgvfrKJkkWMpmG9qGDggVP0sNBsRyvnRlu9PdeDtkLRjhG36rHlWCZxl17UxSC7Or/Ur6mGfL+eHYi/e0UEu5CuYWlXEoP4o6BdhBFVaTwwneodpcCVlcBJXUPhu0mWcPaosXY57dGcOiTi+urROvVTZavEOXDrK3JZgaLnHGueSu1dye2a+jRvNu9+3F7EPicizqaK8kpwjSBcY07yqrkkgRY1rCsdWOzM2iMxZom4Tt48IvRvSFKZNudeCCOPAhvXqnm6eD5OqN+O85JIVq96XPYqtpzR75Vy0xMThxzwkVwZvsSGm9OWHyAeESLibdcCBsT0YucFA60bg+U3xh4HW5ZPhsTB4hBsnOlQX5vHHyqqj+BEpoyHMJgQd50lspADZRFB4dK5JdD7SPfnNpuc6D90a7rkf79mPSEQUC1i/3KzMuuYrcXNPcH44u5CgqMNvZlNRYFufSvxJriegjuPyDMGAcFG9lzxualsxTI9X/sFzML9FiZN+2R/1YEwUoegZq0cmRFL8IJRyU5saP7bzBU8EDLqpKgHeZTFVIfVr312LtYBGxCXYzZD0MVbsRcx5TliNhVb0QLiJOAJ7GkJnf74eev8Saf+Nva0UA/qV8+kZi3lZ8UgyRpZPII+z32CrPGrZ+mXN9aRhsI+UpnBWH3FLBSj+muTkBXzevc6QsLaZD/wyXZyVHY/s2u59SyKr0sw2tXM+7adPD9pEc10Uh/V9Qpr9t+VDr7xOxIo3lEhgtfQGCGXSyiPB/kEz1vg5UGz54ZbZw5HT6DLE3xe92cnKzXklqWhaCS1TNVXHBkQI/BR+bBT6hd67fQJlmwEj9ctDSI6SovLtoXpDJCqlznvhDK5SR0KI/QnfuFAlpZrdVKdQWYL1s1ueJehEoAW16nY6QF3Y2SboAdGs9vZCU0CgP3B6+S+ZuRiEADet2j08MePafAbolbd9+ukRBfmieg001VXe2AGNqZu4hOWmnr7x2Z456vzuIALk3bU7+EpfjvyHmcd9LJ1fplNdYqa3YIRumKebqm/vHtJ5sk4EPZYAqUg1ZyOy3WSc4Va7gQJo/hyDOgnu+13Du+GpExZAP3p/wtsqtJ8xd+6rbW76klrg1fRdTLhJ3AZUEdYPACESt+hblK4+RmQ8/mSiuszAcJpPfV1GfJtdWUhp6WZ5H71dhs3Q8xcR5otir5Rt1dyIokGfLfmPcCagjntbUQ5p1pVd21N+xol5FItscbdM6S55D1zY0lAtDWFqZRFxZc4Hj89yWekSo+ZRUzc3j41yVcpPP2oiARJexXRrpL4Q+R7dsfJS5MiLy5Xog0RNV+0ek1qKPDqgNQw1dgkysZiPPSWIzJTv8UU4D5WBikFtPqUvce16c7d37+HZg3lJC+jwp4ek2sVzrecrpHBIi68RIWx531BTJybFOTgZ/u5HC3/HS96P3hWXVbJZpfUtR5vftXR63cVv7XWQGtBZlLpV31VsQOgUogY4Rtucj0dsuSgL7VbDJcwjs7tAijuIf62EZ0UYAaCB9Ks0pIiR2coavF6yN0ghmCoIVH7Y/YDvjQGZ6v8QqgwH74ftDuijqwo5Ux303INAn4VK6aPb4qV90/M3r4q3AAAm+UXBiF5Ipl0DfShzTT8QSyPSwonAVwvI9+QRDFFozjBM59RZP624TCL9yOCbVsGKYOr7hkt2M6ej5htCm5qrf9PjcjOXWD9JMEmZo5Vjjyef+CCDRU3jRjccVMycbCJ2JVtc/kAkvOL9ea+FrcONlCc2plA5SRrN/ubo9z4Po367ad9yQO+TSgjc6Dj3hVM82V68HxMMQcfost48OppdfwPvjqPUDskMpSkoy4QgaW82r/hw6lbI0yIhY9w8Fx7n4LbjPZBrMHL0e6SGyaPECRsB9eImHfb9yWpBoPofoVHD7X1he4kxFgr4d+1VpsHStUxsxsmLlOvt2hLiFoWglbHoA6GaeVAvpm7h4/wub+w0kug8JWWH/d/QANk3g2++UmFE6zg66XLab16BpbZBO+zOPiMtH2ZLr/k3W4NiRR/KO8uKtQg58lMueTXcXhLfS4wzo5+ciQQLWRJTLjuaFU17ojNpY5am6QB+hGm9QXK4qxn+QPnBuTMyswprbknRACWvr1XBSf70xNG3cIHZulHN1L4FdzSql4Yc2B8TXACNmUmvA4DuQ5Y+W7BA9RMo0fgc+qTaagflwwbWPzBTaXA4DxeA+6kfGGPjhSJAFeHUYELygi9PTy8u6MI/QYDRvWicaqB3tSP4KvN2tS3bTyS1Xvp3AauypSJkk0pLO0dIVEXSGx7OAbyf54RuP6amsniKo/NUREgD5Q/0WPiJXVrjj08y6pgMz4JGaVrX3cEuS2h7KrYEiEehUBjk0nVB3I6DKRsVHTQrv/jIH8xdERdJu3Dstn1RWCM2+ZwwBc7FG8F8vAKC2EGuAUEJuTH0qNDqiHxPhgmagbnk21eOLZquglQGFem2xLCUfSFP4qe8S8cogn9bxhFZeC8M2uQyWuvuidwwyXP0NF6LB5htDKDafqzYnDVIkGj1A4lV1v8x+tSJfK3uwXHGu+4YitYFUbojXc1SYE5lIV56aeFsINa7QNk/MDCKLWxZvKWnuqtRWQesfsCbyafouOUixRKW/UtK8p4vD920jIC4ZbkzZl08lnnGCw6S2C5rdWjd4TUapEQmyfkw1vCFIhtd639vCuzE5UERIDaGAlbD0+dEHT6SPvZb87G88e7ux2/wUtvQP357i8d7eK8EpMkuZmfu/chm/f8AwYbrBoJB5naN0fUIzyhu5W9g+im6UEMRBN8O4Lk3iIHGKOGtKvJH4QJeoVLsAOg8e4/aa7ab7DCP+xuCiNL2zEqkqkhKYGuc284Z2tReZo5WQhSLR8tbAxyqyQsUYwEyTm/7X6e35uRwl5L5zNXpKfXvNZfIdXmsc8qHp7u/Uu+0I8qGfRXgLewszwpqeGtwxlP5cikVFiDpOSAg0WAcFKJ5EIXkMXWzlJLSmlOLAYnvDpu/MPM+/nGa382IDJRM6j8cUPvCvPT5+jJjkn8W6C+pN/IfYsgve8Sdb+6nCjKp40M/SkMOssFhVTedMHgM0D+ODu24lqa4gd8Ow1/UU9+3BQWSCun3oVkGTpU6l+qkjyubF1H2/jrzRXCrc/o0RGGNlns0Zm8PGfiyuiNJSx9zJafuRKDZF1UWHGluxYm6CAVBAPBqkqnNdVAstOFN8I7PntRVcLEpPf1niWazWuf5u06rhLGdmGUHLno06Lplp97UPYvTWTDqrvNf1rikRQvDeAOO+g7E9Zen14JTsR/xTNdeipKgj3iTA5Mc+6Y7lpsLcU1JBiDSI8baXuOqge5NJc3lOHHen1LL4eMxbC9MdFzWQJeJFFTkOJRWY7mLrzZPTMlZoWnVveT6jHHe34ae7fGVy8JSAM41C/Z5EQohWCNcgZ3R+RLJffQJjVA/zs2KRG1BLKCC2P2LgpC1iXLOI7D0FafNDc7Z28/RbVE/dyO113WIuh5zn4mAsEYXjGzwaUGrPsCD7/tAIGepXJI86Y14jw0K31Kv1TQ8a8nL/7jSasLMDxLT/meyInZE4/43ym3ANAKQfqVkj/Yy0SdplmPkI5qhReKktGYcQAGJhQ4HkR7PKWVS56UY2orfwLJFi6C2fHbpNUMUB9beS0Ypn0LUDfvzxGlvzb3A7BxjxUzJ9RdUC7XopO1w2fg4tzACu4vIMZOm+xXYM1y8uICmH6isI/BhpHlti6PgKuj6AyjdVnp5kL0xYoVFTw1O3oTU5jygJ5rGdqq/HIIpw7KoS6Mty7BkrnTShUn3dZxc/SbJeQNyMmZlDOsFo9U9GmLORUUNYU7Z09bB/WmYAvV0HZ2+zRJH6rmbQVNWeXDwhOwKUfIPV/6uGaw4+UtUMYusHIVLaMg68rgrArIdbmSz4JcmyVJPkHQEFpSQMALMUiILY4GwyqiADslbFvV2pY7T6kAl4g/NyapcIEVLH6rOJt5SG60QAzfIU2qGJAKCMWrLfIfNhh/ENxNJjIDzuc260JKfjo0uLdRHYRTPPYmco+Mug2KpHsYydOhfdhfqSG1py/nth+9rC0SLuFjQYNWRjJXNi5RUqZ3nWKQADmf4wkY/WW23IdFdj8YLOjXfGYl77vAFLKEkIa/IGGKiZOqVBPNXSXcFeHZuIeceAQpcIweZSXu4oXKhB86vNUqJy91bFBI/2rNF6VsAnQn//Fp5HJt9/wLtbaG7dcfnEOoFhr21nxbS9IOe5gz+ozWjYBfrdu6GQOPo8qvBS32/zno8syTa3t9+mmM6da7YyaWSTToO2L29KQ9A++YLlTBELXkP8AV0nhYK+wdo1rYJ1b9TNkf3GqTbLGSBASZDDlCB51aw6uh9WczHpysBSbe/+tcn/vEj6uvSRgTdWq+Nasx0f5p8dEEbUiRMN3QSr5THhuQaTLgCaVvhJRtNYxbziC7QqIaHI28cSNcMrgVLwhQnwO1LQ31lI4S/Wg/vXrnLG1r95zzgiLJe8OJxr3VCfz/8qD1+eA2Fljfjh3gYG5tk6p0PaLRm2YC84ccFtTv4OANB6LnLDZ7XFec/HBuizWno+steDOLcuCEmZmxAObBjk6kd0wSOHwgmtFBHoN2zQ4hyH3JvpJNvMYzMGrnwWXc6v6CisTn5hnQmOTPqO7lS76HETiX8s9G0ut+xJ3aw0hqnAz9Qa3DtW8Mk+RHTR4hFGClzHJHDixyjtkxCMdVFa8T+5SVraCi1dv6skTNpce388Dl1mOuaFKFioiIPFC8YkqUlyMSd3Wfth3JSCboNGQZlG4UdjOVGoF5NEb6ve16qYkTl1C7N9qD0BnSuSPaUkWceX4NRrCbKZZfRyCKYnIF117L/s2mimyOVNbmLnD/KH4PoqgQRsegMJQKdkN3rQ1U3DLlF6z4EmPGICEh6ushsEASwjHCdhUw41Jez8c5kSGx+yDJjIuW7wEvu3/YqHpA8b3IiGSYNcu/JfZiLX8XDANchXitztJEanKq6tlM9q1UGVxTpbb7/5Ksw1LhtCYKDQ9GubrMboRD1TavjQ/VmOYfsNnT6pCpP0kxuZ4ZlP/FmugxEojxJ7mIxORc+BiPaBWDnZqB3ihRgSp1J67RXKw+9NyIyXyR1Odl1VWT/BeyQohmHUj4R85YlU3MV3ItiekXnLrMjLcOE0tnGcCJGjolUNEbjhZtwWav2pUkYWmxipaiqelH5pCWNiDoqqQCMLw5eXjKvY02ITVWk7TmAcB5g5+biOS1V8Tg6YBnySW6vnKTnI/DAPuM/22NdoT/eEzWSIXhg4y6/G7H40cUXnO8EVu3+O6LCefAKF3jbA0hWtLAwbUnDtHwpSHCLWVC3I0kmLq/EJ+K6SJxlKmW2GiaXsouf7O87drt383TLXv7HIIFsu/awU6g2Bf6JjuguGUfiypn00lb7WQPF0QOeYjRfZK+7jXqCwvmRXBRx6DJSGbGiFyN0iRa4NCCa3iqtHZn6NYeHhzQLUv6hAruzwBrNl/5T4f0FZEBjSQt0ENGUwU88h+Y//lSTMi6OKuZJuuNRGv1wmystyRHfMGMDSYIP1q6dEb6E73wZHAuKAvPJ9IdgUWnKCHn9OdG6EsvGIK+Qx2j1b2YDXiY5Iqi7DHmbbaCh3BuZdDd+mJnQWMCsATPz8X1XqAp1RkUo1f3KKwIZOaKbHqPlE3pfIp8WyNi+jksEnaBkT3/9X6VJ5amJXXWzCgN5a/wqXiLvdTceN2KGmuu00LWhco8Eg5XpED5Qu9fQT04Xx/EQduYAkl51ou/je9zBUQPZY33x3/d8/s8kYBUo9Dgo2XBG+rOefvHnTsPzXX1nAnc+u4k70bFTTbm/vJccurw3CYsAK2m3jcvS1J3riEYlbVBYmGLpZ8R2+sTMb7yD9AjQ1+WT/ANVXr2uka/IR6oZUUcu8K/i9kWFTZgkfl3ZvqGI8f8o31JlwGwr/zxreB5zaLppDKLIxsVrxxAM803cKtQLIL48hu56X0KPYoDqjV3U72Z5oWsErsPXv/a6hJDDAZ9In5WJLCrjqwk1katao6mAuL8TPV5XS00jiSDoyPe4IZOuoGMdU3gwr+p0xX2nuza1kdYrD6dWv6XdHF8hPUb0RBEieM4601mHfPR5DcixmziDNA9m3T7CwzHwONy9AkAGxn5MWt3WI7J23P2eo0WVU6SOh2trnwFGkdbRMVJjUDmDokqU+8GenTAcYqhwh0D3xv4XovAXjgXhuQcAZzorEmVPOv/NZQ/3nZSUmagL4P3FBx/glE+y0XUHaBHW2Zpcqpzy+wxS+fAam7LayljzsRN2qeYKE9Hx0R9lAc6TkWrFOFHc5Oqp6FTSo/xVU6x7giPUl9oefyDAcAlNpEYDlASNcwFSrkWmiMP4t0QdezzD6k5ai26mUmt/MZ/clwkPIx0Dcf6GeeTB0YLrWbfLfJQRTUXDzwxFqdoIXi3kBC/3fH1nJHwyAaz8KPQNxu6JlxfkNwRji3WL/uD8u0Je+ex2AOI/prPc9AHf7Er66d586ElSZZJ2XBzCzLYipfLm/wKIFnbZ2ppfmQBLU/zTEZDNtQIG+NOdL/+Ur/4yj+owiGL7BvuUOhDDvZhsMWBhvGva4bKtuAAAAANIJB2cUKqf4IZat15Gwh/l4+qWR2QVJ57oj+uYvlBtjVsrmWb8+cImZDe1+DWDjBClc5QCeeXCmt8NsEgOnM270fYjYKOacYsnJxKZlsKHvehRaoaKTThXWsOdtpHP4TXgXV9hE/iLymtPctJbCjhQ86714439CTb4U5UgEGsc5ATzsXIGar/VW0rPkgdd4PvWGmup4O6yWK7hp05QMm/CNv1DONrBPnywhbMRtLCnGzLKNbuBm7hLmu3xKqMKns9YmrppYih4PxCKwHBXwr/XL/V3xafMDlidWhgHTiQp2/Hbpmv7yw7C0LwiYRI0IN/H8Dh5Y1TdEgtmK/cKBKzRSCYacuYBbrQ3Og7/jePkYZf+fzrpZhsKD84K3u/RrDpbOZ1r8ds1RVspccmPMG9x1iSxjLYt+hulzmPyFUUD+D7tPCREBzdA8699XvKUshjgogI7LDTdZ6/OJFdH2N9Nf2WySz5B6cqC4K/xWRwb7rR26JiDHDiM3Rnt0VohxxjPGVo+eYGBt96Zeiz0VbUnRnmlLGD9ig8JTfG5L1fhEPGPUP41VX0Mug70Mjlw/TieNvTrgMWmqYle+dbeacccm5bI+/vi1r3BKoT0sElUJLMr5aPfU+8k1EoP3pX+27TGozg1WYuJ4O8ACwJagJYK8W4g5B+KxqR2QU3FgOs8Meq6w5RPqVRMJGmkbq2UtzhZTKmSo6SEBreimivIQmCHF7PHAKaM1UcI9ADXGUFTUXxYjNBJXlpLdPrLNuB/5azvLX3VuNjvKeZucfWfdcNjUkz+6U36W1xUqJT61AXdligEe5LuQB0JaTzKYEM6elvG/dttmUf8lo3Qr/rK2RC1Eqtg1V0RmyxLT+tTWYv2AKbEN4dGUKBF2AKRHC6oJWMDorMCaqpPo51nOdiDRSWVg6WkDdyMPbbwtIg4G9hQNaw0KXSppqNzbiYjNs4UrZ/Om1BsjOOfkwlvB3IllnsqdkD8M4t8MQY468pTEoH6NWaDfCHgomeBS3KO5kV6Rwgggnzyvbwseim2AHuRU7+2uGJMug1cINWitGoSIzm7slC3M9zgF720qX0lSn2C3GhN2FqpfyNfc8EMy98CKKSWRw955VW/mj49ySGkK1jAhYBYw4i6E7Ds4yda9bqbPCiRD5+fplegCa4uPJ0rgrudqYtCZTiyzAweXA0gBokTLd8YcY7Pt+GLGiSUZ+BlsrB0McBeJRqvBljUMz6kR6W2H3wYAYFWIEBGTLlleMQ6EHneKWTJ6jz3wKPLhEClwCKLqWcIyVbQVfi1gtjy4PWgdH8hHbUTNPJf7rmM/jAIae6dvRiYZvO8KTevX9jwuLcfssGdpdRUmttlXZXN8qr2hR4BPbN4rWC9naKiDowbO4ptade/z6Tpd8Fxi05G9EdDkNn/09bCIZ6JhYKkYxSLx4a9mHd6J7lcy5kF3rPRvaQdzSuE9E07qgoAXzeA+IixEfEJ1ApPvE0TbuUlrV2oOyaMVbAglRIQ5W0oVdsMV5mECHqH2eSTfa/D4bIvBD+C8O21oJX3UtwLMHJWQjcU+bkWnzG4LxExREB8AzxUD9BrIKgzozExKmKdfIon7WCnE7T95MrlWc5Rv4CpCAGkHp70iZGX8s0No2AyFIWie3oeiUtdnbGnnbOTAo1cHVm2dADYq/vCIEoqaJG5WDYxLuDDDwUxvQq3hgQBZsRmRmJ4Ki3CDEDDcShmEhgF6AGzn5LZNiUse9vZ8DBWDQiH78WJ66y3F3XS29zBlAzYTMkLXZ2yPYVKZWjipB8Ra0aUIwOlgSL/TyIdAA/9j5qsAAirp0mRYNQ3s9G10ay0AGQBhGh0QBSMRVbRw5qzeYwrGS9U+a5mMTT3Jsqjg2JcyfZxGL8OwJHfik8H5LdFJ1LUJQEu5kGqxxgYmQeqNmVa7EBrfjl0uT8AjcAi/QS+bbMSzRdYkHSuGklqxXOYrZTGOsYmv5yr8FBBVJvS4Zl9V0U/T+BufH7PcFuSk28zoh/6yDGw9Qce4rl5BKXzTJSldFgWfwzD1MJKB0Pji0nrCyZ5JvwCBvDqerp4dRxGEAA0eSbOm/Hi5TbFPL+bdMwoRF+ikD6fBJxF6Ai0slMe1SjzVO1suEkv4P0SDIRLwex/5IBhacObqi0dF0DieMv0EkM8nYi4pdn9I2kKXw2HeVPm3ATn9CVFFq9N0IbqeD8gOF7w5MYwPH7q9c3vSImzgsw5LZGTgTV7DBDC5Akm9vGARJFa3cT7M4Or4e5cHeDnNwLO7rFX2hi7FsgjXuCEn/l8prFWJ/UcycnFogiu/6Lx2ttveAA8XGeqJ4/jrDAtBcBm2sk2fgvce91M2tGruxkGNNm5LmA8yIqjUnvaYuxhaqkao3B/6SrTGBBZ2JY9EwXROVHkumwaAWV+qWg9YYZdW2u8CRG5Xo3jYq7OLlhSpXOsPos7UTq1lh/Forq09LV6hsrQoF+cV0Rkx05wRG4tRyq5Mv19k8gB/xn7sgrCTY+MaLAOHA8rR/IYyXuzl8FAU10F2lTRFbXWA+PwcOh/Tk01gE/ZWoQv8N0H7Pm6lGv/HynLWZ1MJ4kZjl2aFdKJZifFGCcoUh2QmI11f/fMaMLGRVhPQ8KYNoHEZk0RNSejSwz8IzEgkfE3Yq/Lv4/DDoq8yGt5PGX4aVWztIudTc17gT37YcNc2VkeQWjir58V7fjMaayqMYkSigwVr6khDpVWA3/2nNp0DwaJtajE2bLcZjYdBtcrJRJAtfMTgwHccRp82bsDIbJL6k5/Mxqmd+d+4KXRnLH8Fk8nOvTZwM8Kb+g7hSKhciudMa7fGgto2kkOvBZRNtRXX1QorL9auNUyFnetQLXuQ2CLzF/yOOC+YbD0cnFqNeeC6fXE54GhL+YN3unWITF/97+xp27+i3TwPctPjXahKlokYWRxANlhKMNS1vIL29p/X7GPC7lBXGa1Etzw7sQ7XZ2PFp1Ou29pEmTgV4LlAfmMa9MnvFrFtl4O3R0RSXKAEThEDE9XT78y8A7q6fCi3Bafg+pNrb4PnWoeB6HaPaSqWYAbY1gVqt3KZbdrYNGg0ksZ7FMrgZbUYqlKKohiE3PzuPqpwW4sNNH/4RoGq8VSjIbvwzGSCS+asu5Uesrw2ueBiU2jtTya/BMnIwhf34SArdn/cQTQ4HxE7YaDHhyE7pDIRL0ImZNVOa9QPTphHmtrDdpnj5CTFHbBrj417V4WkcBl7hvzs/Eb/K4l5hvAuWNHisVsdJz8PrVGUrmqoKpcpUwi8FT/guT+zeVRH43/99APDpB/vnhyWUKlZwL8L4/+0f0UijptU6aO27QwSNFDFLelIkt1ttTe29dJJg4rliGQXToMkmB2JRtTnCZ2zKNCXRXB0EHCkUvvhVi8727+g5lURzG+zGFS/toORkEPisynosjeJQ97Tvyq/JJ9OKxZGd4NZ2MRr3klOTapjNxRQNLb03WphC8z13l3OZbzC6z1te3ovmbbImPpb6P5ZHLYgacBm4yo76GGQsVteCBTOfDgrBgD6BwAAAczIXQ4rFJc4pO7ua1rQg78YxjzwUZPcRXNjkyWWl6P1mfg38JCx+JA6GWpBpc9i/h7qoSt0qLHkuG3xEQP6wZDsIUcGMGbtRsD4e4IkIGtCSCYhZmilBaCO8qgKqfk3kWNi3/9a1S0Ae/2RTsbcEyak0oj1P7MeZtTUeGcJ6Xqi8h649jTQW5XqTSxAa32YCsoSayfnyyDAZmLLQx7nA3m5ikItvc0oKrBrMq2cl/6OMOKRJ52dB0TID3Ri69IOnYO941lmOUrAZAf4sI4LHNPb3vcD/qegiYnKMFgCze2hB56pL/CCJuw/D9D4kCxcfYyVM4mGzSoZd/g3AoEWTRMe1iwvkXYh5myeLAJl8MgZTCnVfIbQvwtaCc5GMWDqK7+BbsSdPqT9VhvZxzGVcxv7JuNMM/853YAvRtsT735pqKbMfw0/5Xibo+BFaWBqBLppGtwVrftyJ8tSSXmE6K9VN/opV2IXQs+dluoNmN9zMPfy1m0td/P/tJwG1K4gTQI2tfim2F2w6DLMSaamfrGxLVLs3J0d5ry6EhQWSxf/LamCSyOPNID1AlJJ8MoufODbVVnDPYsTmcZQ9M4kxOpto8I5VfE6xggwqSJj9TDw/nwvyBaYpYJ1m6J3Bh/o2ZzvARtBnV+s9suElt3NmTtsJR5IwVahqPHPM6MsQFHgG+D6QE8U2fvsrK7q7Rogiwbl2bk3rsXg8cHPxiMSrRUHD1EFh3XhH1DXtIUmVhJEMLW1Tulo2iiyUpEGJG7oHRHKFSG4+flshksKD9ADUJRGMU2wz9NPhVyiWVWr/W3Z+HTefRmVqTlOBFbnc28jYboXRiJ3lmnjf5BqjWpcPtC30AP8EAzVy/ZBCpYkWps+Y+s7qr1RzMbYSgtIp7nE7fwqFwbZhQX1r1U3Lwim/JXRkSuNnqq/wHaDkH0c/EzRg1r9mbXmSzuizXWsMo0Zpgc1lczAaypFeU5YpmdY6fx/E9qvGgVPgvalyN1ZuuETT3OaqCqPSBsbfYoRZU2Ejy2Dw0tqRauGhJak6+IkK9AXNdUU7JjtCRO9u2SkHwJ05VWz1US7L7Ae52XkL2XOBTHgwco3weM5BmQBk7DYy+OkEP8mvadGcngChO9I5KaNpjI1Tx+iWLec0ksSj7xwEr51QvZ5vcD5AFymYYGMSJYAdDOiCBhFstLzxs7J5kftcANsIKGFY7/fGJsn79qGd17exCJ6jzdvc221edH3e2ZSzoZbOCCByr6SbuCQV5NtnCPshiygJ4kvhE2akQE8tU5dgBBHaqSRSxD/OjG3p3gPmjuP8lErfA2Ln/ScA7qA060o2iPuCiALeTHs7HBNkVj1HeYoqbCYdHGqqz+mM9VTvuqoiMaEJGUqPNrPOrUKiOVKjBAv+Cj3czdHmiYW/MREwyNMtYfuN/NiQp8GUIWQYRrgV9HWwkIkw2OpaJSkXxPDM+7RceiLbF2n2CtOHsHiQzcuzDm5XLB4WMrvjYRZndXFiIyYCCjyQ8Fni7yqEJ0bIAxuq9ELIyQGt3KmKT/Mlbw54TgsEKg1o1HllzYANCQmG8sx2YU5TcuGIwy2pBFqIj4e57GVXU+mel7k7VYDq8jV7T0hVzVVhRrhOVOz3kORs/o7mcypVP5NpHC87LxzSsuJVUn3AkIhP2BRdpZKzbgCRrSO+mED0hkWipa9AU837go1JrJ2935YOSiNNapaGvOBMztNp4oBMqPhVu6OPj5eZltAJh2zprv8rl0fSy4LDYSvWu5p2Nbyh9/+mBfdNfPj6r4XijmbF1xPyGB/TCz7bdKFaD7xGXfqULUmxzYaW8OZLCFNt3ANvcvGB8qVbrnTCgtO8MKaodzP1jndV4wV8Q6aSRLhrreZH+jihW7PNjeFmcCBM8CjmZl1nQmWsoYrFdlaeWku2kCIC0R9oMNoCYAN9mlFWisEn3qnzm/9QoJmxF9UTFxn3hDeMpfiRA6uSaHhb31PNzuPfld2GxclILjgozh7seB13HISDRPA83b10RnRoERidLiVfxQ6DKAaWbTz+T8esl7TJTNjsiDI7n9wfocwiiOKN9FEQ1PKOP2rpZPViB40rZxrQ3wom4M14JV8Gefcvq+l3oC8MUsikoZRLsYO6BqMh6bQV0ieJ+u8PvBUV7EQVn1fnrQmEp3hiTm8ErBktQUluyxJ7hCSK+/J97PJy98Yp2wZ57EP1dB3dqEMY/v8fd1qejDkzKZaknoo7Hmy8dbg6mNbuReBWGLS6h7k+8GZBy9txODpc5kKjOPw4JwwV0yHbCp89E8DwErryi5t0BIGgtgQWEGK76GT7Nq1CeYAX4zKoyTsdPzerIMI43/x2ifsS8NWTM5l9YKd9Zs1v/MezC1Nl5B8S4rnZb8+2o3uHOLyo+1fj9OeQkVSqZL0kUgQCHk1hMycpIgPi38R+ejCXZJsFV7Sw+kgQj0yAqQzkY9RU+4aSHd6s2vTQdW+DpHn/1G8YRZAgBrNE756brkRdtiKdiht+QRBCiwVtKsoeXuB8aCfb1jMY0IFhTKx8CgDS2f1iHFMVd3i2v/b+6UjlD0hASCDTpwgJ2e4lhcZUvXiHrq+fKR4r1lGHjc+W/AfjqQ+8CySuIaFfGz1cWrj+powSWstBMPuGWC6kfA3zaHEocYu0kk3mZDO8sYb990G25zZDNseBxpadqO4wxe8bc3CymSnb03Dhs3uSnp0vTJs2663t5HvtwOP12FjRTTUphl+mPP0MG5udAURufLhsoFstiNxuxktHjLfO9+AwMEN9SBVx1MLTfvOh0dtR4FDjfk/gw8+KFr29r/uEks/MQGQC+ykI6IZC0iZifOOFzB28b68UbYkzCkvTmivxP/h1Zb1jM1oCE/uc2LrBWBICN1MiKrqq4aDFbEx6JfoeUrScgnjJ34XuaorsUt6jpfY7gZ6jdIP2YIDhH1BTDeExn8ttqIgRlUFzeQi8tNjepFgUC6gacjY8g2lld2QRZJ/5PkQ4uDp8LjWEEmIkcrBnT6FaW91ONSecxXS5DHg9rqyryaZEVSAZTEU3HwaZdupy2fEX99vNxTny9qdlJTwhMrel8libzNvBapUfNpa+zCNzA4x9U1kbgOr1GW/MVvEA6SQbcqzyOkQrRbfCWABD/0ilXdUrwmnID8GD5X5qIXwMInmsYyWaAfn33T3/vDNckr96wcEAAUwY4WpW/vBHQA9rhCy8xzT8qsGRxbwGd8xqGNThpgb6KYwAAAAAA6K2FOkL0eQyuQEEuiBVKZufNcTwVPKMBuudg0tbk+ouKny+fGQVFUPOQR5ETAugtpRN/6jkPIlgMEa1xuaH4t7QTYuPFQk5EYzeqrZeJXElodD+RnHF6E4TxJ62uWbRgRmmyfqa2MjnGwtOUUVE0+J0IyFofmoVkIns+shBlMX0T9+8gUprjEugirSXkG42DXqTu2FbfOgBqmezbGVsitwAxuDXge83mAYB8l5Pe8sktZJWia+Cpe9bBbDkd/AIt02zntXT1uuAgShFLJFGhZGJ3JWt99KDxw++KcPTBXcGTmnATfoyINeUzA7h7DiEb2l6l5d7OH9T9zFRk4d5xOarQz0KgSBwqS9WGKmScjRAL2imf5UT1DbgmzTYu9lIt5I7CvOf9x8LXXxN7tyuLV4e9Q/if4w+9fkYA167XRx1u/jom9HkzNoomOKcePKyhg0VzkQgmmHXmg5TBFVmomeZUtkZ03OkbR+PWl4W1WZbhW7pHMKO7Bw2Q3QIZX2KaAZJy+D95cFRtrH0g8xaPSzzW5dyrLDwEUlClsZhov/AsbLvvTWbCq45Fb5pn6OCElMPKP9u1x27N3/jBFEZzIgEAE2O7+AtcIIKTtoubGWCDxBI3/NWS9tKN6O4tW39a4eGJL84khueRJ9Wx90+nx065heYBp6zaOy/vUIFWTe+JWeJdreT9XmREZOAJQ3GjyWwFYFsVFm8T0XJ2ZtjxoOfAN+71aa8Vo+hQev7jjBoD+6XdplsrOKzv/5Zt+5kj1EkAbZjNUNLeBKXxbZOdU25vqBCyZw56K4hErFoM+kP69QAX22+W2A3oPIQPiAFobdJDoe6EUi6f0uglJXPkM08ORL5x9v/1JXVnA2Fixm+0IoMD60Yt2fAuC7xGfYrSl/AgknW0I8SGogQ+0QeT1NHP37LZy8/Gzc/eP4eo6WNI6TNqy4uuKY43n3gNToyd9SJ2+bPK3AW6GZ1fiDDApRZCHNhTAUMvQC0ZaXu7x/ZiOgykFH4L7q3uSFaqZzw1Q9N6clyHgNQ4L6hlOwaoQvyQ6N2ExjW11YxawotWmVxukxrpRwgEo4n5l0ERBN00A/Im0V1fg+dG4bkmI0pcwaWzTCMNDlIf4GWp5zYZaNcFYdICNM0DNKciWiW59Okis31LbHpoMqEJR7BundBySBBkyTi/djqa4AO8lkqhG0AE7rQ5950I4R7S2JX8mIytXltT2093ozsMtZGefdfQpj+o/4WEk2aDATFM3i6KwaI2+jxDDkNlBFZLeK0Dl0SvUxYDPFCTJ0+IiKrg/SZzIEHNEtziBQ5t44UQw78cfNjyxREtIaIu7AxdKxqPmRk29phFpk7fWC+msqA6k8MV9HrTyZddi9F+3RKGgx9pptEWJUpJvBxt6D7T/SgSfNy7pGHLfz+cAeiNriUg3Y4lSfvBor1FeO7FoYmWiiCEtvJJjJOElg9zB2Vbi9vUS56jRnqN7xwc6ECmlKvETrVBNSn7ZXctw2LJkX4rIbyw37fDWGC1sEodq+Ghaw+BR7U8AUG1WWhVoXw0JfQXuT6JNZXjcX7KPQzqXYLOKNQTDQMkhawoDx/ls7Eb4bLt8T9jlaqCIo9OIVry3gJbCXHJ4qa+fg9cIEmCMpQz6v+PeEU4TOirVbihfefbYzxZv2FfqSlOUk+kP7ja0j5ifo6yuDYQb7XtxvEKEu5COJICiXmVaYpP9CyfxSM8/5DXM2WsKo02/w16wHjn4/kmoSckzzggqeNfYH22r6d0ZFVUENC5KIhL+BuNwjt5ZyHGOKtqRiW45Rd6+lII+OaRhGZcSUSCj+jmynaoZanzpPXjWZgkLdDAupDlEkRTGw35/m2S2BJ2KDzNvjk37iWnIB0z+z2p4Gi0iHjbM3msvFvj2vkn+d4STMT8FaEwMzwRd+jk2CQbC6E1qYzl/2D5UmRhhJEkhL7En26Uqblgt2msCgMe+u/9u6NFC7cCic+1mDYoSz3ZxIrI80S9Y34CiPynJqUauqsnwbLzzQumvMgLA0LnFsN+l8Ld2VQPDiFtWsQ6FWTKnxyQSddi1fPvRSXIBl61fYncIbK/AMTRHpPgfmFqh0oyHNXjMExqSSEX6ff7vDUL4XnwdPJQy7pQPZ58MT701KgUP06B/Y+54svTcpIOPVyICKFDfk6rhF5rvY58W9Mh6tfdwuWOE10QaGBxzjspdr1279Jif6zFwATdB8uPIqPM8PcH44WFrXNEPU5t3sziQdhGL/jH2/PYIQ7gOTwDr5RGnLI2UeHdzPsbhj209Jak9vCdNUDBc4EpI9AN4TFbzTr/s7RtQpI0lh7w51FE4Wo35otzE7T9FCi2PFzQcGYIa0434OuTLW3mrb8mcWryquJ8uu/HXg8xxsMnoTylV02YIX5a9riCL+VULCjmIetgEqIM613IBKmSCsY+C/S4Jr7IOaRG0HzypYKkNpH+FkQzF1JdeSxFNYGOiMKh2lI/1bSjeC0/Op5yU2bI4KdJN43RlZP31fTSsGqn4xZvy78tKunlTbbi1bAylqYSDF600/3QBiRTiWQB5IILMJxCCjRSXeAX8qRke8CqN27uG3MKbiWjeAAdF83JgoL1ZquYF3cTQcV99KERmF0XjAssasnlFmy2zh/SAnpEZdPhTbXo9lVY5dKKR75KjwX9hMoDVyMSXeYSDmWM8s8xwPqTrjRnwjoLJjAnkHU8G8ovUkDwn5MiFqpY017hsyK/UUXRGl+t4N1yIlfuGfSkiOd9EfSYhp5t67GpJMxXmrX3fBtLM+51M/khCRXePaosM+Rvv5J+CQcG8+zAQgXpN9tBUY5vqI1XvbgXt+COmfj62OXBABfaCd0x1l9CHI4KGu3P08jd5neR1Zz+tdee+2ZyXOTpt9BaYTpOQ8QSP94Ysu7dqOVbgXa31LRdaJdCObT+hQFTLbtQE9TuAA+tsvvbud5eEV44J5GOBNSg41YM8tJTSR0dINpOGEjBlx9c5oK22B3xhOWosmrNfmT+dtefYlMatx6aAm2VAe4bKTi30N305WM+kkYxmFaw8LqA+odG8yLUCmyieBgAQ0uTBeC3xssvxbnCa09NXidAyNtYTiMGxIqr+yuZFDgESb+Oquq3RFF0WCgAZz3ROoPMxeAkH9Uttte8S9eOSub+zsdPeDN62HweV9f5j1lU2wnBGfANOitCrthDaqpIuC20QlMR78I3ElLcjuA6hdS9uDduxYYdJBuowbZB2G7iNRKGuTABbFuovcmrFHIh5Dsy413XmrZkF1F/I2GCMd2xKUpcNkKdfH1TDJ2SJruZE1YkP06IpBa28w9Cwebajl0bGxTJ3+l/5FRCC3VSE0dg+rkF9pByl7vD6UNRqZQVwAf++Xxs0uNJcvp9vj9721//r0HmJpHsMAwTRybAoXrj03h5QEOXZPFZm+KZLr8GvZ8zMvl+cROd0i3HpINxpPE5xNrDqJUsgrUd4rdUdgDhmoPqq/Zy9e7cNtVv8sXCy5aD/+74nOazwb6xtAahYFgohePUSehIlxc2QUjM91G2h/jF1jw/5vlYp7FHzu1eTdh6ynASwgX+3fi3k0GNBvwBuy8zjVk05j+Az4Z1bVP7N4YgihfWfWLBpGeEvUQI1OkX11tCQotutbY6ERaGBfRxCu8EWHC3N0/b/VoxiyuiuRtiWAFaNmtR7Odfu3R1QHcOigpPQ68cu5RXOXprrO8FW9sZrFz9DD3XErJVYNdGEzhP2U6dgXpqQudrjx8Yx3Y8gp3gKDKSFG26c4DPTEYAppG16aSLYZZOZbdtWzg1tUymZrSMO/WkYdyegGNIV2xTGU+BJ2ogSl5CiPGMjhKFeadtnsV4mb87R7tPW2k2jb766aoeyrDNpC5G0pq3UinGTapffX7M/vTi5b0l9Q5yLi5NG59h5dG6T6vb0rPzhk0ZtsF/ZY5dRvuBsiXWiuYXkgtHyna7RZTud41xwcqHU46AKaxUgoq2lNsVrSfSXhW0OirfJjBKIH4cXyTygf74Qy5J9tBm+qtZa/RmV6k+FBZSvXzl3bGbvbWOLHdHMf+/VRyqA50hu7wPvmk+IyGXl/8khvx6TcYHJo3ywPe6BrpJhphA9emxrI/eJRALTu/2j58l9rHJSceSOf2MNFyJXNZjc4wyBxWqFfsgZWEdhnXT26uT5Wr6JRM0GdL5kqlNXG/w96bM5At2rP9b85Y/gdvr15nPKOzBegB8UDXlgAAAJk47Yj+d6kAN7kkdUSfKJ/AZXF6duGnaIn3kz2cj6mS5Wwn00AwrsXmqLExcNXMv1wwyp5AY5KL1hetMF92GAu4ILekU4wPZKiSsFBZU62Wol6WeXzzliJsnxYxFVJozlFzyrRMHqrDitr9mA85PJuJg5pJSbFujMOUhusR5ah6/AiqlBPo4SqRx5f+Z1h951ypbhaglvu/Whg1rSohJyDsJ6n58ovRL0IMRLLbVskZprfE2dn24ot84rrFWdJUWpyIC00oQmdULN+SC28G2AZk8iIs/UtmMYGrH2CE1W5cMjTtZ0irXxhiBO556ahGaqYSdjxnIk5wptbVaN3nw3gv8H1xCdw14N14biM0Jy6dasQcoO+GIi9n+9sQ2mMQN/14nwQ5fvuHirjwRgOd14QF464UqZFuWHnOiQls3cdJjAKDqR4II+SpNA283F5UqwLISkWqq5CWFYyBhf+qLQBDodEerw61s/n2fSg1dBi1Tf39W8gx6/wWFlnd4q6ONIxtSc0TTG2MgNhDB6psFJl8owY4Ve+xJuSg1rzj7vZQQu1VeU/98GF4Ie0N4OUGIB9UtsBvXqO7up8kFnDe2NAoXxZlWd+etlXUy1+jZ7tEoX6UAtKNs99sEmGVDHTJTy36cTr/BuFUi7pSh4Aav4c7ojtX9jqX3UY7WbeR8l+HyPdtZUGX3tXeqjKYi2+v+qyXMMcBwfuk4HhyGv3mUyqbrfGfnWQ/R1Ff/58/tNbJQdcZmg7vq127UmPeofvHq1Ixq2gLMAHSbpam1uszA40a1l1Fex+SqxeHUa+KRj4i9/9krCUtdrj540g5zZ69npdNrUXYDGSRw2u4L4B7mz085/SWynW0htusB0aehJ1dqHBO31x3Hq7H/j7876W7v18+8xWcm9hY9tknbkHukAlToAVkIerLoXnuWQ3urmDc5ilnorm2bQ/6qYySoJoyj/BCKY1qX1sLocbHUFsxvukwoOJBHKmGdjSxNvREimZNJIsM6ubGi3oId8ev3nZD4kbznwIahxF0l2YmFGQmGZaqWE1K7LzK6e+jVILq8VQAVMAlyuOz6bjQdqeI3eqGHmMIsNRYLKjGCmtw/tz4qdTI078qPHGdP7cNgsU+3zUkuQyNVMWY4D48k4CHaeD/UrspGPOJS/Lixiu70N3iEZeZiNR2LkV3EBxYxN/Bo7FwNu+WRuE2asxy0uEOo88KpCFHmNngmruBNnGdCkgPtJXpxygL0U9BrurqZn3ugb5NulSlo5ZxsoWW8H0h5jGQm67g1q7Y7EDYtYjGDLr8+apgkSx7jZ3vUHd8XrIb9EelABrdXwu/GJsDnIVgILfR16sgAPZu6xg4wpWGr/QuHI/uXj1yEgnNdz5NuqzRHCKO9aLAZuUtv0biC/DvaD4gevKWd9TxTPCtsgehMZMdoJDe2jzi+ekGCWZ945uO7QFkdQVW416iv/uL+2IxUKGF+sxb4tG5Ph+zKMxGA+dXlqasSHyY2Tcc8uz6nCaYUrSvuRwHaTcgccQtLXUShogg+5usHfz77LfVqaCCn6hm93AStDKTGEA25PoVhZegfnJJc1ld5pAmvEeVkGq6J8wm52mc8iVRUG7OW4kCL5GPhHJdtgqT/+9N8fueJU2Fcver/p5BrCuOFVYz3Xxdlbr9RXjErYaFkhW0xHoAEyJVwSIZSEzHQajo1ceszZhYAJeQc+CtTM9MynL5K0ea313vbOM2jQ0VDgPDvDSszhKlLs0f9TLSxqh/WEN3x3YB0G/4ndENQpw1yDlPx6mS8uXPhJFczLDWOLfOpzqjmRMB12YAakQVsiQahrvnZ8FnC2lsgIrRVcTK2aBMpky5T6lVkSJxNNJEOOmJ+DG48SPKnfwGWl3onUZJKfy4URyOGV3sfhqYNx0WA0jBDTCqmNhNObE4rFVPOPNR/iIYun88tzh3DT5KuANY2mvNYjQFfb9damwj9mVgnnnO7oDXRrvTS+tJetVYpcDZGQoI9Pbd1Fs1Xw419IoYvEpnNLxfEdHXJliTE7/gf8ft1OOSFCn4a2JWLcJEztz42gVdbgXTdbOhDjWYWAzARea5a3RscsKMIWqR6IroTU3CS4mY8FWjyvwfV3Pqb4pZTRNJ6OvWB5Zcpf2Whp+JnF0hadNvCdoDxHwWjPBLcMnu43XSxZJd2MAtj3w+Utp3qvM28v3tXRSDWgStp6tq3C8fuAdkN7xrKuOsG1SvZPxa/ogLXTyPu1vGsbyeZRB2BsU2DiK2kvaq5gyVK+sRyiP57MF+omr96aqZsaTSrW+udlQzx35uuYhMOnlWzQluUlzK0VvzmeVfvO6MgG9Ze5Xz+69BErXKE1zp+E6HbDEyz9uv9ajojWXaJozi3Zkk3bSHbeWxYew9+mOPZ9Ifeeezu7/1N3YNDmMJnxwayg8qNsLHyFn2pGkkWjZo1ArSYr7QaEl16HEIfuQn9EnQcJtgOQ9CJ6aV215OpUP63hiGD8dF53Gkr6AQ0xLMv4cIiAKnpiKu8I6vd/fgFjdSQtwYEwA+wH8D3IdUO+haWCb+MfJXCqok1ZXvqv0OxzYhcP/iFNdIVcwFo4MNTE+9Bbr57t9ftsgTKI5FI84ozj3ikPSdGKS/U5zH2R1Iq/TzDwxgsGEePnLrvn4prE7IL4cq7+3Bm/9+cMEobP86fIZo0oU8N4prTdvJRV3VNtwN7FVBqQ1XpIQmARXdDYE4oMsoAEBVpN4C1Zj3/Ew7GQdM66h+JWRBWW8JRsJ2F1i/Uv42bjBxRtZ1xUiOz3qJ6QrAzzcELWlhyFVWuGrIqiTYmTAr0sxe8XQTzIZPmq7W00/fXFAaYMYNuAHdedvrRdkg9BZfk/Cd82zdZkix9zuxateETPZ2kHT+TPBfZgiAVVRe/xfQneKsbG2GQxpCmMzBUZZdLsKRL0JDET+y1QvxxuLlWfiE3oj65l1m+o/joq2UVYJljGMb6Qdl4HE2nN3/D0RvNRkeCoetKZwg0dSlhQPZmQyzhejcVUPc8WGvQ2TyKm/TBgn+T8zHOSoQgBeNacV8Mfxyau2eMKteJhdJx77EXU1xz0x2lCplKGBbwN4EOnzr+L4NgoU8jnConGkFunifJ3u920cGnvHuwXzABnJ3aKr/zthPFA2By3x/KCNQEqkI1V5h1chyt3BI09wFGWH594IZpcBTyINODli2co3MgTW8tYaGw14qlGKMVwFp18KGamB7rOtk0gsDncOXMXXOkbZgbkM4yuaiOfjM2Hp3LZ+sLVBiq0JLBOirphn7BGc/ATK+5T2duHgsuV9qK2WBdCGoXyDMCt4jsN5i4/rXmz1msHReG61gbZFgoG0E7VhJfy1fFLDeyQBl6h2XOZIF6XemoRo6STEPBbBkCa+0l7id4gpHQk1rc8PaAiMAfPDQDTIvulwqEFF049Itc/jgiJpaQa9T7BHGIw7gKlvY/iMXnykgGwSouEyQctQBm97+Rf9AHkwdDz8ko17ZXNG/lxrlrjTn588HauMp8JFxhZZj394KGm0QqAIGZudZsl0VNYcEOd5GFlfXuK8ysfyMhklrr/g7RuzRBMEjlEz72tHQxIg7U+RD2AQKYAN76A/EYGgYECdiG5OJcSlzpSuER5KfKbkHkJhrfSYYF47Hl6UTYP03gkDNfoeCMQfgWxv/xpun+O1UNTLLbgIXhKbFUVsE6DbIoG9Vi/2t7NOhUGYKNJZh/Zo2c3R2MwaQnJMouW6n+lcxzgJgQI1sIXJQVpad9TPS0BVsN7iqV2PtkyDUrwQtQJ//LuUmmO9oelRZiKZKYDogZfy+Sivw8n/To7+OlUo6XTLMPlOSvNOe4ETpw71B0VzzT7n27Cps5Y3hSbJDlo5ILYg5C9kXpvQEOjIFWxqT7X7Ny4RX6SttykjOZSqpXuqPIGU2M4chDgzochKAwLi33fT6bE/L592vDMI8WA6pS7H596VcaXu8Nhh9LSg8Z8KXXmcLJu91DighD309c2cYReqwrZHTItyoLo/VZf3USMyZ69hHQJUtQm2N9PXcGSxvgcWn9qJELeBmTOkR9bmnAfBnxp7smTwTzwHkWSaVU9dQFSktEjtqTt/5lYIX6xBHe4ZMOyB9a90wh1yjbXH/iMX0pwC+8anYonuwizIpXRjjbtDoob1rbrgpczj6sCEdsKLA2COQGfr5jSWADBEB6ZCeubGhxLneb9M5kKCCHai5Fz+fast5Cx0tXS2KbvsW9VEr0k+dZFOC01jvBRLkbQmjOCUtKrRoOJejguFdelGH7bFpHoEwCdW8/IxxDAlwd9rekMWln3eQd9M2lOKyJcrzqDaYWXXPygMRYjFdTDlBBRbuJrA+7giD2LzUHQoTjFA8a3A/x9ibhyr6edzr0VLYpTNSUvk1wdRkq4FToZr5a2FgTUjpoOHXuRoCUP+4fZQR4klJLANM6GGE/aV7UrMNB+m2sf4Lk/PxFiM8YRPKDEVrQSUuVLaDaMJIJYd6D/lyLbDuMChPLcRUUHphs1ihIKwz7tIPFHtGUPHV5M998s0PFpkpxCDXshjwgly9x1bX31mwWZOtYefO2+3eyPuxf/RxX7pAuOTp3EqjbT8zSjNw+kzT4Py0skA4/QBWdGwAAAADD3uAmL8r7sdtzvgR4+W2SvfxvJMwQQ3C5ryVndNmWQ5KlJVP1Vso2oYd4UXVCiegIdNgFiPIszJ7OElHQfEVIrzQJti7aFR2fU6SuhuUcldjt42m+R7/BhtYafbVPc//uTqNRoT66E8DqXnpU0pyfmXLpTFqH6ruuJ837rjewlNoEtJHWHJFhRx0fBVhQ3ihpCB49AaTvFrHI5G1sTs5iG2Am8yT0mq4/ZUZrxN1NNH7eALvOPfuwPOellcz7ndbFPCgCsvolV7+aHIloqRGN+8vtV+HMGnu+HfL10eN38BJqpnAG9C/6pY06FZrlzZj4IxfyVUngvEiV2/IaeMtL3l9nbOqLE1zv88OkAReLKzC/ALnFU295j18/70snzlibTZAnYimnSjCIlGTppqh4PKerU6YTSBZf7kylFV6HYObYmdbArWCVb/Se7ZzqkX69LoXc6gZ83f31IRQ9EW+DHbs1ZY9ogZYyHV1QDmlvXKeF6B6MSsTCKb7vcajkQiVDXGZ4rYtwVgXq0uksG5ek0ogQe6q059xhP3/8NsoiaUZ3VJt6gTTfYxUthMzDXyVBYbkpwLAUWjBFMEIJZYMHoFA3CBXRrCFIqs79uYkWHAKsTUiLdKvAb3dhx1LerMhB4lXZkfmGAnrBMbjcpuDm1R1hf6Lshmc030ziEuMYM9URKPZNiuKArbmKzlVeq23HYawD/3DuTOyEbq5nYyQs9Ied3EqtGLacaZ1RXR7SKEK6DgU+TLVC7muPwNCSzJe2Ml0pL21ft2plAmR+vVz2aFa8yWfE7OcG5DWvGvEK5ZIosP+5vvTAZJDbNHD75umeNaFqRCaor9wDvrHzR7gBtF8WzcGuRFnigIJeVD6YbI/afm0zYcwQN2p36Xy9B+cZtt2QjVLgG4tXbKpRfMfVZK9UGgLBf9Vy7tfZUXuNwX01EVzEoID7g2B33l5+aPgW0lD8mR8iaDFrl06DP9d7xo1a6B9iFoPBWaPav2no6BMnnrGIuDuhK9MpgpHzfGkOIeJE3Hagug7ZMNu/2ahQXJbvZoCOZdBHGQaBKFAytqpdVK4keuzyUTREXkMlduZ4rNel+hRPyooDA7S+OVkx6LWRGCcQ3Vh6WdwA6Fg+tMM4zY614wpz2WkHoYxjqN44S07jpbIjuKgpxIYvpnpPnqlUnigNi2GmTAYEOFWcuwxr+H4L0/QuWJRjD7KfeLy5jY20BnjHscTv6nIp7bk+9GY4vMV+WbXHf2a3IdA67nKcQVDW/vhao5ZX9y803IweenAVEbOtn3fsUP328rRRUdBrbAVs+vtWp8e6+FFzfBWUExWZtLpji5kJqhzoPlKk7BNSezA74A6wnjd8vuU6/a0siXRztayUxGBafv5ZI15F+4tbpLmqmDyM0/HEtVCv7RHXF5DYvgfuAJArhcRvjYEjFE2MyWAX7QJ7y3dUlY/r8GKCQ77J1Q1M/xDnCZUk4C0An1FLbpf0dWSSnSDmyqfSUMBwaSmIG66JxNAUtBRrhx20XRaPdgcvpD9Sej4D6Gh84W3mnge867OAaRlXX/RpyGnqz84zpDrgMnkIwZiDxOWY8DZWyaNk/lrcztQKzTRDv1E1Lqn4yZrcmyzf4I0cvD8l/H16woEJC1Qc/w/1XsXOuDUNo/LozGRzG7cto/+2h3qaxIJhVYa4+GRGDIhM5F3tgLQd78h4181r8j9ky0t2JPTmUR68ymRR6AVc3JZmgDyKHe9xAIq7DVClEjGugYQMQ6JRxj/rpDemAMa0YsgHmlL5i9LRxQT+sMrL231N8Ey5RHczuL2APN3Xuk3YO1JAAdzF2AeSUpVKQxg9d8PFHVJPWcu7lmyHurHneuAV2FnVzFoXAYi9LZq0VxSGBbjvVvRtPnpCmsmCWefSTkunVfvuPTFlRUwuHSv9nPW0LXzFjs+o0eOL5N9m9JCfj3cSB7hNbwyIXoUeLIQSGRM8GZXS+h/HA25Zh2j0NgP4aPxDyzDodRa0y8JwNCwudDXKZRQy1KHPkliGeolxvhyF43WFaQ3M50LFAHB2N9IZV5t2KgRfQOC+X8+ZfR/AmZSkxnQ/wIKmxXdopFZmJx7jkqcJ46i1BHDiZZgxBt+5WEfHdSippUcmLMPkeX1gceL5Ema14mAv6I/1NqpuTr221JnuZCqCYPie66y63gdcyGy+Lz6qegaMmY5+D8JkabzCcWR2hV82y3ZvS5F5TKUmZAQ6b+kLbnR2FkVmktSmXaN7m48wsQbw/WMB/aICc1OYwNQd0N931OSwsXm02Vbd8hn7KUKPT4d3WqRFe6uTSvS4wUhhqwpWVRXNAmQOVFHY/U2/XwOdsqLAHC9jSbJnnB+GwyYevKQeGwDjre+eKTJkk3fXkwFo4JkY74uX3qF42+zSXGppOmlba0O0j+041T3idPvCeppAYoz/SXtzkO9+0XA/ifjNQByJhO3dYrPKT0DJCoKxfyyXqdQQt8MAsVh1n6XAxRnXmqgvKJJbEpaOQ0JKvdpVaCkw0lILeylgx2qo8uyBdNqPP60+CSzXKmGovJDyHw/sFOhhiQPO9XQc6p+rAQI5Fw88PQb2pLSDnDTBs/aH5GO67B0zH+w0bSyaUQxPBgpwbe/ECcvbYaePQKrWBXxMvqSR/lvGO3apnro3m8ue8KoCFQaGQQp6CYrpHfjcChMe3/sVXCPdq9R6/likuZNqNRmCEg/hDu53BNoBOhONJV1yLLo1d0d0orYclAMyMDZ166tiYw4DDBs5zHMwNUKdJZlTjYSY6d7JOu41gcpDLT0cv9rB15WpgWq7CRG/BzUkAOPDFpanm2PSxXGkTwQNFzRexOZP5xIFtsNj5PAxA+cob4Ie1jPdXYqaEysjzNzcTy94zUwdt1Z9FNrQDx2Nemz6g2c/7URTCjZjTE1PVOWfjQ2JyWUVsIkKI+S6FlVTib2yY3On4xXkAbjgugQaZheiD8fujSpA9PihZX5/NRQ1vGrbs8XPsn3AKeoN1oFYGTFSDeaK88S0Ks884B2mn/DblWjEqQRWfcVODlV5Ka2u3IkZucsXaOD6DZYre+wOwL/ZxBWWv/cjQ/4+B7KX4ZhUaxqAEN3Z7S9iNUk9/ZgBiiZAOFB0QDuf7+iCgj4c1WuntR5AJFh1H9fsSGktNYMqubhoCnb8Bfo6joiMcMXlZ76zR4MgvJCtYzA4beDLNj53LCZR8pIYpGHGS/dxtwhWtT7z9hp4ImQ+TTdA8CIPB2/8vMYhGw7yTZn7/c9210Tl1Ct14UazPPQ3wR5iGTTej9OhX7S8xaEL3X1bMYYgv+gb4GyhmLa7ZtddH4gE3Ox6sdkVkAElBU9UZO/jnSsszVtuoAEJTrACR5XxWwCUuarmRVYeWhBNWILcEMDHeVSHokvfCQ+GkmrK7KHrKK4gRdGAQVN3aBCaaUFtVsKYVFTcqHfNzhySMpV7TGTfcIBhZAstAeesRgJfUGKS3U6LnvuXPf6qlPp+4EtXcAzFuuDqqcFswmfJujUna+yrrzUh37vLZM8Je0MfYCmsjPpSByJjGMxIfM6cC6SNF19Jv+k2hkGD76QAkBjB5sjLdPntiSKvjxm5pHtltzB9Q+JhyICvVObxRQpDZ/nv5ig3oQWckSiW3c176DUIk/NY42zdKmvVZydNKfm4ZivYWphAywl2JRONPy7Q2BCbgQOR9g8oAlbItW6vPCfr9Hu0QWP2y+DOdALBEGundC09bnWtSv1PcNRPy9sST3BmgKlhn5iYoJidqcffF1sQ7V+NA4tfjGTIHvyoU6cXWFCeLgznU/c46LrzHGiWGLT8AMEYWxXPELcZeEYn/z+UhoCKoX7BrnIod5dnWZGPkGsYprOZzISrdVmjEkeEfINPRpId0DoDUflO3WhP8vIsUWt1NSVL7IpLRtYFG+YOlE7/ff1zDCEhGkUEgHBL+PyjikyTnLYQ46yr2bzrXzv1UyWqJ5H1Su7rdIhdWRF2plG0M+818tQqTdqi+4jbOtUlHTMVshn8P5z/kYWsf1hrRRR9jMIgimIJ/1ZZVs2AmGPqxXRvCLkLVgrlgs4Uwb61GAoPG0mUkYU2jeOrdEiQt2O3WIhZgAwKs/2B6fE7+hOBDtzWDjjurnQPFvSYQclMOn3aocCaYBv+avDOtkzPKNWsJNAw+Zuo8dEItqEHJxdrUX1NOZ1LJ8ORFV9K8r3RKnRWVEQdYhOs6pMJGu3H3OuQjpl7/bAx3gAlAK4IO2bsbtRHcr/wpBQyyNdLU16zoyXyXqxaJz5XPisE7R9boPmuByjYeS1qQH+KAJET5e5P9QhFGwC0+g2pht13X5lcSiilnVuNUrlaLsVgCDDCFR/cEucyAPi/ms8gEHQAAAAAADZY1wDyYGMnQlmY+AaT5dipgXKiFeObdQBHJkDSq9FdpuHpmxxS4jZlIvkWgoqhAD9jTDD0wKfdAC+dJy/SgzpMfMCFYxoDEVl8wFF0QUIn1ljSlAX7UZUy+tqUPsdA0iHn4WYU9Ra09qLnXMJ5jbqUJwKeB+6tj4y9pT5xabOI0CcD1WAnh0SE0EkNrbdoEH8aKkzLklT/63KVD63JBWcouafQnZS5gjFoAkV9imIVAAUTu1H9PX9ZHNXM27W4eWmhr1TcYUbrft53IY9KAZMMXwnftfOYDeqRa3WaFolmtx94LCAOiwJk8kba3sQWhSy/TfoWXFGKRigptgng9VT36DwaP8sWgyS8Xf7WWpOCOAnVzN1/Vx9OCIYONSS69gtHo8UkUFs9IPspkvULRiSYmPq69KwO5JkBNPEspX3GFX7jU2NbLbcYR9fUW4WR477WoiiEnG8WEKjzUi8PhMOWuBXz6iO5w/9hQ2+S4F1LzpgV2uBPW6z1S94DxSmqF219scoliuaohcplKYsO5yA23fMKdIOTk76voGv63YIFJNsUM9PY3f/RvcqV/gWUMJEwA3n1aEkIaKdGfk0EAAt+6rppHP4TVtMJcquoO3BMnDibVt8RhBTFY4KH2kJE6TV+Dd8lY+hkQLS+/5DGVLKtMTybdhyDv1BS5KZk2aIYOYyNPaYfil10M9cLUmd3a3Qsdmk72rsOakiutyo+Fl5az35JJ/ZBcUI4dAHhENR2BGM42+QcBKRTvVAQnh3Wovv5EqIVxHt+Qr2iy6zN82TOaBQAFWZC0K1Ea4ZY531rdVJV8Rhe1DXXxzuvXPt36svHYykimYU3Gn4GlVT6CTE2xSAmpIoE+wJPxm8uQWCjOLES+hN93YYnN9CeIKbzWSUDwqheEFWTBvv/vhbzBofyM7oCdP/snRRxqz2vw9XT0w1jcRlgUM90PUzTbCtSY6QbUv9GDG/ijqcJ4JXqlX4wfc8iachTB/PdgYI3XEVEv7rXhWNttHbb3sD3VR19xnN9cZ+NiOSoqytCywrmMNRxKoYp56Uh8HoiUb6/cTCwv5QgHkJagnrYY2osBQnICyAzs2PdhWuRI2iLXQ6LZ8ibwitllawdv6t9WTwlI65Q6XocCjI9pVu3fub8gtrriZFX6HJMyTZXvMZEe5GEU0xNqJWHLdVw7Q/WLQkAq5rcTHMlFu78AY7upp4zUEMbmN0bk1zhHX1//doCK065LoNPFTCRarG/rP8dR+JBlCSMMKPQH4L0qjP5kE84hj6ix7Ke33sg+4/7bF1ouTbcrBnmCFSiCOIjcO3lidImQXPCkfTo4BoJZuyAPWaxSZB2SANObqZRqVK5GryYpSZHKki6sRtJaStpLxaxKlHg4r9BC5cR8YawZOyt/VlLhWs4GRnmphwaIcmfBCFqhoODZZ4Ax7JD0lW8gQKawLw2BoZVzvWEkCKI3X2IlXMvIG04rCcw4lx40o3TQGdoqKkzv6bB3fBZPrNX5IZCyIZRzN/kV3Q7frHFfxQ8p1fvzewLOC0ndjbapd0+KEevLwZmVEwcrG/5NXEiYM0r8qi9Gle4QEs/hJBHfyE2UbZGbp0lA4BeRtzzo466UwLbf3+7GHJNyiVn8Dk2gmjB38t+bGwYWmQDgWuY2gp1LEVfZXp+Bo9E5fNE0sudJ+8jJWlkmFm/PjVEzizI5TCkYCNAQL8NIuCANwvEvwrN4npRk9V4Cng9S9K3ip3nyaKaHdxLMAd9wNoB2J1pa7/nYVMcNbFwfL40gCibbALijekpkw96DigQrNAJT5ZUOZhmMccnBCZFZZSDyq/E5AMPMPxkhZaq53rfF4rjjEJJ9/4fAL0aqZUeJqfXzN3y9JJ1FPjdl0ElmJ1WIaBDz98RCt4+5ceaa0N8HzyTUTtRv8tDJ6Htv5nm/EEmkMARwQvJgpVXuDPP8NvkE3hPDyyU9/J7VAetfA+j172dI5ZsacX0EnW5/uyXPPTz4bs39yM5JXerByvcjQj1vXYLl1kWL3oqUuXIznipQdcdKUoLRNASHO6BTYGD4usUonXTNyIlLEKlCw4b05CZ8iilmUWxcuH3GTWGFp36ufOAhlISSxQYVkLm8ZA5IhK3YClwqfI773MD6BFlSrxi3CmQ43ReCiX6Jxc6pDK4nLFZdy/UyV0B2XM/98DaiX3y+rHNOzLtoB5SmzgU4I7JP3hodCsEXnOEbMhYIBPW+9DaeTtJm+4JHFmb+FcGkNOXug9IlzygUe/Q1vpS3THRDPmxfN6+8gTdIsdMNCWaJA/0EpjeQF+6e5LI77mnulrEcmg2GDqUYM7beV0Uph4DvA4+S3tgoBybCFOvZ+mvBrZVZB3FcgtHLYEruU8v8Cl0xVfyWNTQy4hc4RMHKveZUfCoph13wCHu4ZZNXX5e9THvbEnOWLah+gQS6UQROfhic5QPoNZdyB/PW2H2DiSVWodryfMG4vYA9JnOt8PAahD90wyTD3Y4gWNraMngzVoCQFMbAgH6ezVxzKqX6GVZ/AolBZbKvZy4Itn2EAgqQPA5oaeXrUmQ4rqnaq3hiGYuF+0PyDSlRwgi3dSTPc+JpFSIoZ55udcxiqLtXK7+FpsrVJhmlqJ1sf7rtxDFc3jvj7/BSny3Na5LpLSFtsiAiKMfOgcj2ritqmKNUqZYxjkD+8zA3wV+oGEeLRcvRlkkw9uZnFTTd9yd88gO/HbppP9r0vZKVRtJpQKOtKpKsw8FURyChst3w6DLsXIzt911v1dFkPX7LQYR5sfkhEvP3ve1Zk4ZpqmnF+hTHYNPej7+n0qr0WVP6muNKk7aYvz8944rRtL7C3r6Bbgs/HDrTDvGPpnL3D8H64Ftww9ZkgdR2q27OT4lmHxxmgNMx5HwGmqL3tcVHcUaNe2S2maLg4Xqb5f/dpih20Y6u4BDo79ACNgWJ3j7qk1rsWnaPDrTr7M0V3KymC0Otp3vSVtD+9Mj6pGfhQOddqVTAXWmK6Rb+l6rPkEjmbuC6Ii4c5LGCC+mFIsjlHUL4Rfvh9GufWRb+qXpLLvle2y6KlTkpNx/lYReQ4hFZrVHesPc6ubzvoWvYCzvdg/SpHEK62a8+ZEkhtEc1HfzHpUW9GiHZHI7VNFdW7GL6a9oy/5zDUJ+qF5XNkDExDIB2ddXTwRi79rI+5vX83lAjByNMLzQbYRISeI/KepyKfXII/+EEQ0+YT73DObMA+OFh1kdI+yS3scwxHpb2R19+9nGXsGZRfMakCRShqeT1BJtGBwoY+4K68EzWNTNbmydC3EnrSnMYfYyDsjM3xP0pDLPVGDKl3gb/3IP5QXW3no8GNM3Lpz2PxDav/xcBQR6eXIdnK5OseTewee6nO+Jm0n0PIuolb2hAUQi5Oin93VKC9MmgcbqlHoAfd36zGQa6VNRfVMVnhtu4Q5qPPfKFGGMEzrCBXkBiQ5y8r5vpFUfBk/Mnk0DYwLzC0kf1rBetIT1WuKXvkvDMnnc5J7krr445XXMA3zKkCDNEmk/ff2pd7jjrVDH5xQvFWdIkOKdUDK7Q1IYXeDdlKQ8XwlmcXg5qqpU3uNGkyF+SHJltW+FZ786WGIvZ7k346yk8UHxBtgpV9ddR5z5I3jfV2dx60PLNtaqISNzotmYbuWjeq4ZtwySW+CdSfeCXRhQpdVV9foYBKh7ZBretVI1Ae3GVSnuuNuHNK+E4gZaO/LH4n4e44RDbfpk67F+Pd5dkI5QaylH33ezraAAAAAAAAAwUJ7xIEZDFAnSgiPzynvVsWqFbF6T/pYIOfEJYwdMG5nnwapC45RvBqMS8fjra0ywz6f0h0bF+1XLAC+nv2P36V1HVWlCRumWmRKDZTh16F7tVlcpMpycimh8eQKqIJ3U9rDFGFIxACxNXP1pquOuN5XHHYy774CZeg3o3/4sb6rnlOebTkrktjsoL6IIBCxEV1e6BpZhE8XYK8BjnhTBGcaHlp/rMsez1B8LFrRmthrDNemKdHIw6KQsseQofK/sOXI3ejM9yYGevGOA0MtSNkPqHdZKCJqW/q5Vk/9ZTDdVVPqKMO/uS92emY7BAomTCflweTEpDCEdztwW9cz9OdlNFFPKqGnDjAQAUc4VafRouZyZnHjwEkwt+0mUmGGEO37+FCOKMscUtuZ45bu6P59UJKf5kn3aOQs65XrZ/Xs7kjvb2u/ktqb+WhjFplBdp439j/n+kSAc8JPsr27/bUBM/f9W/JlaaSMsPt3WEr109TtUUhHiY4DsZghuT6/LpYdBrlqamrHJz4+mfGUBLe1U7qANdOwwn8Rv3nWGi76PFLN6demYIQBlx/3wRFJ8NyqUDi9HNznSPf64xd3wijI3aI/tWQk9pybt9wftzWM9+G1QsfThjbIhLelyVsaoD+Q35JxSZ0ylxTr9DNzMuTMGeoE1mGFHAGHgUCcc0v8bsW+l4dwCXm09xNfXqJF3g15ENex2yBcKIDrkFJc7seovXa2lOaFLLJ7pHjOI5gBJR5MBrW4i6oEHxUP2cPrhIWavK8YJ1urKhYbpm/xjfz8xb9vwQ1P4tdrtFeQhNRGRQxJ1tXxYbVIOdNJZtFVio7EVjty9ZgUR8AacXWyIaG6ZO367cHvpROtWap/rQoFCxC9rot9jNUC/hWaeMIJonfKzUj1vk1KLCLhJ1EqMe6JSpp4OutqCKKq0btQQJOZlf0EpLDHEzwzYfj3xa/QZPJ/ziDPGLwEGYjkwjaA2mGOQHWjKiS0gJpk7Csn4+CT+9nWjdA+pdbH+iiBdZUWs5574ZnLT55kQwgULvYYTgPGVEd/kjmPFuXNojf+RTzsOGSsz+f83LUljPOp73fohK0mJnMFLtHMjYQpfLIC5IoG6hoc2Km1s2s4/RJnx2ajI3vNBB8DEXxY6mc1nI457RGgBRKkrL/dpigS6X4R+u5Y/k/C/zYqTAi7HfDrqbryEEFDWUtHnv6c61ICfo4I/xHaHaJqhvjfm8TtB5eZuC6ii0Jqsh3v/NObz3iSbd46kTlnE9AyPTWdlJyrLokizpMPaPz0Dvax3S4D4/t0boEknX3b2dQq3wf01wYKr+66+BP7uwL2CTITryWblE3yZJdg0d4UsWntHVUMHIE0UUTFf5oVM9RHyShOPBw4jBvBVk4HpLC/d8Jxq2eHwZOZ9sFYFakZyyAWB4bJFySX9YNfkn7Fd7oOxSouDGd4fN66lfv2JWUuRhkJvtl5LaszO3LY2+lFYYljOE8IDZWfkM7NdDznPAHCkckGScyRfmgfnst6jwwoQuXcHWxO8IDQf+6B/pKG9ZdPVZln8qPN5eFWsBAhmsanyo9GQkw7ClgU3qJq/CSvaQK1JzY4gXtCyW8SmFHYa4dc6xdWwpZHOcjyTDz4zit/yRBw7dG2D5+Po+bw4/hFo7dSIsI6kG7qJOGfm6aXC7HiK3nA3VMRIr7XYX84eOqWjAl5K4Vk6ZSd8sBaiPn345nBFg+JXwQBW9GPqTL3+CXf9Iz8dlLYuYEX8aiAWM0Z4dhmQkXjhgdo4UlspIRftF+wncue/Lh1hoeOxQFBgWkMO1vbyJX8dGywhJkBarF5e9NHyb1SiRP4H1Ntsx3OpIN3RvnHf6AdpMl2PR9RlTZdiRFkKk/52fhZy8DOrBb69SjFGovUwTgsLO+V1NZkEmMG66W2ju/ISmIul0n5wZNqK45stfqbVIUkiKIDd+ryChVnOpPi9YcD0wTxPbqNq4oNuzmCuKI6vg5uYV3SeAWrxlIBIvEWZu5hmSowGSplvyk/aJwmTt4mRb6EcghR4TFEtamK8UbJ3RVTIeAUnxLZRs9OUjMbvYXpBPifjbG4VAPKD3FRxW+R3q27fYcBDmoqmyWCx6OAdCNt6iu14fhWP8SMI09MIb3sxbcuEz7Edwg3RYYLYvwXVyWHlbNOjgBVx/Wmg3WGBtPGRICvuP0Tpp6n+VphP5SZPvuxjtUbQatyHm7aRs3ylap3sWmq03ih1EVZmw9qEZm6Lzb90Iwd45lp770eeyF7cWZfUayWlDgpv+Fsa/0TwDitz/KimHktbCTv+u9dfkpNTS5Or/7zpEz2rhwaJKZMUocjsnpS/dR7ky3dRJMAP1/9RQl9+ueToqxU3QqQZUMyoO/bjIuEVkpGirMPRjLCMwwKiOw6sGN5JrfyORffWaZTv2pfTUPMB/39nVEZKcQf5Ksn8CPgK2jQBFF/3Hf6SrL3Tudc78aR1c3oZj4/374DeyDTA3UInFIDLpl6mZ5JHYCyXJPmij58toK0PFBu/ulfcWrRmfkWf4T1lhV+3mXNFKkXq/Nxd+aosbufqnTfvW1C01kJB3QoCA7emufnpTQEAAAAAAAAAAFxi+gNxa0vF6ceIzhb3Gy6pS1V7l1PO2mR1EMGpq4BIv66OCHmC+nkIVfLgB4cN5nbMVu5IxAcKie3p0tKF6BE+JlWxwYDs+KImgp1Y8PTUK7ImpwmY+j6siZlKf5x64g9hcFFE6FTnIbAtA7QiGbt9+VOMUCTFLVk8U+3HQQEwYnIVpq3+jM5RVem9deo9aA+yMOv1XYUs8Vd5N8c376fL3dQrssgB9cmALmCiNLITq8DbMmYxemGxfniXZrRnpXyaRB/O1jYh22C1I1hub7ddoAas/rv+kfe884aH+TXoS4GOF4Ot+au2Jds42CKTbZ5UDaBD/nHKOaAUxWvyWQbt2GgEVOQVFbzF7cbhQFn1T4dj2Xb/si6/JuczZrc+2tm5hpuzEldlo08ejBVKUnHYlllWuA4H3/jVDQsk49CKRcqB8dr/p1ofI28i4WaQRt927IrUugV7kGedRY8xv912E/EwPnA7qHS2A3nJUsjuB1oIEWboqKyo8ow0XFt2a8YP3LCA9uo/uGEFqPt8oqjUkDZGCDcIPWpofFvH2xR+Y9PIUPJ1iu8ij+3P76gqfqg8MTnQstIRuLrb70puPdHd9dC52YhpMVJvJ3noiDc7zaBZ1+lhcBV9FMNqrAAgeV8uN6XzjnY3R3LcnfS/UT6tqtUOOvE1aiRRPvZ92tyMrmZgGRG47DemP9kfutrOSKdB62uk8LHsW6+M3Yp2m+7jVBm8u0Uzww85zOsAUjXuOJpYmHbAGEA/cVtBr2zXsk9Tui1hFBUINvo+96/9ta36raY9bbCeqIvCrCydFbgiVYZbStZYWNopI4cbqMFiYfheaz5F141bsGzMX64lu/OGyQtKRHLixk39kThErHCqGyVY1sn4dY58To85PbAxjLj6h5YkFVWyEMtofAKA1yAyklTwIkAP1cm8cYI8Tobu/HToFPZQIxqbi2vRBzWyJhhP4PxCwdqC2rmArhcfFwsGqgosUX40EGujqLhAsKnHmQqUxS0T/psjviozGf2PFnh0XN6tQGyJayN9T4qr/wxGFPd1k3v4k/0x6F3M0ZkEwNnU1irQFYKu9/vR4fchARHuclGuLa0LGKR157/Ok54RyNnxdU8Ms9EFQiTUBNVmw6v2WKryy9YmgGXbUNAtvFo7DubWxX3e2BxNPTRuc8SrcQtWpOj8pSafHoiJcazUvjp2vJCrhrvq8coqPz5pouuAhHmGjLCLO6ZFco9ZE5/2736vlG2N/6CGiSVggRIY3tmP49zuHd+ShOGSL6/XHx0jDcpoY12ovvRbd5a03eOCSdrcdfDPdmh61dFzbX7jXDlbRVCBJ1qpu19AGnXCs2p9+06P50Ai+2ersTnTOAidKufCO65ct08iEUjidNDeAbnHhSyEZa+J30UrOIXP02v5BNb6K+J0tQ7HjOV5DDR5ubgvfLzOewcQNbfyvxY0DyY0K5tohMAzDRYuiE9e8qYMJatJ+TFhRt9lej+P6dGMME/4HSBoM1N8l+y9TFbeZmAwhgNVxlYXwy+VX5iwFvhiBEH8Jo8skNX09yLSWr4dKMXvuaK+Y+3RvuD+5udz3liwrUQobWq3J9caDFe9HBlSjw3XoXhXET0f7N3EYhL1Fq/WY0fze94I1rvupLg80B3kKJkCVev+1d8IeSTjooshBi23R0Nx7oJ7BOcyPz4azyd/eBGtZHqFBrUNMOM5mavgk7LEkm6d45Sqou41mojgGI5WxgEMLacCKM5zVgLuDPjU1rh6Pe9W1gKM2BU+5OP0v3XwAAAAAAAAAAAAAAV1R3RqZIjww4p3b80FC+cuDFp+WtFboBR/NSS6W7BWkjmHk+NiZB+XCcyQ5v3OeQtl/YcP/cg3ht7u5+mMAPnIRYkoOD28JNdSyj8KgQlDMln55+ztQJmG2P8YCF0Rkd0EHO3IyF2p1yCIQPGL4LZ1/Gvv3jCszRA0aj6CWm77+N5HOqxn4RupWqayYgV22mxmLwYgM7ykqrjpR9Kyt4HI8Eow5zl61RpxX3F8lgEHdI7IyARhSkOiX2BU/Zx4Xg6ZbNsrmEp2Ohcl4HLkA74vV3SP/RyVM1EDLU75xr9Cv20BgqjRdQ6AYu2XsHMoeesSH/2ksWdQRf/Lk8AnfAA74oQEGsNBQ8Czt08mTJ9/x2/Go9su2L4bs6xNBYny95bgCMmAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

return {LOGO_DATA};
})();
__m["features/archive/archive"] = (() => {
const {el} = __m["core/dom"];
const {sheet, getLayout} = __m["features/invoices/sheet"];
const {fitSheetText} = __m["features/invoices/sheetFrame"];
const {pdfFromJpegs} = __m["infrastructure/pdf"];
const {loadHandle, writeFileTo, safeName, customerFolderName} = __m["infrastructure/backup"];
const {LOGO_DATA} = __m["infrastructure/assets/logoData"];

const W = 794, PH = 1123, S = 2; // A4 عند 96 بكسل/بوصة، وتكبير ×2 للوضوح
const PROPS = ['display', 'position', 'box-sizing', 'width', 'height', 'min-width', 'min-height', 'max-width', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius', 'border-collapse', 'border-spacing', 'table-layout', 'vertical-align', 'color', 'background-color', 'background-image', 'background-size', 'opacity',
  'font-family', 'font-size', 'font-weight', 'font-style', 'font-variant-numeric', 'line-height', 'letter-spacing', 'text-align', 'direction', 'unicode-bidi', 'white-space', 'overflow-wrap', 'word-break', 'overflow',
  'left', 'top', 'right', 'bottom', 'z-index', 'transform', 'transform-origin', 'background-position', 'background-repeat', 'text-overflow', 'text-decoration', 'word-spacing', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius', 'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis', 'align-items', 'align-self', 'justify-content', 'gap', 'object-fit', 'clip-path', 'caption-side'];
function inlineStyles(src, dst) {
  const cs = getComputedStyle(src); let css = ''; for (const p of PROPS) css += `${p}:${cs.getPropertyValue(p)};`; dst.setAttribute('style', css);
  for (let i = 0; i < src.children.length; i++) inlineStyles(src.children[i], dst.children[i]);
}
/** مجلد النسخ المحدد في الإعدادات إن كان الإذن متاحاً (يُطلب الإذن أثناء نقرة المستخدم). */
async function getBackupFolder(ask) {
  try { const h = await loadHandle(); if (!h) return null; const o = { mode: 'readwrite' }; if ((await h.queryPermission(o)) === 'granted') return h; if (ask && (await h.requestPermission(o)) === 'granted') return h; } catch {}
  return null;
}
/** يعرض الفاتورة الكاملة خارج الشاشة ويحوّلها إلى صفحات JPEG (A4). */
async function renderPages(data, clause, { trim = false } = {}) {
  const node = sheet(data, clause, { ...(await getLayout()), mode: 'full', noZoom: true }); node.classList.add('pdf'); const k = Number(node.dataset.fitScale || 1);
  const host = el('div', { style: `position:fixed;left:-12000px;top:0;width:${W}px;background:#fff` }, node); document.body.append(host);
  try {
    await new Promise(r => setTimeout(r, 60));
    fitSheetText(node); // الترويسة وشريط العميل في سطر واحد دائماً داخل الصورة/PDF
    if (trim) node.classList.add('trim'); // صورة المشاركة: الارتفاع بقدر المحتوى بلا فراغ أبيض قبل التذييل
    const nat = node.offsetHeight, short = trim && k >= 1 && nat <= PH;
    const pages = short || k < 1 ? 1 : Math.max(1, Math.ceil(nat / PH)), H = short ? nat : k < 1 ? Math.max(nat, PH) : pages * PH; node.style.minHeight = H + 'px';
    const clone = node.cloneNode(true); inlineStyles(node, clone);
    // الصورة المضمّنة بلا لغة للمستند: يختار المتصفح خطاً عربياً بديلاً أعرض فتنكسر الأسطر؛ تحديد اللغة يعيد نفس خط الشاشة
    clone.setAttribute('lang', 'ar'); clone.setAttribute('xml:lang', 'ar'); clone.setAttribute('dir', 'rtl');
    clone.querySelectorAll('img.logo').forEach(i => { if (LOGO_DATA) i.setAttribute('src', LOGO_DATA); else i.remove(); });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${new XMLSerializer().serializeToString(clone)}</foreignObject></svg>`;
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('تعذّر تحويل الفاتورة إلى صورة')); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
    const big = document.createElement('canvas'); big.width = W * S; big.height = H * S; const g = big.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, big.width, big.height); g.drawImage(img, 0, 0, big.width, big.height);
    const out = [];
    for (let p = 0; p < pages; p++) {
      const c = document.createElement('canvas'); c.width = W * S; c.height = (short ? H : PH) * S; const cg = c.getContext('2d'); cg.fillStyle = '#fff'; cg.fillRect(0, 0, c.width, c.height);
      if (short) cg.drawImage(big, 0, 0);
      else if (k < 1) { const sc = PH / H, dw = big.width * sc; cg.drawImage(big, 0, 0, big.width, big.height, (c.width - dw) / 2, 0, dw, c.height); } // لم يكفِ أقصى ضغط: تصغير الصفحة كلها لتتسع في ورقة واحدة
      else cg.drawImage(big, 0, p * PH * S, W * S, PH * S, 0, 0, W * S, PH * S);
      const blob = await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('تعذّر إنشاء الصورة')), 'image/jpeg', 0.92));
      out.push({ data: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height });
    }
    return out;
  } finally { host.remove(); }
}
/** ملف PDF للفاتورة الكاملة (A4) كبايتات جاهزة للحفظ أو المشاركة. */
async function invoicePdfBytes(data, clause) {
  return pdfFromJpegs(await renderPages(data, clause));
}
/** صور JPEG للفاتورة الكاملة (صورة لكل صفحة) للمشاركة. */
async function invoiceImages(data, clause) {
  return (await renderPages(data, clause, { trim: true })).map(p => p.data);
}
/** نسخة PDF من الفاتورة الكاملة باسم العميل: في مجلد النسخ إن أمكن، وإلا تنزيل مباشر. */
async function savePdfCopy(data, clause, folder) {
  const bytes = await invoicePdfBytes(data, clause), c = data.customer || {};
  const name = `${safeName(c.name || 'عميل')} - ${data.invoice.invoiceDate} - ${String(data.invoice.id || '').slice(0, 8)}.pdf`;
  if (folder) { const path = `العملاء/${customerFolderName(c)}/فواتير PDF/${name}`; try { await writeFileTo(folder, path, bytes); return { where: 'folder', path, name }; } catch {} }
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000);
  return { where: 'download', name };
}
/** يحفظ ملف PDF جاهزاً باسم محدد: في مجلد النسخ (مجلد العميل) إن أمكن وإلا تنزيل مباشر. */
async function savePdfBytes(bytes, name, customer, folder) {
  if (folder) { const path = `العملاء/${customerFolderName(customer || {})}/فواتير PDF/${name}`; try { await writeFileTo(folder, path, bytes); return { where: 'folder', path, name }; } catch {} }
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000);
  return { where: 'download', name };
}
/** الطباعة بعنوان صفحة = اسم العميل، فيقترحه المتصفح اسماً لملف «حفظ كـ PDF» أيضاً. */
function printAs(title) { const old = document.title; document.title = title; addEventListener('afterprint', () => { document.title = old; }, { once: true }); print(); }

return {inlineStyles, getBackupFolder, invoicePdfBytes, invoiceImages, savePdfCopy, savePdfBytes, printAs};
})();
__m["features/invoices/whatsappShare"] = (() => {
// مشاركة الفاتورة كملف PDF على واتساب.
// الهاتف/الجهاز اللوحي: نافذة المشاركة الأصلية (Web Share) فيُرسَل ملف PDF نفسه إلى واتساب مباشرة.
// الحاسوب (حيث لا تدعم المتصفحات مشاركة الملفات): يُنزَّل الملف ثم يُفتح واتساب على محادثة العميل لإرفاقه.
const {formatDate, formatEGP} = __m["core/formatters"];
const {toLatinDigits} = __m["core/validators"];
const {invoiceTotals} = __m["domain/accounting"];
const {businessNameFrom} = __m["domain/expenses"];
const {getKV} = __m["infrastructure/db/store"];
const {safeName} = __m["infrastructure/backup"];
const {invoiceImages} = __m["features/archive/archive"];

/** رقم واتساب الدولي من رقم مصري محلي (01012345678 → 201012345678)، أو '' إن لم يكن صالحاً. */
function whatsappNumber(phone) {
  const digits = toLatinDigits(String(phone ?? '')).replace(/\D/g, '');
  if (/^01\d{9}$/.test(digits)) return `2${digits}`;
  if (/^201\d{9}$/.test(digits)) return digits;
  return '';
}

/** رابط محادثة واتساب بنص جاهز (بدون رقم: يختار المستخدم جهة الاتصال). */
const whatsappLink = (number, text) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

/** رسالة مرافقة للملف: ملخص الفاتورة والمتبقي. */
function invoiceMessage({ customer, invoice, totals, business }) {
  const lines = [
    `السلام عليكم ${customer?.name || ''}`.trim(),
    `مرفق فاتورتكم بتاريخ ${formatDate(invoice.invoiceDate)}.`,
    `الإجمالي: ${formatEGP(totals.net)}`,
    `المدفوع: ${formatEGP(totals.paid)}`,
    totals.remaining > 0 ? `المتبقي: ${formatEGP(totals.remaining)}` : 'الفاتورة مسددة بالكامل ✅',
    business ? `شكراً لتعاملكم مع ${business}.` : 'شكراً لتعاملكم معنا.',
  ];
  return lines.join('\n');
}

/** الفاتورة كاملة كنص (للإرسال المباشر عبر رابط واتساب عندما لا تدعم المنصة مشاركة الملفات). */
function invoiceFullText({ customer, invoice, items, totals, business }) {
  const rows = (items || []).map((i, n) => {
    const lines = i.lines && i.lines.length ? i.lines.map(l => [l.text, l.size].filter(x => x && x !== '—').join(' ')).join('، ') : [i.description, i.sizeText].filter(Boolean).join(' ');
    const price = i.unitPricePiastres > 0 ? ` = ${formatEGP(i.qty * i.unitPricePiastres)}` : '';
    return `${n + 1}) ${lines} × ${i.qty}${price}`;
  });
  return [`*${business || 'فاتورة'}*`, `العميل: ${customer?.name || ''}`.trim(), `التاريخ: ${formatDate(invoice.invoiceDate)}`, '', ...rows, '',
    `الإجمالي: ${formatEGP(totals.net)}`, `المدفوع: ${formatEGP(totals.paid)}`,
    totals.remaining > 0 ? `المتبقي: ${formatEGP(totals.remaining)}` : 'الفاتورة مسددة بالكامل ✅'].join('\n');
}

const canShareFile = (file) => typeof navigator.canShare === 'function' && typeof navigator.share === 'function'
  && navigator.canShare({ files: [file] });

/** يجهّز صور الفاتورة الكاملة مسبقاً (عملية بطيئة على الهاتف، لذلك تُنفَّذ قبل الضغط). */
async function prepareInvoiceImages(data, clause) {
  const jpegs = await invoiceImages(data, clause);
  const base = `فاتورة ${safeName(data.customer?.name || 'عميل')}`;
  return { images: jpegs.map((b, i) => new File([b], jpegs.length > 1 ? `${base} ${i + 1}.jpg` : `${base}.jpg`, { type: 'image/jpeg' })) };
}

/** يحفظ الصور على الجهاز (حين لا تدعم المنصة مشاركة الملفات). */
function downloadImages(files) {
  files.forEach((f, i) => setTimeout(() => {
    const url = URL.createObjectURL(f), a = Object.assign(document.createElement('a'), { href: url, download: f.name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000);
  }, i * 400));
}

/**
 * يشارك صورة الفاتورة الكاملة عبر نافذة المشاركة الأصلية فيختار المستخدم واتساب ثم جهة الاتصال.
 * يُستدعى navigator.share بشكل متزامن داخل الضغطة (شرط المتصفحات). النتيجة:
 *  { how: 'shared' } | { how: 'cancelled' } | { how: 'unsupported' } (نُزِّلت الصورة) | { how: 'error', error }
 */
async function shareInvoiceImages(prepared) {
  const files = prepared.images;
  if (!(typeof navigator.canShare === 'function' && typeof navigator.share === 'function' && navigator.canShare({ files }))) {
    downloadImages(files);
    return { how: 'unsupported' };
  }
  try {
    await navigator.share({ files });
    return { how: 'shared' };
  } catch (error) {
    if (error?.name === 'AbortError') return { how: 'cancelled' };
    return { how: 'error', error };
  }
}

return {whatsappNumber, whatsappLink, invoiceMessage, invoiceFullText, prepareInvoiceImages, shareInvoiceImages};
})();
__m["features/invoices/invoiceView"] = (() => {
// شاشة عرض فاتورة واحدة (الدفعات والطباعة).
const {promptDialog} = __m["ui/dialog"];
const {el} = __m["core/dom"];
const {formatDate, formatEGP, nowISO} = __m["core/formatters"];
const {invoiceTotals} = __m["domain/accounting"];
const {addSnapshot} = __m["infrastructure/repositories/invoiceRepository"];
const {get, getByIndex, getKV} = __m["infrastructure/db/store"];
const {reverseRecord} = __m["infrastructure/repositories/ledgerRepository"];
const {navigate} = __m["shell/router"];
const {toast} = __m["ui/ui"];
const {getBackupFolder, printAs, savePdfCopy} = __m["features/archive/archive"];
const {openCollect} = __m["features/quickAccess/quick"];
const {clause} = __m["features/invoices/invoiceDefaults"];
const {getLayout, sheet} = __m["features/invoices/sheet"];
const {prepareInvoiceImages, shareInvoiceImages} = __m["features/invoices/whatsappShare"];

async function renderInvoice(v, params) {
  const id = params.get('id'), inv = await get('invoices', id); if (!inv) throw new Error('الفاتورة غير موجودة');
  const [customer, items, payments, snaps, cl, layout, autoPdf] = await Promise.all([get('customers', inv.customerId), getByIndex('invoiceItems', 'invoiceId', id), getByIndex('payments', 'invoiceId', id), getByIndex('printSnapshots', 'invoiceId', id), clause(), getLayout(), getKV('settings', 'autoPdf', true)]);
  items.sort((a, b) => a.lineNo - b.lineNo); payments.sort((a, b) => a.paidAt.localeCompare(b.paidAt) || a.createdAt.localeCompare(b.createdAt)); snaps.sort((a, b) => a.version - b.version);
  const current = { customer, invoice: inv, items, payments }, t = invoiceTotals(items, payments, inv), active = payments.filter(p => p.status === 'active');
  // تُفتح كل فاتورة في وضع «عرض الفاتورة» (الجدول فقط للطباعة على الورق الجاهز)، وزر «فاتورة كاملة» متاح عند الحاجة
  let mode = 'letterhead';
  const data = current, holder = el('div'), err = el('div', { className: 'err no-print' });
  const render = () => holder.replaceChildren(sheet(data, cl, { ...layout, mode }));
  render();
  // مفتاح صغير ملاصق للمعاينة: «عرض الفاتورة» (الجدول فقط) / «فاتورة كاملة»
  const segs = [['letterhead', 'عرض الفاتورة'], ['full', 'فاتورة كاملة']].map(([m, tx]) => { const b = el('button', { className: 'seg seg-sm' + (m === mode ? ' on' : ''), type: 'button', textContent: tx }); b.setAttribute('aria-pressed', String(m === mode)); b.onclick = () => { mode = m; segs.forEach(s => { s.classList.toggle('on', s === b); s.setAttribute('aria-pressed', String(s === b)); }); render(); }; return b; });
  const viewToggle = el('div', { className: 'view-toggle no-print', role: 'group' }, ...segs);
  viewToggle.setAttribute('aria-label', 'طريقة عرض الفاتورة');
  // الطباعة تحفظ لقطة من الفاتورة الحالية (تُستعمل في «طباعة بالقوالب») ثم تطبع ما هو معروض
  const printBtn = el('button', { className: 'btn prime', type: 'button', textContent: 'طباعة', onclick: async () => {
    err.textContent = '';
    const folder = autoPdf ? await getBackupFolder(true) : null;
    try {
      snaps.push(await addSnapshot({ invoiceId: id, printedAt: nowISO(), version: snaps.length + 1, snapshot: structuredClone(current) }));
      if (autoPdf) {
        try { const r = await savePdfCopy(current, cl, folder); toast(r.where === 'folder' ? `تم حفظ نسخة PDF: ${r.path}` : `تم تنزيل نسخة PDF: ${r.name}`); }
        catch (e) { err.textContent = 'تعذّر حفظ نسخة PDF، وستستمر الطباعة: ' + e.message; }
      }
      printAs(customer?.name || 'فاتورة');
    } catch (x) { err.textContent = 'تعذّر حفظ سجل الطباعة: ' + x.message; }
  } });
  // مشاركة ملف الفاتورة الكاملة (PDF أو صورة) على واتساب عبر نافذة المشاركة الأصلية.
  // الملف يُجهَّز في الخلفية فور فتح الفاتورة، لأن المتصفح لا يفتح نافذة المشاركة إلا داخل الضغطة نفسها.
  let waReady = null, waPreparing = true;
  const waStatus = el('div', { className: 'wa-status no-print' });
  waStatus.setAttribute('role', 'status');
  const mkWa = (label, title) => { const t = el('span', { textContent: label }); const b = el('button', { className: 'btn wa', type: 'button', title }, el('img', { src: 'assets/icons/whatsapp.svg', alt: '', width: 18, height: 18 }), t); return { b, t }; };
  const waImg = mkWa('مشاركة', 'إرسال الفاتورة الكاملة كصورة على واتساب'); waImg.b.classList.add('prime');
  const waRefresh = (busy) => {
    waImg.b.disabled = busy || waPreparing;
    waImg.t.textContent = busy ? 'جارٍ الفتح…' : waPreparing ? 'جارٍ تجهيز الصورة…' : 'مشاركة';
  };
  waRefresh(false);
  setTimeout(() => {
    prepareInvoiceImages(current, cl).then(p => { waReady = p; })
      .catch(e => { err.textContent = `تعذّر تجهيز ملف الفاتورة: ${e.message}`; })
      .finally(() => { waPreparing = false; waRefresh(false); if (!waReady) waImg.b.disabled = true; });
  }, 400);
  const onShare = async () => {
    err.textContent = ''; waStatus.replaceChildren();
    if (!waReady) return;
    waRefresh(true);
    try {
      const r = await shareInvoiceImages(waReady);
      if (r.how === 'unsupported') waStatus.append(el('b', { textContent: 'متصفحك لا يدعم المشاركة المباشرة. تم تنزيل صورة الفاتورة، أرفقها في واتساب من زر 📎.' }));
      if (r.how === 'error') err.textContent = `تعذّرت المشاركة (${r.error?.name || 'خطأ'}): ${r.error?.message || ''}`;
    } catch (e) { err.textContent = `تعذّرت المشاركة: ${e.message}`; } finally { waRefresh(false); }
  };
  waImg.b.onclick = onShare;
  const payList = el('div', {}, ...active.map(p => el('div', { className: 'row' }, el('span', { textContent: `${formatDate(p.paidAt)} — ${formatEGP(p.amountPiastres)} — ${p.method}` }),
    el('a', { className: 'btn light', href: `#/print?id=${id}&doc=receipt&pay=${p.id}`, textContent: 'إيصال' }),
    el('button', { className: 'btn danger', type: 'button', textContent: 'إلغاء بقيد عكسي', onclick: async () => { const r = await promptDialog({ title: 'إلغاء دفعة بقيد عكسي', message: 'سيُسجَّل قيد عكسي يُلغي أثر هذه الدفعة.', label: 'سبب الإلغاء', required: true, confirmText: 'إلغاء الدفعة', danger: true }); if (r === null) return; try { await reverseRecord('payment', p.id, r); navigate(); } catch (x) { err.textContent = x.message; } } }))));
  // الأزرار الثلاثة الأهم ظاهرة وكبيرة، والباقي داخل «المزيد»
  const collectBtn = el('button', { className: 'btn prime', type: 'button', textContent: 'تحصيل دفعة', onclick: () => openCollect(inv.customerId, id) });
  const menuItem = (href, text) => { const a = el('a', { className: 'menu-item', href, textContent: text }); a.setAttribute('role', 'menuitem'); return a; };
  const menu = el('div', { className: 'more-menu', hidden: true }, menuItem(`#/print?id=${id}`, 'طباعة بالقوالب'), menuItem(`#/invoice/edit?id=${id}`, 'تعديل الفاتورة'));
  menu.setAttribute('role', 'menu');
  const moreBtn = el('button', { className: 'btn light more-btn', type: 'button', textContent: 'المزيد ▾' });
  moreBtn.setAttribute('aria-haspopup', 'menu'); moreBtn.setAttribute('aria-expanded', 'false');
  const more = el('div', { className: 'more' }, moreBtn, menu);
  const setMenu = open => { menu.hidden = !open; moreBtn.setAttribute('aria-expanded', String(open)); };
  moreBtn.onclick = e => { e.stopPropagation(); setMenu(menu.hidden); };
  menu.onclick = () => setMenu(false);
  const outside = e => { if (!more.isConnected) { document.removeEventListener('click', outside); document.removeEventListener('keydown', esc); } else if (!more.contains(e.target)) setMenu(false); };
  const esc = e => { if (e.key === 'Escape') setMenu(false); };
  document.addEventListener('click', outside); document.addEventListener('keydown', esc);
  v.append(
    el('div', { className: 'card no-print inv-top' },
      el('div', { className: 'inv-line' }, el('a', { className: 'inv-cust', href: `#/customer?id=${inv.customerId}`, textContent: customer?.name || '—' }), el('span', { className: 'inv-date', textContent: formatDate(inv.invoiceDate) }),
        el('span', { className: 'chip ' + (t.remaining > 0 ? 'due' : 'ok'), textContent: t.remaining > 0 ? `المتبقي ${formatEGP(t.remaining)}` : 'مسددة بالكامل' })),
      el('div', { className: 'inv-actions' }, waImg.b, collectBtn, printBtn, more)),
    err, waStatus,
    el('details', { className: 'card no-print' }, el('summary', { textContent: `الدفعات (${active.length})` }), active.length ? payList : el('div', { className: 'empty', textContent: 'لا توجد دفعات.' })),
    viewToggle, holder);
  if (params?.get('print') === '1') { history.replaceState(null, '', `#/invoice?id=${id}`); setTimeout(() => printBtn.click(), 250); }
}

return {renderInvoice};
})();
__m["features/invoices/invoiceArchive"] = (() => {
const {el} = __m["core/dom"];
const {loadAll, custData, isSettled, balText} = __m["features/quickAccess/quick"];
const {invoiceTotals} = __m["domain/accounting"];
const {formatEGP, formatDate} = __m["core/formatters"];
const {normText} = __m["core/validators"];

/** الأرشيف: العملاء المسدَّدون بالكامل. يُنقل العميل إليه تلقائياً عند سداد كل مستحقاته، ويعود إلى «جميع الفواتير» تلقائياً إذا صار عليه مستحق من جديد (مثلاً فاتورة جديدة). */
async function renderArchive(v) {
  const d = await loadAll();
  const rows = d.c.filter(c => isSettled(d, c)).map(c => {
    const { inv, pay, balance } = custData(d, c), act = inv.filter(i => i.status === 'active'), ap = pay.filter(p => p.status === 'active');
    const net = act.reduce((s, i) => s + invoiceTotals(d.by[i.id] || [], [], i).net, 0), paid = ap.reduce((s, p) => s + p.amountPiastres, 0);
    return { c, balance, n: act.length, net, paid, last: ap.map(p => p.paidAt).sort().pop() || '' };
  }).sort((a, b) => b.last.localeCompare(a.last));
  const q = el('input', { type: 'search', className: 'wide', placeholder: 'ابحث في الأرشيف بالاسم أو رقم الهاتف…' }), info = el('p', { className: 'hint' }), holder = el('div');
  const draw = () => {
    const s = normText(q.value), list = rows.filter(r => !s || normText(r.c.name).includes(s) || (r.c.phone || '').includes(s));
    info.textContent = s ? `النتائج: ${list.length} من ${rows.length} عميل مؤرشف` : `عدد العملاء في الأرشيف: ${rows.length}`;
    holder.replaceChildren(list.length ? el('table', {}, el('thead', {}, el('tr', {}, ...['العميل', 'الهاتف', 'عدد الفواتير', 'إجمالي التعاقدات', 'المدفوع', 'آخر دفعة', 'الحساب', ''].map(x => el('th', { textContent: x })))),
      el('tbody', {}, ...list.map(r => el('tr', {}, el('td', {}, el('a', { href: `#/customer?id=${r.c.id}`, textContent: r.c.name })), el('td', { textContent: r.c.phone || '—' }), el('td', { textContent: String(r.n) }), el('td', { textContent: formatEGP(r.net) }), el('td', { textContent: formatEGP(r.paid) }),
        el('td', { textContent: r.last ? formatDate(r.last) : '—' }), el('td', {}, el('span', { className: 'chip ok', textContent: r.balance < 0 ? balText(r.balance) : 'مسدَّد بالكامل' })),
        el('td', {}, el('div', { className: 'acts' }, el('a', { className: 'btn', href: `#/customer?id=${r.c.id}`, textContent: 'فتح الحساب' }), el('a', { className: 'btn light', href: `#/invoices/new?customer=${r.c.id}`, textContent: 'فاتورة جديدة' })))))))
      : el('div', { className: 'empty', textContent: rows.length ? 'لا توجد نتائج مطابقة للبحث.' : 'لا يوجد عملاء مسدَّدون بالكامل بعد.' }));
  };
  q.oninput = draw;
  v.append(el('div', { className: 'card' }, q, info, holder));
  draw();
}

return {renderArchive};
})();
__m["features/invoices/feature"] = (() => {
const {getKV} = __m["infrastructure/db/store"];
const {renderNew} = __m["features/invoices/invoiceEditor"];
const {renderList} = __m["features/invoices/invoiceList"];
const {renderInvoice} = __m["features/invoices/invoiceView"];
const {renderArchive} = __m["features/invoices/invoiceArchive"];
const {applyPageNumbers} = __m["features/invoices/sheet"];

const invoicesFeature = {
  id: 'invoices',
  routes: [
    { path: '/invoices/new', title: 'إنشاء فاتورة جديدة', render: renderNew(false) },
    { path: '/invoices/exceptional', title: 'الفواتير الاستثنائية', render: renderNew(true) },
    { path: '/invoices', title: 'جميع الفواتير', render: renderList },
    { path: '/invoice', title: 'الفاتورة', render: renderInvoice, navPath: '/invoices' },
    { path: '/invoice/edit', title: 'تعديل الفاتورة', render: renderNew(false), navPath: '/invoices' },
    { path: '/archive', title: 'الأرشيف', render: renderArchive },
  ],
  nav: [
    { id: 'invoices', order: 20, label: 'الفواتير', path: '/invoices', icon: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
      sub: [
        { label: 'إنشاء فاتورة جديدة', path: '/invoices/new', order: 10 },
        { label: 'جميع الفواتير', path: '/invoices', order: 20 },
        { label: 'الفواتير الاستثنائية', path: '/invoices/exceptional', order: 30 },
      ] },
    { id: 'archive', order: 40, label: 'الأرشيف', path: '/archive', icon: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4' },
  ],
  onStart: () => getKV('settings', 'pageNumbers', false).then(applyPageNumbers).catch(() => {}),
};

return {invoicesFeature};
})();
__m["features/catalog/catalogContext"] = (() => {
// حالة شاشة الأقسام المشتركة بين لوحاتها: الإعداد الحالي، الحفظ، والرسائل.
const {el} = __m["core/dom"];
const {getConfig} = __m["domain/catalog/catalog"];
const {saveCatalog} = __m["infrastructure/catalogStore"];

/** redrawAll تُعيَّن من الشاشة بعد إنشاء اللوحات (تجنباً للاعتماد الدائري بينها وبين السياق). */
function createCatalogContext() {
  const message = el('div', { className: 'err' });
  const hint = el('div', { className: 'hint' });
  const ctx = {
    config: structuredClone(getConfig()),
    message, hint, redrawAll: () => {},
    fail(text) { message.textContent = text; hint.textContent = ''; },
    /** يحفظ الإعداد الجديد ثم يعيد رسم الشاشة، أو يعرض سبب الفشل. */
    async persist(next, done) {
      try {
        await saveCatalog(next);
        ctx.config = structuredClone(getConfig());
        ctx.fail('');
        hint.textContent = done || 'تم الحفظ';
        ctx.redrawAll();
      } catch (error) { ctx.fail('تعذّر الحفظ: ' + error.message); }
    },
  };
  return ctx;
}

/** أزرار الصفوف: عادي أو خطر. */
const rowButton = (text, onclick, danger = false) =>
  el('button', { className: danger ? 'btn danger' : 'btn', type: 'button', textContent: text, onclick });
const actionsCell = (...buttons) => el('td', {}, el('div', { className: 'acts' }, ...buttons));
const headerRow = (...titles) => el('thead', {}, el('tr', {}, ...titles.map((t) => el('th', { textContent: t }))));

return {createCatalogContext, rowButton, actionsCell, headerRow};
})();
__m["features/catalog/stylesPanel"] = (() => {
const {toastUndo} = __m["ui/ui"];
const {el} = __m["core/dom"];
const {normText} = __m["core/validators"];
const {rowButton, actionsCell, headerRow} = __m["features/catalog/catalogContext"];

const sameStyle = (a, b) => normText(a) === normText(b);

/** لوحة الاستايلات: إضافة وتعديل وحذف (لا يُحذف آخر استايل). */
function createStylesPanel(ctx) {
  const box = el('div', { className: 'card' });

  function addRow() {
    const input = el('input', { placeholder: 'استايل جديد (مثال: مودرن 2027)', maxLength: 40 });
    const add = rowButton('إضافة', async () => {
      const name = input.value.trim();
      if (!name) return ctx.fail('اكتب اسم الاستايل');
      if (ctx.config.styles.some((s) => sameStyle(s, name))) return ctx.fail('الاستايل موجود بالفعل');
      await ctx.persist({ ...ctx.config, styles: [...ctx.config.styles, name] }, 'تمت إضافة الاستايل');
    });
    return el('div', { className: 'row' }, input, add);
  }

  function editingRow(style, index) {
    const input = el('input', { value: style, maxLength: 40 });
    const save = rowButton('حفظ', async () => {
      const name = input.value.trim();
      if (!name) return ctx.fail('اسم الاستايل مطلوب');
      if (ctx.config.styles.some((other, j) => j !== index && sameStyle(other, name))) return ctx.fail('الاستايل موجود بالفعل');
      await ctx.persist({ ...ctx.config, styles: ctx.config.styles.map((s, j) => (j === index ? name : s)) }, 'تم تعديل الاستايل');
    });
    return el('tr', {}, el('td', {}, input), actionsCell(save, rowButton('إلغاء', () => draw(), true)));
  }

  function readRow(style, index) {
    const remove = rowButton('حذف', async () => {
      if (ctx.config.styles.length <= 1) return ctx.fail('لا يمكن حذف آخر استايل');
      const before = structuredClone(ctx.config);
      await ctx.persist({ ...ctx.config, styles: ctx.config.styles.filter((_, j) => j !== index) }, 'تم حذف الاستايل');
      toastUndo(`تم حذف الاستايل «${style}»`, () => ctx.persist(before, 'تم التراجع عن حذف الاستايل'));
    }, true);
    return el('tr', {}, el('td', { textContent: style }), actionsCell(rowButton('تعديل', () => draw(index)), remove));
  }

  function draw(editingIndex = -1) {
    const rows = ctx.config.styles.map((s, i) => (i === editingIndex ? editingRow(s, i) : readRow(s, i)));
    const table = el('table', {}, headerRow('الاستايل', 'إجراءات'), el('tbody', {}, ...rows));
    box.replaceChildren(el('h3', { textContent: 'الاستايلات' }), addRow(), table);
  }
  return { box, draw };
}

return {createStylesPanel};
})();
__m["features/catalog/categoriesPanel"] = (() => {
const {confirmDialog} = __m["ui/dialog"];
const {toastUndo} = __m["ui/ui"];
const {el} = __m["core/dom"];
const {DEFAULT_CATEGORIES, DEFAULT_STYLES} = __m["domain/catalog/catalog"];
const {kindLabel, categorySummary} = __m["domain/catalog/kinds/index"];
const {rowButton, actionsCell, headerRow} = __m["features/catalog/catalogContext"];

/** جدول الأقسام: النوع والقواعد يأتيان من وصف النوع نفسه، فلا يلزم تعديل هذا الملف لنوع جديد. */
function createCategoriesPanel(ctx, { editCategory }) {
  const box = el('div', { className: 'card' });

  const removeButton = (category) => rowButton('حذف', async () => {
    const before = structuredClone(ctx.config);
    await ctx.persist({ ...ctx.config, categories: ctx.config.categories.filter((c) => c.id !== category.id) }, 'تم حذف القسم');
    toastUndo(`تم حذف القسم «${category.name}»`, () => ctx.persist(before, 'تم التراجع عن حذف القسم'));
  }, true);

  const row = (category) => el('tr', {},
    el('td', { textContent: category.name }),
    el('td', { textContent: kindLabel(category.kind) }),
    el('td', { textContent: categorySummary(category) }),
    actionsCell(rowButton('تعديل', () => editCategory(category.id)), category.locked ? '' : removeButton(category)));

  const restoreDefaults = () => rowButton('استعادة الأقسام والاستايلات الافتراضية', async () => {
    const ok = await confirmDialog({
      title: 'استعادة القوائم الافتراضية', message: 'سيُستبدل ما أضفته أو عدّلته بالقوائم الافتراضية.',
      confirmText: 'استعادة', danger: true,
    });
    if (!ok) return;
    const defaults = { styles: [...DEFAULT_STYLES], categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })) };
    await ctx.persist(defaults, 'تمت استعادة القوائم الافتراضية');
  }, true);

  function draw() {
    box.replaceChildren(el('h3', { textContent: 'الأقسام' }),
      el('table', {}, headerRow('القسم', 'النوع', 'القواعد', 'إجراءات'),
        el('tbody', {}, ...ctx.config.categories.map(row))),
      restoreDefaults());
  }
  return { box, draw };
}

return {createCategoriesPanel};
})();
__m["features/catalog/kindFormSections"] = (() => {
// حقول إعداد كل نوع قسم داخل نموذج الإضافة/التعديل. نوع جديد قابل للإنشاء = عنصر جديد هنا.
// القسم: { kinds: [أنواع تعرضه], build(current) → { node, sync?(kind), apply(def, kind) } }
//   apply ترمي Error برسالة مفهومة إن كانت المدخلات غير صالحة، وإلا تكتب القيم داخل def.
const {el} = __m["core/dom"];
const {lab} = __m["ui/controls"];

const MAX_LIMIT = 100000;
const MAX_INCLUDES = 30;

const limitsSection = {
  kinds: ['count', 'size'],
  build(cur) {
    const label = el('input', { value: cur?.label || '', placeholder: 'مثل: عدد الضلف' });
    const min = el('input', { type: 'number', min: 1, value: cur?.min ?? 1 });
    const max = el('input', { type: 'number', min: 1, value: cur?.max ?? 10 });
    const unit = el('input', { value: cur?.unit || '', placeholder: 'مثل: ضلفة' });
    const typed = el('input', { type: 'checkbox', checked: cur ? cur.input === 'typed' : false });
    const unitField = lab('الوحدة', unit);
    const typedField = el('label', {}, typed, ' إدخال العدد بالكتابة (بدل أزرار الاختيار)');
    const sizeUnit = el('select', {},
      el('option', { value: 'cm', textContent: 'سنتيمتر (سم)' }), el('option', { value: 'm', textContent: 'متر (1.50 = متر ونصف)' }));
    sizeUnit.value = cur?.sizeUnit === 'm' ? 'm' : 'cm';
    const sizeUnitField = lab('وحدة المقاس', sizeUnit);
    const minField = lab('الحد الأدنى', min);
    const maxField = lab('الحد الأقصى', max);
    const node = el('div', { className: 'row' },
      lab('اسم الحقل', label), minField, maxField, sizeUnitField, unitField, typedField);
    return {
      node,
      sync(kind) {
        // المقاس بالسنتيمتر حر دائماً: لا حدّ أدنى ولا أقصى، فنخفي الحدين
        minField.hidden = kind === 'size'; maxField.hidden = kind === 'size';
        sizeUnitField.hidden = kind !== 'size';
        unitField.hidden = kind !== 'count'; typedField.hidden = kind !== 'count';
      },
      apply(def, kind) {
        if (!label.value.trim()) throw new Error('اسم الحقل مطلوب');
        if (kind === 'size') {
          delete def.min; delete def.max;
          Object.assign(def, { label: label.value.trim(), sizeUnit: sizeUnit.value });
          return;
        }
        const low = Number(min.value);
        const high = Number(max.value);
        if (!Number.isInteger(low) || !Number.isInteger(high) || low < 1 || high < low || high > MAX_LIMIT) {
          throw new Error('الحدان أعداد صحيحة: الأدنى 1 على الأقل، والأقصى لا يقل عن الأدنى');
        }
        Object.assign(def, { label: label.value.trim(), min: low, max: high });
        if (kind === 'count') Object.assign(def, { unit: unit.value.trim(), input: typed.checked ? 'typed' : 'chips' });
      },
    };
  },
};

const fixedSection = {
  kinds: ['fixed'],
  build(cur) {
    const text = el('input', { value: cur?.text || '', placeholder: 'النص الثابت الذي يُطبع في الفاتورة' });
    return {
      node: el('div', { className: 'row' }, lab('النص', text)),
      apply(def) {
        if (!text.value.trim()) throw new Error('النص الثابت مطلوب');
        def.text = text.value.trim();
      },
    };
  },
};

const includesSection = {
  kinds: ['includes'],
  build(cur) {
    const usesStyle = el('input', { type: 'checkbox', checked: !!cur?.usesStyle });
    const list = el('textarea', {
      rows: 5, className: 'wide', placeholder: 'اكتب كل مشتمل في سطر', value: (cur?.includes || []).join('\n'),
    });
    return {
      node: el('div', {}, el('label', {}, usesStyle, ' يطلب اختيار الاستايل'), lab('المشتملات (سطر لكل مشتمل)', list)),
      apply(def) {
        const names = [...new Set(list.value.split('\n').map((x) => x.trim()).filter(Boolean))];
        if (!names.length) throw new Error('اكتب مشتملاً واحداً على الأقل');
        if (names.length > MAX_INCLUDES) throw new Error(`الحد الأقصى ${MAX_INCLUDES} مشتملاً`);
        Object.assign(def, { includes: names, usesStyle: usesStyle.checked });
      },
    };
  },
};

const KIND_FORM_SECTIONS = [limitsSection, fixedSection, includesSection];

return {KIND_FORM_SECTIONS};
})();
__m["features/catalog/categoryForm"] = (() => {
const {el} = __m["core/dom"];
const {normText} = __m["core/validators"];
const {uid} = __m["core/formatters"];
const {creatableKinds} = __m["domain/catalog/kinds/index"];
const {lab} = __m["ui/controls"];
const {rowButton} = __m["features/catalog/catalogContext"];
const {KIND_FORM_SECTIONS} = __m["features/catalog/kindFormSections"];

/** نموذج إضافة قسم جديد أو تعديل قسم قائم. حقول كل نوع تأتي من kindFormSections. */
function createCategoryForm(ctx) {
  const box = el('div', { className: 'card' });

  function draw(editId = null) {
    const cur = editId ? ctx.config.categories.find((c) => c.id === editId) : null;
    const creatable = creatableKinds();
    const name = el('input', { value: cur?.name || '', maxLength: 40, placeholder: 'اسم القسم' });
    const kindSelect = el('select', { disabled: !!cur }, ...creatable.map((k) => el('option', { value: k.id, textContent: k.label })));
    if (cur && creatable.some((k) => k.id === cur.kind)) kindSelect.value = cur.kind;
    const kindNow = () => (cur ? cur.kind : kindSelect.value);

    const sections = KIND_FORM_SECTIONS.map((section) => ({ section, ...section.build(cur) }));
    const sync = () => sections.forEach((s) => { s.node.hidden = !s.section.kinds.includes(kindNow()); s.sync?.(kindNow()); });
    kindSelect.onchange = sync;
    sync();

    /** يبني تعريف القسم من النموذج أو يرمي خطأً مفهوماً. */
    function readDefinition() {
      const trimmed = name.value.trim();
      if (!trimmed) throw new Error('اسم القسم مطلوب');
      const duplicate = ctx.config.categories.some((c) => c.id !== cur?.id && normText(c.name) === normText(trimmed));
      if (duplicate) throw new Error('يوجد قسم بنفس الاسم');
      const kind = kindNow();
      const def = { ...(cur || {}), id: cur?.id || 'c_' + uid().slice(0, 8), name: trimmed, kind };
      sections.filter((s) => s.section.kinds.includes(kind)).forEach((s) => s.apply(def, kind));
      return def;
    }
    const save = rowButton(cur ? 'حفظ التعديلات' : 'إضافة القسم', async () => {
      try {
        const def = readDefinition();
        const categories = cur ? ctx.config.categories.map((c) => (c.id === cur.id ? def : c)) : [...ctx.config.categories, def];
        await ctx.persist({ ...ctx.config, categories }, cur ? 'تم تعديل القسم' : 'تمت إضافة القسم');
      } catch (error) { ctx.fail(error.message); }
    });

    box.replaceChildren(el('h3', { textContent: cur ? `تعديل القسم: ${cur.name}` : 'إضافة قسم جديد' }),
      el('div', { className: 'row' }, lab('اسم القسم', name), cur ? '' : lab('نوع القسم', kindSelect)),
      ...sections.map((s) => s.node),
      el('div', { className: 'actions' }, save, cur ? rowButton('إلغاء التعديل', () => draw(), true) : ''));
  }
  return { box, draw };
}

return {createCategoryForm};
})();
__m["features/catalog/catalogAdmin"] = (() => {
// شاشة الأقسام والاستايلات: تجمع اللوحات الثلاث (الاستايلات، الأقسام، نموذج القسم) حول سياق مشترك.
const {loadCatalog} = __m["infrastructure/catalogStore"];
const {createCatalogContext} = __m["features/catalog/catalogContext"];
const {createStylesPanel} = __m["features/catalog/stylesPanel"];
const {createCategoriesPanel} = __m["features/catalog/categoriesPanel"];
const {createCategoryForm} = __m["features/catalog/categoryForm"];

async function renderCatalog(view) {
  await loadCatalog();
  const ctx = createCatalogContext();
  const styles = createStylesPanel(ctx);
  const form = createCategoryForm(ctx);
  const editCategory = (id) => { form.draw(id); form.box.scrollIntoView({ behavior: 'smooth' }); };
  const categories = createCategoriesPanel(ctx, { editCategory });

  ctx.redrawAll = () => { styles.draw(); categories.draw(); form.draw(); };
  ctx.redrawAll();
  view.append(ctx.message, ctx.hint, styles.box, categories.box, form.box);
}

return {renderCatalog};
})();
__m["features/catalog/feature"] = (() => {
const {renderCatalog} = __m["features/catalog/catalogAdmin"];

const catalogFeature = {
  id: 'catalog',
  routes: [{ path: '/catalog', title: 'الأقسام والاستايلات', render: renderCatalog }],
  navSub: [{ parent: 'settings', label: 'الأقسام والاستايلات', path: '/catalog', order: 20 }],
};

return {catalogFeature};
})();
__m["infrastructure/printerStore"] = (() => {
// مقاسات الورق وتعريفات الطابعات وإعداداتها الافتراضية. تُحفظ في مخزن الإعدادات (ضمن النسخ الاحتياطي).
const {getKV, setKV} = __m["infrastructure/db/store"];
const {uid} = __m["core/formatters"];

const BUILTIN_PAPERS = [
  { id: 'A4', name: 'A4', w: 210, h: 297 }, { id: 'A5', name: 'A5', w: 148, h: 210 }, { id: 'A6', name: 'A6', w: 105, h: 148 },
  { id: 'Letter', name: 'Letter', w: 215.9, h: 279.4 }, { id: 'Legal', name: 'Legal', w: 215.9, h: 355.6 },
  { id: 'T80', name: 'حراري 80mm (رول)', w: 80, h: 0, roll: true }, { id: 'T58', name: 'حراري 58mm (رول)', w: 58, h: 0, roll: true },
];
const PRINTER_TYPES = [['laser', 'Laser Printer'], ['inkjet', 'Inkjet Printer'], ['dotmatrix', 'Dot Matrix Printer'], ['thermal80', 'Thermal Printer 80mm'], ['thermal58', 'Thermal Printer 58mm']];
const FEEDS = [['sheet', 'ورق مفرد'], ['continuous', 'ورق متصل'], ['roll', 'رول حراري'], ['manual', 'تغذية يدوية']];
const DOC_TYPES = [['quote', 'عرض سعر'], ['sales', 'فاتورة مبيعات'], ['contract', 'عقد اتفاق / تصنيع'], ['workorder', 'أمر شغل'], ['receipt', 'إيصال قبض'], ['delivery', 'إذن تسليم وتركيب']];
const docTypeName = id => (DOC_TYPES.find(d => d[0] === id) || [0, id])[1];

const newProfile = (o = {}) => ({ id: uid(), name: 'طابعة جديدة', type: 'laser', paperId: 'A4', orientation: 'portrait', feed: 'sheet', copies: 1, margins: { top: 0, right: 0, bottom: 0, left: 0 }, fontScale: 100, calib: {}, escpos: { cutter: false, drawer: false }, ...o });
const DEFAULT_PROFILES = () => [
  newProfile({ id: 'pr-laser', name: 'ليزر A4', type: 'laser' }),
  newProfile({ id: 'pr-inkjet', name: 'انكجت A4', type: 'inkjet' }),
  newProfile({ id: 'pr-dot', name: 'نقطية (دوت ماتريكس) A4', type: 'dotmatrix', feed: 'continuous' }),
  newProfile({ id: 'pr-t80', name: 'حرارية 80mm', type: 'thermal80', paperId: 'T80', feed: 'roll' }),
  newProfile({ id: 'pr-t58', name: 'حرارية 58mm', type: 'thermal58', paperId: 'T58', feed: 'roll' }),
];
async function getPapers() { return [...BUILTIN_PAPERS, ...(await getKV('settings', 'printPapers', []))]; }
const saveCustomPapers = list => setKV('settings', 'printPapers', list);
async function getProfiles() { const l = await getKV('settings', 'printProfiles', null); if (l) return l; const d = DEFAULT_PROFILES(); await setKV('settings', 'printProfiles', d); return d; }
const saveProfiles = list => setKV('settings', 'printProfiles', list);
/** { [docType]: { templateId, profileId } } */
const getPrintDefaults = () => getKV('settings', 'printDefaults', {});
const savePrintDefaults = d => setKV('settings', 'printDefaults', d);
/** أبعاد الورق بعد الاتجاه. الرول: الارتفاع 0 = تلقائي حسب المحتوى */
function paperSize(paper, orientation = 'portrait') {
  const w = paper.w, h = paper.h; if (paper.roll || !h) return { w, h: 0, roll: true };
  return orientation === 'landscape' ? { w: Math.max(w, h), h: Math.min(w, h), roll: false } : { w: Math.min(w, h), h: Math.max(w, h), roll: false };
}
/** معايرة الطابعة لمقاس ورق محدد: إزاحة X/Y بالمليمتر + معامل قياس % (100 = بلا تغيير) */
const getCalib = (profile, paperId) => ({ dx: 0, dy: 0, sx: 100, sy: 100, ...(profile?.calib?.[paperId] || {}) });

return {BUILTIN_PAPERS, PRINTER_TYPES, FEEDS, DOC_TYPES, docTypeName, newProfile, getPapers, saveCustomPapers, getProfiles, saveProfiles, getPrintDefaults, savePrintDefaults, paperSize, getCalib};
})();
__m["features/printing/templates"] = (() => {
// نموذج قالب الطباعة + القوالب الأصلية + التخزين. كل المواضع والأبعاد بالمليمتر (محفوظة كما هي بلا تحويل للبكسل).
const {getKV, setKV} = __m["infrastructure/db/store"];
const {uid, nowISO} = __m["core/formatters"];
const {DOC_TYPES} = __m["infrastructure/printerStore"];

const DEFAULT_THEME = { navy: '#102C49', dark: '#091C32', gold: '#D6AA3C', goldDark: '#B78A25', goldLight: '#E9D9B0', white: '#FFFFFF', bgLight: '#F8F8F6', text: '#13263F', muted: '#6B7280' };
const THEME_LABELS = { navy: 'الكحلي (الأساسي)', dark: 'الكحلي الداكن', gold: 'الذهبي', goldDark: 'الذهبي الداكن', goldLight: 'الذهبي الفاتح', white: 'الأبيض', bgLight: 'الخلفية الفاتحة', text: 'لون النص', muted: 'النص الخافت' };
const FONTS = ['Tahoma', 'Segoe UI', 'Arial', 'Times New Roman', 'Courier New', 'Traditional Arabic', 'Simplified Arabic'];
const TYPE_NAMES = { text: 'نص ثابت', field: 'حقل بيانات', logo: 'شعار المعرض', image: 'صورة', items: 'جدول الأصناف', payments: 'سجل الدفعات', totals: 'الإجماليات', terms: 'الشروط والأحكام', line: 'خط فاصل', rect: 'مستطيل / خلفية', qr: 'QR Code', signature: 'توقيع / ختم', pagenum: 'ترقيم الصفحات' };
const ITEM_COLS = [['no', 'م', 5], ['cat', 'الصنف', 14], ['spec', 'المواصفات والتفاصيل', 36], ['size', 'المقاسات', 17], ['qty', 'الكمية', 8], ['price', 'سعر الوحدة', 10], ['total', 'الإجمالي', 10]];
const PAY_COLS = [['date', 'التاريخ', 22], ['amount', 'المبلغ', 22], ['method', 'طريقة الدفع', 20], ['receipt', 'سند القبض', 16], ['notes', 'ملاحظات', 20]];
const BUILTIN_REV = 3; // يزيد عند تغيير التصميم الأصلي: القوالب الأصلية غير المعدَّلة تُرقّى تلقائياً
const BASE_STYLE = { pat: false, fs: 10, ff: 'Tahoma', bold: false, color: '@text', bg: '', align: 'right', dir: 'rtl', va: 'top', bw: 0, bc: '@gold', br: 0, pad: 0, lh: 1.35, opacity: 1 };
const TYPE_DEF = {
  text: { w: 60, h: 10, props: { text: 'نص', fit: false } }, field: { w: 80, h: 7, props: { field: 'customer.name', label: 'اسم العميل: ' } },
  logo: { w: 28, h: 28, props: { circle: true } }, image: { w: 30, h: 30, props: { src: '' } },
  items: {
    w: 190, h: 130, style: { fs: 9 },
    props: {
      cols: ITEM_COLS.map(([k, l, w]) => ({ k, l, w, v: true })),
      zebra: true, autoHidePrice: true, shrink: false, fill: false, sizeUnit: 'cm',
    },
  },
  payments: { w: 190, h: 22, grow: true, style: { fs: 9 }, props: { cols: PAY_COLS.map(([k, l, w]) => ({ k, l, w, v: k !== 'receipt' })), title: 'سجل الدفعات المسددة' } },
  totals: { w: 88, h: 24, style: { fs: 10 }, props: { rows: { net: true, paid: true, remaining: true, credit: true }, words: false } },
  terms: { w: 96, h: 24, style: { fs: 8 }, props: { title: 'شروط البيع والتسليم', sections: ['clause', 'payment', 'delivery', 'manufacturing', 'sizeChange', 'cancel', 'notes'], fit: true } },
  line: { w: 190, h: 0.7, style: { bg: '@gold' }, props: {} }, rect: { w: 40, h: 20, style: { bw: 0.3 }, props: {} },
  qr: { w: 22, h: 22, props: { text: '{biz.name} - {biz.phone}' } }, signature: { w: 44, h: 18, style: { fs: 9, align: 'center' }, props: { label: 'توقيع العميل', kind: 'line' } },
  pagenum: { w: 40, h: 6, style: { fs: 8, align: 'center', color: '@muted' }, props: { text: 'صفحة {page} من {pages}' } },
};
const ELEMENT_TYPES = Object.keys(TYPE_DEF);
function newElement(type, over = {}) {
  const d = TYPE_DEF[type]; if (!d) throw new Error('نوع عنصر غير معروف: ' + type);
  const { style = {}, props = {}, ...rest } = over;
  return { id: uid(), type, name: TYPE_NAMES[type], x: 20, y: 20, w: d.w, h: d.h, z: 1, visible: true, page: 'all', flow: false, grow: !!d.grow, ...rest, style: { ...BASE_STYLE, ...(d.style || {}), ...style }, props: structuredClone({ ...d.props, ...props }) };
}

/* ---------- القوالب الأصلية ---------- */
const META = {
  quote: { title: 'عرض سعر', id: 'tpl-quote', sigs: ['موافقة العميل', 'اعتماد الإدارة'], totals: ['net'], payments: false, terms: true },
  sales: { title: 'فاتورة مبيعات', id: 'tpl-sales', sigs: ['توقيع العميل', 'توقيع مسؤول المبيعات', 'اعتماد الإدارة', 'ختم المعرض'], totals: ['net', 'paid', 'remaining'], payments: true, terms: true },
  contract: { title: 'عقد اتفاق وتصنيع', id: 'tpl-contract', sigs: ['توقيع العميل', 'اعتماد الإدارة', 'ختم المعرض'], totals: ['net', 'paid', 'remaining'], payments: true, terms: true, bigTerms: true },
  workorder: { title: 'أمر شغل', id: 'tpl-workorder', sigs: ['مسؤول الورشة', 'اعتماد الإدارة'], totals: [], payments: false, terms: false, noPrice: true },
  delivery: { title: 'إذن تسليم وتركيب', id: 'tpl-delivery', sigs: ['توقيع العميل (المستلم)', 'المندوب / فني التركيب', 'اعتماد الإدارة'], totals: [], payments: false, terms: false, noPrice: true, ack: 'أقرّ باستلام الأصناف الموضحة أعلاه بحالة جيدة وسليمة.' },
};
const hdr = (title) => [
  newElement('rect', { name: 'شريط الهيدر', x: 10, y: 6, w: 190, h: 36, style: { bg: '@navy', pat: true, br: 2 } }),
  newElement('logo', { name: 'الشعار', x: 14, y: 8.5, w: 31, h: 31 }),
  newElement('field', { name: 'اسم المعرض', x: 50, y: 9, w: 146, h: 11, props: { field: 'biz.name', label: '' }, style: { fs: 18, bold: true, color: '@white', align: 'center', va: 'middle' } }),
  newElement('line', { name: 'خط يمين', x: 148, y: 24.6, w: 36, h: 0.3, style: { bg: '@goldLight' } }),
  newElement('text', { name: 'للأثاث المنزلي', x: 100, y: 21.6, w: 46, h: 6, props: { text: 'للأثاث المنزلي' }, style: { fs: 11, bold: true, color: '@goldLight', align: 'center', va: 'middle' } }),
  newElement('line', { name: 'خط يسار', x: 62, y: 24.6, w: 36, h: 0.3, style: { bg: '@goldLight' } }),
  newElement('text', { name: 'شعار الجودة', x: 50, y: 29.5, w: 146, h: 6, props: { text: 'جودة .. أناقة .. تصاميم عصرية' }, style: { fs: 9.5, color: '@white', align: 'center', va: 'middle' } }),
  newElement('line', { name: 'خط ذهبي', x: 10, y: 42, w: 190, h: 0.7 }), newElement('line', { name: 'خط ذهبي رفيع', x: 10, y: 43.8, w: 190, h: 0.25, style: { bg: '@goldLight' } }),
  newElement('text', { name: 'عنوان المستند', x: 60, y: 46, w: 90, h: 7, props: { text: title }, style: { fs: 13, bold: true, color: '@navy', align: 'center', va: 'middle' } }),
  newElement('rect', { name: 'شريط البيانات', x: 10, y: 54, w: 190, h: 15, style: { bg: '@bgLight', bw: 0, br: 1.5 } }), newElement('line', { name: 'حد الشريط', x: 198.8, y: 54, w: 1.2, h: 15 }),
  newElement('field', { name: 'اسم العميل', x: 105, y: 55.2, w: 92, h: 6, props: { field: 'customer.name', label: 'اسم العميل: ' }, style: { fs: 10.5 } }),
  newElement('field', { name: 'هاتف العميل', x: 105, y: 62.2, w: 92, h: 6, props: { field: 'customer.phone', label: 'الهاتف: ' }, style: { fs: 10.5 } }),
  newElement('field', { name: 'التاريخ', x: 12, y: 55.2, w: 90, h: 6, props: { field: 'invoice.date', label: 'التاريخ: ' }, style: { fs: 10.5 } }),
  newElement('field', { name: 'رقم المستند', x: 12, y: 62.2, w: 90, h: 6, visible: false, props: { field: 'doc.no', label: 'رقم المستند: ' }, style: { fs: 10.5 } }),
].map(e => ({ ...e, page: ['اسم العميل', 'هاتف العميل', 'التاريخ', 'رقم المستند', 'شريط البيانات', 'حد الشريط', 'عنوان المستند'].includes(e.name) ? 'first' : 'all' }));
const ftr = () => [
  newElement('line', { name: 'خط التذييل', x: 10, y: 277, w: 190, h: 0.5, page: 'last' }),
  newElement('field', { name: 'هاتف التذييل', x: 112, y: 280, w: 88, h: 6, page: 'last', props: { field: 'biz.phone', label: 'للتواصل: ' }, style: { fs: 9, color: '@navy', bold: true } }),
  newElement('field', { name: 'عنوان التذييل', x: 30, y: 280, w: 80, h: 6, page: 'last', props: { field: 'biz.address', label: '' }, style: { fs: 8.5, color: '@muted', align: 'center' } }),
  newElement('field', { name: 'رسالة ختامية', x: 30, y: 286, w: 140, h: 6, page: 'last', props: { field: 'biz.footer', label: '' }, style: { fs: 8.5, color: '@goldDark', align: 'center' } }),
  newElement('qr', { name: 'QR Code', x: 10, y: 279, w: 15, h: 15, page: 'last', visible: false }),
  newElement('pagenum', { name: 'ترقيم الصفحات', x: 85, y: 291, w: 40, h: 5, page: 'all' }),
];
function standard(kind) {
  const m = META[kind], els = [...hdr(m.title)];
  const cols = TYPE_DEF.items.props.cols.map(c => ({ ...c, v: !(m.noPrice && (c.k === 'price' || c.k === 'total')) }));
  const big = m.bigTerms, th = big ? 94 : 124;
  els.push(newElement('items', {
    name: 'جدول الأصناف', x: 10, y: 74, w: 190, h: th, flow: false, props: { cols, shrink: false, fill: true },
  }));
  let y = 74 + th + 4;
  if (m.payments) { els.push(newElement('payments', { name: 'سجل الدفعات', x: 10, y, h: 22, flow: true, page: 'last' })); y += 26; }
  const rows = { net: m.totals.includes('net'), paid: m.totals.includes('paid'), remaining: m.totals.includes('remaining'), credit: m.totals.includes('remaining') };
  if (m.totals.length) els.push(newElement('totals', { name: 'الإجماليات', x: 10, y, w: 88, h: 8 * m.totals.length, flow: true, page: 'last', props: { rows } }));
  if (m.ack) els.push(newElement('text', { name: 'إقرار', x: 10, y, w: 190, h: 8, flow: true, page: 'last', props: { text: m.ack }, style: { fs: 10, bold: true, color: '@navy' } }));
  if (m.terms) els.push(newElement('terms', { name: 'الشروط والأحكام', x: m.totals.length ? 104 : 10, y, w: m.totals.length ? 96 : 190, h: big ? 52 : 24, flow: true, page: 'last' }));
  const sy = big ? 256 : 256, n = m.sigs.length, gap = 4, w = (190 - gap * (n - 1)) / n;
  m.sigs.forEach((label, i) => els.push(newElement('signature', { name: 'توقيع: ' + label, x: 10 + (n - 1 - i) * (w + gap), y: sy, w, h: 18, flow: true, page: 'last', props: { label, kind: label.includes('ختم') ? 'stamp' : 'line' } })));
  els.push(...ftr());
  return finish(kind, m.title, m.id, kind, { id: 'A4', w: 210, h: 297, orientation: 'portrait' }, els);
}
function receipt() {
  const els = hdr('إيصال قبض').filter(e => !['رقم المستند'].includes(e.name));
  els.forEach(e => { if (e.name === 'اسم العميل' || e.name === 'هاتف العميل' || e.name === 'التاريخ' || e.name === 'شريط البيانات' || e.name === 'حد الشريط') e.visible = false; });
  els.push(newElement('text', { name: 'نص الإيصال', x: 10, y: 57, w: 190, h: 40, props: { text: 'استلمنا من السيد / {customer.name}\nمبلغاً وقدره: {pay.amount}  ({pay.words})\nبتاريخ: {pay.date}      طريقة الدفع: {pay.method}\nعن فاتورة بإجمالي {money.net} — المتبقي بعد هذه الدفعة: {money.remaining}' }, style: { fs: 13, lh: 2, color: '@navy', bw: 0.3, bc: '@goldLight', pad: 3, br: 2, bg: '@bgLight' } }));
  els.push(newElement('signature', { name: 'توقيع المستلم', x: 150, y: 106, w: 50, h: 18, props: { label: 'توقيع المستلم', kind: 'line' } }), newElement('signature', { name: 'ختم المعرض', x: 90, y: 106, w: 50, h: 18, props: { label: 'ختم المعرض', kind: 'stamp' } }));
  els.push(newElement('line', { name: 'خط التذييل', x: 10, y: 130, w: 190, h: 0.5, page: 'last' }), newElement('field', { name: 'هاتف التذييل', x: 112, y: 133, w: 88, h: 6, page: 'last', props: { field: 'biz.phone', label: 'للتواصل: ' }, style: { fs: 9, color: '@navy', bold: true } }), newElement('field', { name: 'رسالة ختامية', x: 10, y: 133, w: 100, h: 6, page: 'last', props: { field: 'biz.footer', label: '' }, style: { fs: 8.5, color: '@goldDark', align: 'left' } }));
  return finish('receipt', 'إيصال قبض', 'tpl-receipt', 'receipt', { id: 'A5', w: 210, h: 148, orientation: 'landscape' }, els);
}
function roll(width) {
  const W = width, k = W === 80 ? 1 : 0.9, c = (name, f) => f;
  const els = [
    newElement('logo', { name: 'الشعار', x: (W - 18) / 2, y: 3, w: 18, h: 18 }),
    newElement('field', { name: 'اسم المعرض', x: 2, y: 22, w: W - 4, h: 8, props: { field: 'biz.name', label: '' }, style: { fs: 10 * k, bold: true, color: '@navy', align: 'center' } }),
    newElement('field', { name: 'هاتف المعرض', x: 2, y: 30, w: W - 4, h: 5, props: { field: 'biz.phone', label: '' }, style: { fs: 8, align: 'center' } }),
    newElement('line', { name: 'فاصل', x: 2, y: 36, w: W - 4, h: 0.3, style: { bg: '@text' } }),
    newElement('field', { name: 'اسم العميل', x: 2, y: 38, w: W - 4, h: 5, props: { field: 'customer.name', label: 'العميل: ' }, style: { fs: 8 } }),
    newElement('field', { name: 'التاريخ', x: 2, y: 43, w: W - 4, h: 5, props: { field: 'invoice.date', label: 'التاريخ: ' }, style: { fs: 8 } }),
    newElement('items', { name: 'الأصناف', x: 2, y: 50, w: W - 4, h: 60, flow: true, style: { fs: 7 }, props: { shrink: true, zebra: false, cols: [{ k: 'no', l: 'م', w: 6, v: false }, { k: 'cat', l: 'الصنف', w: 28, v: true }, { k: 'spec', l: 'التفاصيل', w: 40, v: true }, { k: 'size', l: 'المقاس', w: 14, v: false }, { k: 'qty', l: 'ك', w: 8, v: true }, { k: 'price', l: 'السعر', w: 12, v: false }, { k: 'total', l: 'الإجمالي', w: 24, v: true }] } }),
    newElement('totals', { name: 'الإجماليات', x: 2, y: 114, w: W - 4, h: 24, flow: true, style: { fs: 9 } }),
    newElement('field', { name: 'رسالة ختامية', x: 2, y: 140, w: W - 4, h: 5, flow: true, props: { field: 'biz.footer', label: '' }, style: { fs: 8, align: 'center' } }),
  ];
  return finish(`thermal${W}`, `فاتورة حرارية ${W}mm`, `tpl-thermal${W}`, 'sales', { id: W === 80 ? 'T80' : 'T58', w: W, h: 0, orientation: 'portrait', roll: true, ch: 200 }, els);
}
function finish(key, name, id, docType, paper, elements) {
  // rev/edited: انظر BUILTIN_REV
  elements.forEach((e, i) => { e.z = i + 1; });
  return { id, key, name, docType, builtin: true, rev: BUILTIN_REV, edited: false, v: 1, updatedAt: nowISO(), paper, theme: { ...DEFAULT_THEME }, bg: { has: false, visible: true, opacity: 0.45, printIt: false, x: 0, y: 0, w: paper.w, h: paper.h }, opts: { sizeUnit: 'cm', showEmpty: false }, calib: { dx: 0, dy: 0 }, elements };
}
const builtinTemplates = () => [standard('quote'), standard('sales'), standard('contract'), standard('workorder'), receipt(), standard('delivery'), roll(80), roll(58)];

/* ---------- تحقق وتطبيع (للاستيراد والترقية) ---------- */
const num = (v, d, lo = -5000, hi = 5000) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
function normalizeTemplate(t) {
  if (!t || typeof t !== 'object' || !Array.isArray(t.elements)) throw new Error('ملف القالب غير صالح');
  const p = t.paper || {}, paper = { id: String(p.id || 'custom'), w: num(p.w, 210, 20, 2000), h: p.roll ? 0 : num(p.h, 297, 20, 5000), orientation: p.orientation === 'landscape' ? 'landscape' : 'portrait', roll: !!p.roll, ch: num(p.ch, 200, 50, 2000) }; // ch: ارتفاع لوحة التصميم للرول
  const els = t.elements.filter(e => e && ELEMENT_TYPES.includes(e.type)).map((e, i) => {
    const base = newElement(e.type);
    return { ...base, id: String(e.id || base.id), name: String(e.name || base.name).slice(0, 60), x: num(e.x, 0), y: num(e.y, 0), w: Math.max(0.1, num(e.w, base.w, 0, 5000)), h: Math.max(0, num(e.h, base.h, 0, 5000)), z: num(e.z, i + 1), visible: e.visible !== false, page: ['all', 'first', 'last'].includes(e.page) ? e.page : 'all', flow: !!e.flow, grow: !!e.grow, style: { ...base.style, ...(e.style || {}) }, props: { ...base.props, ...(e.props || {}) } };
  });
  return { id: String(t.id || uid()), key: t.key || '', name: String(t.name || 'قالب').slice(0, 80), docType: DOC_TYPES.some(d => d[0] === t.docType) ? t.docType : 'sales', builtin: !!t.builtin, rev: num(t.rev, 1, 0, 1000), edited: !!t.edited, v: 1, updatedAt: t.updatedAt || nowISO(), paper, theme: { ...DEFAULT_THEME, ...(t.theme || {}) }, bg: { has: !!t.bg?.has, visible: t.bg?.visible !== false, opacity: num(t.bg?.opacity, 0.45, 0, 1), printIt: !!t.bg?.printIt, x: num(t.bg?.x, 0), y: num(t.bg?.y, 0), w: num(t.bg?.w, paper.w, 1, 5000), h: num(t.bg?.h, paper.h || 297, 1, 5000) }, opts: { sizeUnit: t.opts?.sizeUnit === 'm' ? 'm' : 'cm', showEmpty: !!t.opts?.showEmpty }, calib: { dx: num(t.calib?.dx, 0, -50, 50), dy: num(t.calib?.dy, 0, -50, 50) }, elements: els };
}

/* ---------- التخزين: القوالب منفصلة تماماً عن الفواتير والعملاء ---------- */
async function getTemplates() {
  const saved = await getKV('settings', 'printTemplates', null), list = saved ? saved.map(normalizeTemplate) : [], fresh = builtinTemplates();
  let changed = false; list.forEach((t, i) => { const f = fresh.find(b => b.id === t.id); if (f && t.builtin && !t.edited && t.rev < BUILTIN_REV) { list[i] = f; changed = true; } });
  const have = new Set(list.map(t => t.id)), add = fresh.filter(b => !have.has(b.id));
  if (!saved || add.length || changed) { list.push(...add); await setKV('settings', 'printTemplates', list); }
  return list;
}
async function getTemplate(id) { return (await getTemplates()).find(t => t.id === id) || null; }
async function saveTemplate(t, markEdited = true) {
  const list = await getTemplates(), n = normalizeTemplate({ ...t, updatedAt: nowISO(), edited: t.builtin ? markEdited : false }), i = list.findIndex(x => x.id === n.id);
  if (i >= 0) list[i] = n; else list.push(n); await setKV('settings', 'printTemplates', list); return n;
}
async function deleteTemplate(id) {
  const list = await getTemplates(), t = list.find(x => x.id === id); if (!t) return; if (t.builtin) throw new Error('القوالب الأصلية لا تُحذف (يمكن استعادتها أو نسخها)');
  await setKV('settings', 'printTemplates', list.filter(x => x.id !== id)); await setBg(id, null);
}
async function duplicateTemplate(id, name) {
  const t = await getTemplate(id); if (!t) throw new Error('القالب غير موجود');
  const c = structuredClone(t); c.id = uid(); c.builtin = false; c.key = ''; c.name = name || `${t.name} (نسخة)`; c.elements.forEach(e => { e.id = uid(); });
  const saved = await saveTemplate(c); const bg = await getBg(id); if (bg) await setBg(saved.id, bg); return saved;
}
async function restoreBuiltin(id) {
  const orig = builtinTemplates().find(b => b.id === id); if (!orig) throw new Error('ليس قالباً أصلياً'); await saveTemplate(orig, false); await setBg(id, null); return orig;
}
const getBg = id => getKV('settings', 'printBg:' + id, null);
const setBg = (id, dataUrl) => setKV('settings', 'printBg:' + id, dataUrl || null);
async function exportTemplateJSON(id) { const t = await getTemplate(id); return JSON.stringify({ kind: 'print-template', version: 1, template: t, bgData: await getBg(id) }); }
async function importTemplateJSON(text) {
  let o; try { o = JSON.parse(text); } catch { throw new Error('الملف ليس JSON صالحاً'); }
  if (o.kind !== 'print-template' || !o.template) throw new Error('هذا الملف ليس قالب طباعة');
  const t = normalizeTemplate(o.template); t.id = uid(); t.builtin = false; t.key = ''; t.name = t.name + ' (مستورد)'; t.elements.forEach(e => { e.id = uid(); });
  const saved = await saveTemplate(t); if (typeof o.bgData === 'string' && o.bgData.startsWith('data:image/')) await setBg(saved.id, o.bgData); return saved;
}

return {THEME_LABELS, FONTS, TYPE_NAMES, newElement, normalizeTemplate, getTemplates, getTemplate, saveTemplate, deleteTemplate, duplicateTemplate, restoreBuiltin, getBg, setBg, exportTemplateJSON, importTemplateJSON};
})();
__m["core/words"] = (() => {
// تفقيط المبالغ بالعربية (جنيه مصري). المدخل بالقروش (عدد صحيح). مثال: 10300000 → «مائة وثلاثة آلاف جنيه فقط لا غير»
const ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const HUND = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
const SCALES = [['ألف', 'ألفان', 'آلاف'], ['مليون', 'مليونان', 'ملايين'], ['مليار', 'ملياران', 'مليارات']];

/** 1..999 */
function below1000(n) {
  const h = Math.floor(n / 100), r = n % 100, out = [];
  if (h) out.push(HUND[h]);
  if (r) out.push(r < 20 ? ONES[r] : (r % 10 ? ONES[r % 10] + ' و' : '') + TENS[Math.floor(r / 10)]);
  return out.join(' و');
}
/** عدد صحيح موجب → كلمات */
function numberInWords(n) {
  if (!Number.isInteger(n) || n < 0) throw new Error('عدد غير صالح');
  if (n === 0) return 'صفر';
  const groups = []; let x = n; while (x > 0) { groups.push(x % 1000); x = Math.floor(x / 1000); }
  const parts = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i]; if (!g) continue;
    if (i === 0) { parts.push(below1000(g)); continue; }
    const [one, two, many] = SCALES[i - 1], r = g % 100;
    if (g === 1) parts.push(one); else if (g === 2) parts.push(two);
    else if (g === 200) parts.push('مائتا ' + one);
    else parts.push(below1000(g) + ' ' + (r >= 3 && r <= 10 ? many : one));
  }
  return parts.join(' و');
}
const unit = (n, one, two, many, single) => n === 1 ? single : n === 2 ? two : (n % 100 >= 3 && n % 100 <= 10) ? many : one;
function amountInWords(piastres) {
  if (!Number.isInteger(piastres) || piastres < 0) return '';
  const pounds = Math.floor(piastres / 100), pt = piastres % 100, out = [];
  if (pounds || !pt) out.push(pounds === 1 ? 'جنيه واحد' : pounds === 2 ? 'جنيهان' : `${numberInWords(pounds)} ${unit(pounds, 'جنيه', '', 'جنيهات', '')}`);
  if (pt) out.push(pt === 1 ? 'قرش واحد' : pt === 2 ? 'قرشان' : `${numberInWords(pt)} ${unit(pt, 'قرش', '', 'قروش', '')}`);
  return out.join(' و') + ' فقط لا غير';
}

return {amountInWords};
})();
__m["features/printing/fields"] = (() => {
// حقول البيانات المتاحة للقوالب + بيانات المعرض والشروط. لا حسابات هنا: كل الأرقام من accounting.js.
const {getKV, setKV} = __m["infrastructure/db/store"];
const {invoiceTotals, lineTotal} = __m["domain/accounting"];
const {formatEGP, formatDate} = __m["core/formatters"];
const {amountInWords} = __m["core/words"];

const DEFAULT_CLAUSE_TEXT = 'اذا حدث ارتفاع في الاسعار خارج عن ارادتنا من تعويم او حروب او ازمات داخل البلد خلال فتره التعاقد يتم احتساب نسبه الزياده علي العقد وذلك بعد ال50% المقدم واذا تم دفع ال 75% يتحمل المصنع الزيادات.';
const TERM_SECTIONS = [['clause', 'شرط الأسعار'], ['payment', 'شروط الدفع'], ['delivery', 'مواعيد التسليم'], ['manufacturing', 'شروط التصنيع'], ['sizeChange', 'تعديل المقاسات'], ['cancel', 'سياسة الإلغاء'], ['notes', 'ملاحظات إضافية']];
const DEFAULT_BIZ = { name: 'معرض و ورشة أولاد الحاج حمادة نافع وزيري', phone: '01114010151', whatsapp: '', address: '', manager: 'محمد حمادة نافع', employee: '', footer: '', terms: { payment: '', delivery: '', manufacturing: '', sizeChange: '', cancel: '', notes: '' } };
async function getBiz() { const b = await getKV('settings', 'printBiz', {}); return { ...DEFAULT_BIZ, ...b, terms: { ...DEFAULT_BIZ.terms, ...(b.terms || {}) } }; }
const saveBiz = b => setKV('settings', 'printBiz', b);

/** [المفتاح، التسمية]. المفاتيح التي لا قيمة لها تُخفى تلقائياً عند الطباعة. */
const FIELDS = [
  ['customer.name', 'اسم العميل'], ['customer.phone', 'هاتف العميل'], ['customer.address', 'عنوان العميل'],
  ['invoice.date', 'تاريخ المستند'], ['today', 'تاريخ اليوم'], ['doc.no', 'رقم المستند'], ['doc.title', 'عنوان المستند'],
  ['biz.name', 'اسم المعرض'], ['biz.phone', 'هاتف المعرض'], ['biz.whatsapp', 'واتساب المعرض'], ['biz.address', 'عنوان المعرض'], ['biz.manager', 'مدير المعرض'], ['biz.employee', 'الموظف المسؤول'], ['biz.footer', 'العبارة الختامية'],
  ['money.net', 'إجمالي الفاتورة'], ['money.paid', 'إجمالي المدفوع'], ['money.remaining', 'المتبقي'], ['money.words', 'الإجمالي بالحروف'],
  ['pay.amount', 'مبلغ الدفعة'], ['pay.words', 'مبلغ الدفعة بالحروف'], ['pay.date', 'تاريخ الدفعة'], ['pay.method', 'طريقة الدفع'], ['pay.note', 'ملاحظات الدفعة'], ['pay.receipt', 'رقم السند'],
];
const fieldLabel = k => (FIELDS.find(f => f[0] === k) || [0, k])[1];

/** يبني سياق الطباعة من بيانات الفاتورة الفعلية. ctx.totals من accounting.js فقط. */
function makeCtx(data, { biz = DEFAULT_BIZ, clause = DEFAULT_CLAUSE_TEXT, payment = null, docNo = '', docTitle = '', today = new Date().toISOString().slice(0, 10) } = {}) {
  return { customer: data.customer || {}, invoice: data.invoice || {}, items: data.items || [], payments: (data.payments || []).filter(p => p.status === 'active'), payment, biz, clause, docNo, docTitle, today, totals: invoiceTotals(data.items || [], data.payments || [], data.invoice) };
}
const METHOD = { cash: 'نقدي', transfer: 'تحويل', check: 'شيك', wallet: 'محفظة' };
function resolveField(ctx, key) {
  const c = ctx.customer, p = ctx.payment, t = ctx.totals;
  switch (key) {
    case 'customer.name': return c.name || ''; case 'customer.phone': return c.phone || ''; case 'customer.address': return c.address || '';
    case 'invoice.date': return ctx.invoice.invoiceDate ? formatDate(ctx.invoice.invoiceDate) : ''; case 'today': return formatDate(ctx.today);
    case 'doc.no': return ctx.docNo || ''; case 'doc.title': return ctx.docTitle || '';
    case 'biz.name': return ctx.biz.name || ''; case 'biz.phone': return ctx.biz.phone || ''; case 'biz.whatsapp': return ctx.biz.whatsapp || ''; case 'biz.address': return ctx.biz.address || '';
    case 'biz.manager': return ctx.biz.manager || ''; case 'biz.employee': return ctx.biz.employee || ''; case 'biz.footer': return ctx.biz.footer || '';
    case 'money.net': return formatEGP(t.net); case 'money.paid': return formatEGP(t.paid); case 'money.remaining': return formatEGP(t.remaining); case 'money.words': return amountInWords(t.net);
    case 'pay.amount': return p ? formatEGP(p.amountPiastres) : ''; case 'pay.words': return p ? amountInWords(p.amountPiastres) : '';
    case 'pay.date': return p ? formatDate(p.paidAt) : ''; case 'pay.method': return p ? (METHOD[p.method] || p.method || '') : '';
    case 'pay.note': return p?.notes || ''; case 'pay.receipt': return p ? (p.receiptNo || '') : '';
    default: return '';
  }
}
/** {key} داخل أي نص يُستبدل بقيمة الحقل (المجهول يبقى كما هو) */
const fillTokens = (text, ctx) => String(text ?? '').replace(/\{([\w.]+)\}/g, (m, k) => FIELDS.some(f => f[0] === k) ? resolveField(ctx, k) : m);


return {lineTotal, DEFAULT_CLAUSE_TEXT, TERM_SECTIONS, getBiz, saveBiz, FIELDS, fieldLabel, makeCtx, resolveField, fillTokens};
})();
__m["features/printing/renderKit"] = (() => {
// أدوات صغيرة مشتركة بين وحدات عرض الطباعة.
const {el} = __m["core/dom"];

const PX_PER_MM = 96 / 25.4;
const col = (th, v) => (v && v[0] === '@' ? (th[v.slice(1)] || '#000') : (v || ''));
const cell = (css, text, extra = {}) => el('td', { style: css, textContent: text, ...extra });
/** هل يظهر العنصر في الصفحة رقم pi (last = الأخيرة) حسب نطاقه؟ */
const scopeOk = (e, pi, last) => e.page === 'all' || (e.page === 'first' && pi === 0) || (e.page === 'last' && last);

return {PX_PER_MM, col, cell, scopeOk};
})();
__m["domain/tableFit"] = (() => {
// قواعد نقية (بلا DOM) لتمدد جدول الأصناف وتقلصه: معاملات التصغير، توزيع الفراغ، وتوزيع الأصناف على الصفحات.

const MIN_FONT_PT = 6.5; // أصغر خط مقروء عند تقليص الجدول
const MAX_ROW_GROW_MM = 14; // أقصى زيادة لارتفاع الصنف الواحد عند التمدد؛ الباقي يملؤه صف فارغ
const MIN_TABLE_MM = 40; // أقل ارتفاع للجدول عند إفساح مكان لسجل الدفعات
const SCALE_STEP = 0.03;
const EPS = 0.01;

/** معاملات التصغير المتاحة من 1 نزولاً إلى أصغر معامل يُبقي الخط مقروءاً. */
function fitScales(fontPt) {
  const min = Math.min(1, Math.max(0.5, MIN_FONT_PT / fontPt)), out = [];
  for (let s = 1; s > min + 1e-9; s -= SCALE_STEP) out.push(+s.toFixed(3));
  out.push(+min.toFixed(3));
  return out;
}

/** أكبر معامل يتسع عنده المحتوى؛ وإن لم يتسع أي معامل يُعاد القياس عند أصغرها مع fitted=false. */
function pickFit(scales, measureAt, fits) {
  let m = null;
  for (const s of scales) {
    m = measureAt(s);
    if (fits(m)) return { m, fitted: true };
  }
  return { m, fitted: false };
}

/** يوزّع الفراغ على الأصناف بالتساوي بسقف لكل صنف، والباقي يُترك لصف تعبئة فارغ. */
function growRows(count, free, cap = MAX_ROW_GROW_MM) {
  const room = Math.max(0, free);
  if (!count) return { grow: [], leftover: room };
  const per = Math.min(room / count, cap);
  return { grow: Array(count).fill(per), leftover: room - per * count };
}

/** ما يأخذه عنصر نامٍ (سجل الدفعات) من مساحة الجدول: موجب = الجدول يتقلص، سالب = يتمدد. */
function slotDelta(actual, reserved, gap) {
  return actual > 0 ? actual - reserved : -(reserved + gap);
}

/** توزيع متتابع للارتفاعات على صفحات؛ roomAt(i) = المتاح في الصفحة i. يعيد مصفوفات فهارس. */
function packHeights(heights, roomAt) {
  const pages = [];
  let cur = [], used = 0;
  heights.forEach((h, i) => {
    if (cur.length && used + h > roomAt(pages.length) + EPS) { pages.push(cur); cur = []; used = 0; }
    cur.push(i);
    used += h;
  });
  if (cur.length) pages.push(cur);
  return pages;
}

/** كالسابق، لكن الصفحة الأخيرة لها متاح أصغر (roomLast) لأنها تحمل الإجماليات وسجل الدفعات. */
function packWithLast(heights, roomAt, roomLast) {
  const pages = packHeights(heights, roomAt);
  const last = pages[pages.length - 1];
  if (!last) return pages;
  const need = last.reduce((t, i) => t + heights[i], 0);
  if (need <= roomLast(pages.length - 1) + EPS) return pages;
  const head = pages.slice(0, -1);
  const tail = packHeights(last.map(i => heights[i]), k => roomLast(head.length + k));
  return [...head, ...tail.map(p => p.map(i => last[i]))];
}

return {MIN_TABLE_MM, fitScales, pickFit, growRows, slotDelta, packWithLast};
})();
__m["features/printing/itemsTable"] = (() => {
// جدول أصناف الطباعة: بناؤه وقياسه وتوزيعه على الصفحات.
// وضع «ملء المساحة» (props.fill): الجدول يشغل مساحته دائماً؛ يتمدد بزيادة ارتفاع الصفوف إن قلّت الأصناف،
// ويتقلص بتصغير الخط والحشوات إن كثرت، فإن لم يكفِ أصغر خط مقروء تُوزَّع الأصناف على صفحات.
const {el} = __m["core/dom"];
const {formatEGP} = __m["core/formatters"];
const {fitScales, pickFit, growRows, packWithLast} = __m["domain/tableFit"];
const {lineTotal} = __m["features/printing/fields"];
const {PX_PER_MM, col, cell} = __m["features/printing/renderKit"];

const sum = a => a.reduce((t, x) => t + x, 0);
const toMeters = s => String(s).replace(
  /(\d+(?:\.\d+)?)\s*×\s*(\d+(?:\.\d+)?)\s*سم/g,
  (m, a, b) => `${+(a / 100).toFixed(2)} × ${+(b / 100).toFixed(2)} م`,
);
const boxPad = e => (e.style.pad || 0) * 2 + (e.style.bw || 0) * 2;

/* ---------- البناء ---------- */
function itemCols(e, ctx) {
  let cols = e.props.cols.filter(c => c.v);
  if (e.props.autoHidePrice && !ctx.items.some(i => i.unitPricePiastres > 0)) {
    cols = cols.filter(c => c.k !== 'price' && c.k !== 'total');
  }
  const total = cols.reduce((t, c) => t + c.w, 0) || 1;
  return cols.map(c => ({ ...c, pct: c.w / total * 100 }));
}

function makeUnits(e, ctx, env) {
  return ctx.items.map((i, idx) => {
    const hasLines = i.lines && i.lines.length;
    const fallback = [{ text: i.description || '', size: i.sizeText || '—' }];
    const base = hasLines ? i.lines.map(l => ({ text: l.text, size: l.size || '' })) : fallback;
    if (i.notes) base.push({ text: `ملاحظات: ${i.notes}`, size: '' });
    const lines = base.map(l => ({ text: l.text, size: env.sizeUnit === 'm' ? toMeters(l.size) : l.size }));
    return { item: i, idx, lines };
  });
}

function headerCell(c, st) {
  const css = `background-color:${col(st.th, '@navy')};color:${st.gold};font-weight:700;`
    + `padding:${1.4 * st.s}mm ${1.2 * st.s}mm;text-align:center;font-size:${st.fs * 0.95}pt;`;
  return el('th', { textContent: c.l, style: css });
}

function firstRowText(c, u) {
  const i = u.item, priced = i.unitPricePiastres > 0;
  switch (c.k) {
    case 'no': return String(u.idx + 1);
    case 'cat': return i.category || '';
    case 'qty': return String(i.qty);
    case 'price': return priced ? formatEGP(i.unitPricePiastres) : '—';
    default: return priced ? formatEGP(lineTotal(i)) : '—';
  }
}

function lineRow(u, k, cols, st, zebra, extraPad) {
  const top = k === 0 ? `border-top:0.35mm solid ${st.gold};` : `border-top:0.15mm dotted ${st.bd};`;
  const pad = `padding:${1.1 * st.s + extraPad}mm ${1.5 * st.s}mm;word-break:break-word;overflow-wrap:anywhere;`;
  const base = `${top}${zebra}${st.grid}${pad}`, mid = `${base}vertical-align:middle;text-align:center;`;
  const cat = `${base}vertical-align:middle;text-align:right;font-weight:700;color:${col(st.th, '@navy')};font-size:${st.fs * 1.08}pt;`;
  const tr = el('tr', {}), ln = u.lines[k];
  for (const c of cols) {
    if (c.k === 'spec') tr.append(cell(`${base}text-align:right;white-space:pre-wrap;`, ln.text));
    else if (c.k === 'size') tr.append(cell(`${base}text-align:center;direction:ltr;unicode-bidi:plaintext;`, ln.size));
    else if (k === 0) tr.append(cell(c.k === 'cat' ? cat : mid, firstRowText(c, u), { rowSpan: u.lines.length }));
  }
  return tr;
}

/** صف تعبئة فارغ يكمل أعمدة الجدول حتى أسفل مساحته. */
function fillerBody(cols, leftover, st) {
  const css = `border-top:0.35mm solid ${st.gold};${st.grid}padding:0;height:${Math.max(0, leftover - 0.2)}mm;`;
  return el('tbody', {}, el('tr', {}, ...cols.map(() => cell(css, ''))));
}

/** view: { scale, grow:[مم لكل صنف], leftover, grid } — بلا view يُبنى الجدول بحجمه الطبيعي. */
function itemsTable(e, ctx, env, units, view = {}) {
  const th = env.th, cols = itemCols(e, ctx), s = view.scale || 1, fs = e.style.fs * env.scale * s;
  const bd = col(th, '@goldLight'), gold = col(th, '@gold');
  const grid = view.grid ? `border-left:0.15mm solid ${bd};border-right:0.15mm solid ${bd};` : '';
  const st = { th, fs, s, bd, gold, grid };
  const frame = view.grid ? `border-bottom:0.35mm solid ${gold};` : '';
  const table = el('table', { style: `width:100%;border-collapse:collapse;table-layout:fixed;direction:rtl;font-size:${fs}pt;${frame}` });
  table.append(el('colgroup', {}, ...cols.map(c => el('col', { style: `width:${c.pct}%` }))));
  table.append(el('thead', {}, el('tr', {}, ...cols.map(c => headerCell(c, st)))));
  units.forEach((u, ui) => {
    const zebra = e.props.zebra && ui % 2 === 1 ? `background-color:${col(th, '@bgLight')};` : '';
    const extraPad = ((view.grow && view.grow[ui]) || 0) / u.lines.length / 2;
    table.append(el('tbody', {}, ...u.lines.map((_, k) => lineRow(u, k, cols, st, zebra, extraPad))));
  });
  if (view.grid) table.append(fillerBody(cols, view.leftover || 0, st));
  return table;
}

/* ---------- القياس والترقيم ---------- */
function measureHost(e, env) {
  const s = e.style;
  const css = `position:fixed;left:-20000px;top:0;visibility:hidden;width:${e.w}mm;box-sizing:border-box;`
    + `font-family:${s.ff},Tahoma,Arial,sans-serif;font-size:${s.fs * env.scale}pt;line-height:${s.lh};direction:${s.dir};`
    + `padding:${s.pad || 0}mm;border:${s.bw || 0}mm solid transparent;`;
  const wrap = el('div', { style: css });
  document.body.append(wrap);
  return wrap;
}

function measureAt(e, ctx, env, units, host, scale) {
  host.replaceChildren(itemsTable(e, ctx, env, units, { scale }));
  const table = host.firstChild, mm = n => n.getBoundingClientRect().height / PX_PER_MM;
  return { scale, headH: mm(table.tHead), unitH: [...table.tBodies].map(mm) };
}

function splitUnit(u, h, availRows) {
  const n = u.lines.length, per = Math.max(1, Math.floor(availRows / (h / n))), out = [];
  for (let k = 0; k < n; k += per) {
    const lines = u.lines.slice(k, k + per);
    out.push({ unit: { ...u, lines }, h: h * lines.length / n });
  }
  return out;
}

/** الصنف الذي يزيد عن صفحة كاملة فقط هو الذي يُقسَّم على أسطره. */
function splitOversize(units, unitH, avail) {
  return units.flatMap((u, i) => (unitH[i] > avail && u.lines.length > 1 ? splitUnit(u, unitH[i], avail) : [{ unit: u, h: unitH[i] }]));
}

function chunkItems(units, m, pad, areaFor) {
  const entries = splitOversize(units, m.unitH, Math.max(10, areaFor(0, false) - pad - m.headH));
  const roomFor = last => i => areaFor(i, last) - pad - m.headH;
  const pages = packWithLast(entries.map(x => x.h), roomFor(false), roomFor(true));
  const make = ix => {
    const unitH = ix.map(i => entries[i].h);
    return { units: ix.map(i => entries[i].unit), unitH, scale: m.scale, headH: m.headH, usedH: m.headH + sum(unitH) + pad };
  };
  return pages.length ? pages.map(make) : [{ units: [], unitH: [], scale: m.scale, headH: m.headH, usedH: m.headH + pad }];
}

/** يختار معامل التصغير الذي يتسع عنده كل الأصناف في صفحة واحدة (وضع الملء) أو يبقى على الحجم الطبيعي. */
function measureForFit(e, ctx, env, units, host, pad, areaFor) {
  if (!env.fill) return measureAt(e, ctx, env, units, host, 1);
  const scales = fitScales(e.style.fs * env.scale), room = areaFor(0, true);
  const fits = m => m.headH + sum(m.unitH) + pad <= room + 0.01;
  return pickFit(scales, s => measureAt(e, ctx, env, units, host, s), fits).m;
}

/**
 * يقسم الأصناف على صفحات. areaFor(i, last) = ارتفاع مساحة الجدول المتاحة في الصفحة i (يتغير مع سجل الدفعات).
 * كل قطعة: { units, unitH, scale, headH, usedH }.
 */
function paginateItems(e, ctx, env, areaFor = () => e.h) {
  const units = makeUnits(e, ctx, env), host = measureHost(e, env), pad = boxPad(e);
  try {
    const m = measureForFit(e, ctx, env, units, host, pad, areaFor);
    if (env.roll) return [{ units, unitH: m.unitH, scale: 1, headH: m.headH, usedH: m.headH + sum(m.unitH) + pad }];
    return chunkItems(units, m, pad, areaFor);
  } finally { host.remove(); }
}

/* ---------- العرض النهائي ---------- */
/** يوزّع فراغ مساحة الجدول (boxH) على الصفوف + صف تعبئة، فيملأ الجدول مساحته بالضبط. */
function fillView(e, chunk, boxH) {
  const free = boxH - boxPad(e) - chunk.headH - sum(chunk.unitH);
  const { grow, leftover } = growRows(chunk.units.length, free);
  return { scale: chunk.scale, grow, leftover, grid: true };
}

/** محتوى عنصر الجدول لصفحة (chunk) أو للمعاينة التصميمية (بلا chunk). */
function itemsContent(e, ctx, env, geo, chunk) {
  const units = chunk ? chunk.units : makeUnits(e, ctx, env);
  const view = chunk && env.fill ? fillView(e, chunk, geo.h) : { scale: (chunk && chunk.scale) || 1 };
  return itemsTable(e, ctx, env, units, view);
}

return {measureHost, paginateItems, itemsContent};
})();
__m["features/printing/fillLayout"] = (() => {
// تخطيط وضع «ملء المساحة»: الرأس والتذييل وكل ما حول الجدول ثابت تماماً؛ الجدول وحده يمتد أو يضيق.
// العنصر النامي (سجل الدفعات) يبقى طرفه السفلي مثبتاً، ويأخذ حاجته من ارتفاع الجدول (أو يعيدها إن غاب).
const {MIN_TABLE_MM, slotDelta} = __m["domain/tableFit"];
const {scopeOk} = __m["features/printing/renderKit"];

/** العناصر النامية وما تضيفه كل منها: measure(e) = ارتفاعها الفعلي (0 إن لم يظهر). */
function growSlots(els, tableEl, measure) {
  const gap = e => Math.max(0, e.y - (tableEl.y + tableEl.h));
  return els.filter(e => e.grow && e.type !== 'items').map(e => {
    const h = measure(e);
    return { e, h, delta: slotDelta(h, e.h, gap(e)) };
  });
}

const deltaFor = (slots, pi, last) =>
  slots.filter(s => scopeOk(s.e, pi, last)).reduce((t, s) => t + s.delta, 0);

/** ارتفاع الجدول في الصفحة pi بعد إفساح ما تحتاجه العناصر النامية. */
const tableHeightFor = (tableEl, slots, pi, last) => tableEl.h - deltaFor(slots, pi, last);

/** هل يبقى للجدول حد أدنى مقبول؟ وإلا يُعاد للتخطيط التقليدي (انتقال للصفحة التالية). */
function fillFits(tableEl, slots) {
  const worst = Math.max(deltaFor(slots, 0, true), deltaFor(slots, 1, true));
  return tableEl.h - worst >= MIN_TABLE_MM;
}

/** مواضع العناصر في صفحة: الكل في مكانه التصميمي، والجدول بارتفاعه الجديد، والنامي مثبت من أسفله. */
function layoutFilledPage(list, slots, pi, last) {
  const delta = deltaFor(slots, pi, last), out = [];
  for (const e of [...list].sort((a, b) => a.y - b.y || a.z - b.z)) {
    if (e.type === 'items') out.push({ e, y: e.y, h: e.h - delta });
    else if (e.grow) pushGrower(out, e, slots, pi, last);
    else out.push({ e, y: e.y, h: e.h });
  }
  return out;
}

function pushGrower(out, e, slots, pi, last) {
  const slot = slots.find(s => s.e === e);
  if (!slot || !slot.h) return;
  const below = slots.filter(s => scopeOk(s.e, pi, last) && s.e.y >= e.y).reduce((t, s) => t + s.delta, 0);
  out.push({ e, y: e.y - below, h: Math.max(slot.h, 1) });
}

return {growSlots, tableHeightFor, fillFits, layoutFilledPage};
})();
__m["core/qr"] = (() => {
// مولّد QR Code بلا مكتبات خارجية (وضع البايتات UTF-8، إصدارات 1–10، تصحيح L أو M).
const EXP = new Array(512), LOG = new Array(256);
(() => { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
const gmul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
function rsRemainder(data, ec) {
  let gen = [1];
  for (let i = 0; i < ec; i++) { const next = new Array(gen.length + 1).fill(0); gen.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= gmul(c, EXP[i]); }); gen = next; }
  const res = new Array(ec).fill(0);
  for (const b of data) { const f = b ^ res.shift(); res.push(0); if (f) for (let j = 0; j < ec; j++) res[j] ^= gmul(gen[j + 1], f); }
  return res;
}
// لكل إصدار: [عدد كلمات التصحيح لكل كتلة, [كتل المجموعة 1, بيانات الكتلة], [كتل المجموعة 2, بيانات الكتلة]]
const BLOCKS = {
  L: [null, [7, [1, 19]], [10, [1, 34]], [15, [1, 55]], [20, [1, 80]], [26, [1, 108]], [18, [2, 68]], [20, [2, 78]], [24, [2, 97]], [30, [2, 116]], [18, [2, 68], [2, 69]]],
  M: [null, [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]], [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]]],
};
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const bchDigit = d => { let n = 0; while (d) { n++; d >>>= 1; } return n; };
const bch = (data, g) => { let d = data << (bchDigit(g) - 1); while (bchDigit(d) >= bchDigit(g)) d ^= g << (bchDigit(d) - bchDigit(g)); return d; };
const MASKS = [(i, j) => (i + j) % 2 === 0, (i) => i % 2 === 0, (i, j) => j % 3 === 0, (i, j) => (i + j) % 3 === 0, (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0, (i, j) => (i * j) % 2 + (i * j) % 3 === 0, (i, j) => ((i * j) % 2 + (i * j) % 3) % 2 === 0, (i, j) => ((i * j) % 3 + (i + j) % 2) % 2 === 0];

function dataCodewords(bytes, ver, ecc) {
  const info = BLOCKS[ecc][ver], ec = info[0], groups = info.slice(1), total = groups.reduce((s, [n, d]) => s + n * d, 0), cb = ver < 10 ? 8 : 16;
  const bits = []; const put = (v, len) => { for (let i = len - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(4, 4); put(bytes.length, cb); bytes.forEach(b => put(b, 8));
  for (let i = 0; i < 4 && bits.length < total * 8; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let p = 0; cw.length < total; p++) cw.push(p % 2 ? 0x11 : 0xec);
  const blocks = []; let pos = 0;
  for (const [n, d] of groups) for (let i = 0; i < n; i++) { const data = cw.slice(pos, pos + d); pos += d; blocks.push({ data, ec: rsRemainder(data, ec) }); }
  const out = [], maxD = Math.max(...groups.map(g => g[1]));
  for (let i = 0; i < maxD; i++) blocks.forEach(b => { if (i < b.data.length) out.push(b.data[i]); });
  for (let i = 0; i < ec; i++) blocks.forEach(b => out.push(b.ec[i]));
  return out;
}

function build(codewords, ver, ecc, mask) {
  const n = ver * 4 + 17, m = Array.from({ length: n }, () => new Array(n).fill(null));
  const finder = (r0, c0) => { for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) { const rr = r0 + r, cc = c0 + c; if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue; m[rr][cc] = (r >= 0 && r <= 6 && (c === 0 || c === 6)) || (c >= 0 && c <= 6 && (r === 0 || r === 6)) || (r >= 2 && r <= 4 && c >= 2 && c <= 4); } };
  finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
  const al = ALIGN[ver]; for (const r of al) for (const c of al) { if (m[r][c] !== null) continue; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) m[r + i][c + j] = i === -2 || i === 2 || j === -2 || j === 2 || (!i && !j); }
  for (let i = 8; i < n - 8; i++) { if (m[i][6] === null) m[i][6] = i % 2 === 0; if (m[6][i] === null) m[6][i] = i % 2 === 0; }
  const fmt = ((((ecc === 'L' ? 1 : 0) << 3) | mask) << 10 | bch(((ecc === 'L' ? 1 : 0) << 3) | mask, 0x537)) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const b = ((fmt >> i) & 1) === 1;
    if (i < 6) m[i][8] = b; else if (i < 8) m[i + 1][8] = b; else m[n - 15 + i][8] = b;
    if (i < 8) m[8][n - i - 1] = b; else if (i < 9) m[8][15 - i] = b; else m[8][14 - i] = b;
  }
  m[n - 8][8] = true;
  if (ver >= 7) { const v = (ver << 12) | bch(ver, 0x1f25); for (let i = 0; i < 18; i++) { const b = ((v >> i) & 1) === 1; m[Math.floor(i / 3)][i % 3 + n - 11] = b; m[i % 3 + n - 11][Math.floor(i / 3)] = b; } }
  let inc = -1, row = n - 1, bit = 7, byte = 0;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (;;) {
      for (let c = 0; c < 2; c++) if (m[row][col - c] === null) { let dark = byte < codewords.length && ((codewords[byte] >>> bit) & 1) === 1; if (MASKS[mask](row, col - c)) dark = !dark; m[row][col - c] = dark; if (--bit < 0) { byte++; bit = 7; } }
      row += inc; if (row < 0 || row >= n) { row -= inc; inc = -inc; break; }
    }
  }
  return m;
}
function penalty(m) {
  const n = m.length; let p = 0;
  for (const get of [(a, b) => m[a][b], (a, b) => m[b][a]]) for (let a = 0; a < n; a++) {
    let run = 1; for (let b = 1; b < n; b++) { if (get(a, b) === get(a, b - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; }
    for (let b = 0; b + 10 < n; b++) { const s = []; for (let k = 0; k < 11; k++) s.push(get(a, b + k) ? 1 : 0); const t = s.join(''); if (t === '10111010000' || t === '00001011101') p += 40; }
  }
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) { const v = m[r][c]; if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) p += 3; }
  const dark = m.flat().filter(Boolean).length; p += Math.floor(Math.abs(dark * 100 / (n * n) - 50) / 5) * 10;
  return p;
}
/** يعيد مصفوفة منطقية [صف][عمود] (true = مربع داكن). يرمي خطأً عربياً إذا زاد النص عن السعة (حوالي 213 بايتاً). */
function qrMatrix(text, ecc = 'M') {
  const bytes = Array.from(new TextEncoder().encode(String(text))); if (!bytes.length) throw new Error('نص QR فارغ');
  let ver = 0;
  for (let v = 1; v <= 10; v++) { const cap = BLOCKS[ecc][v].slice(1).reduce((s, [a, d]) => s + a * d, 0) * 8, need = 4 + (v < 10 ? 8 : 16) + bytes.length * 8; if (need <= cap) { ver = v; break; } }
  if (!ver) throw new Error('نص QR طويل جداً (الحد الأقصى نحو 210 حرفاً لاتينياً)');
  const cw = dataCodewords(bytes, ver, ecc); let best = null, bp = Infinity;
  for (let mask = 0; mask < 8; mask++) { const m = build(cw, ver, ecc, mask), p = penalty(m); if (p < bp) { bp = p; best = m; } }
  return best;
}
/** مسار SVG (وحدة = مربع واحد) لدمج الصفوف المتجاورة */
function qrPath(m) {
  let d = ''; m.forEach((row, r) => { let c = 0; while (c < row.length) { if (!row[c]) { c++; continue; } let e = c; while (e < row.length && row[e]) e++; d += `M${c} ${r}h${e - c}v1h${c - e}z`; c = e; } });
  return d;
}

return {qrMatrix, qrPath};
})();
__m["features/printing/renderDoc"] = (() => {
// محرك عرض المستندات: قالب (مواضع بالمليمتر) + بيانات فعلية → صفحات DOM جاهزة للمعاينة والطباعة وPDF.
// لا يحسب أي مبلغ: كل الأرقام من fields.js/accounting.js. الترقيم يحافظ على وحدة الصنف الواحدة كاملة في صفحة واحدة.
const {el} = __m["core/dom"];
const {PX_PER_MM, col, cell, scopeOk} = __m["features/printing/renderKit"];
const {paginateItems, itemsContent, measureHost} = __m["features/printing/itemsTable"];
const {growSlots, tableHeightFor, fillFits, layoutFilledPage} = __m["features/printing/fillLayout"];
const {LOGO_DATA} = __m["infrastructure/assets/logoData"];
const {qrMatrix, qrPath} = __m["core/qr"];
const {resolveField, fillTokens, TERM_SECTIONS} = __m["features/printing/fields"];
const {formatEGP, formatDate} = __m["core/formatters"];
const {amountInWords} = __m["core/words"];


const VA = { top: 'flex-start', middle: 'center', bottom: 'flex-end' };
const svgNS = 'http://www.w3.org/2000/svg';
const hexA = (h, a) => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || ''); return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : `rgba(214,170,60,${a})`; };
/** زخرفة هندسية خفيفة (شبكة معينات ذهبية) للخلفيات الكحلية */
const pattern = th => `background-image:radial-gradient(circle at 10% 50%,${hexA(th.gold, .28)},transparent 34%),repeating-linear-gradient(45deg,${hexA(th.gold, .13)} 0 1px,transparent 1px 4mm),repeating-linear-gradient(-45deg,${hexA(th.gold, .13)} 0 1px,transparent 1px 4mm);`;

/* ---------- أنماط ---------- */
function boxCss(e, env, geo) {
  const s = e.style, th = env.th, line = e.type === 'line' || e.type === 'rect';
  let css = `position:absolute;left:${geo.x}mm;top:${geo.y}mm;width:${e.w}mm;height:${geo.h}mm;z-index:${e.z};box-sizing:border-box;overflow:hidden;display:flex;flex-direction:column;justify-content:${VA[s.va] || 'flex-start'};`;
  css += `font-family:${s.ff},Tahoma,Arial,sans-serif;font-size:${s.fs * env.scale}pt;font-weight:${s.bold ? 700 : 400};color:${col(th, s.color)};text-align:${s.align};direction:${s.dir};line-height:${s.lh};opacity:${s.opacity};`;
  if (s.bg) css += `background-color:${col(th, s.bg)};`;
  if (s.pat) css += pattern(th);
  if (s.pad && !line) css += `padding:${s.pad}mm;`;
  if (s.bw > 0) css += `border:${s.bw}mm solid ${col(th, s.bc)};`;
  if (s.br > 0) css += `border-radius:${s.br}mm;`;
  return css;
}

/* ---------- محتوى كل نوع عنصر ---------- */
const kv = (label, value, th, strong) => el('div', { style: 'display:flex;justify-content:space-between;align-items:center;width:100%;' }, el('span', { textContent: label }), el('span', { textContent: value, style: `font-weight:${strong ? 700 : 400}` }));
function totalsNode(e, ctx, env) {
  const th = env.th, p = e.props, t = ctx.totals, rows = [];
  if (p.rows.net) rows.push(['الإجمالي', formatEGP(t.net), 'hi']); if (p.rows.paid) rows.push(['المدفوعات', formatEGP(t.paid), 'ok']);
  if (p.rows.remaining) rows.push(['المتبقي', formatEGP(t.remaining), 'hi']); if (p.rows.credit && t.credit > 0) rows.push(['رصيد دائن (زيادة مدفوعة)', formatEGP(t.credit), 'ok']);
  if (!rows.length && !p.words) return null;
  const box = el('div', { style: 'display:flex;flex-direction:column;width:100%;height:100%;' });
  for (const [l, v, k] of rows) box.append(el('div', { style: `flex:1;display:flex;align-items:center;padding:0 2.5mm;${k === 'hi' ? `background-color:${col(th, '@navy')};color:${col(th, '@gold')};font-weight:700;` : `border-bottom:0.2mm solid ${col(th, '@goldLight')};${k === 'ok' ? 'color:#166534;' : ''}`}` }, kv(l, v, th, k === 'hi')));
  if (p.words) box.append(el('div', { style: `flex:1.4;display:flex;align-items:center;padding:0.5mm 2.5mm;font-size:0.85em;color:${col(th, '@muted')};`, textContent: amountInWords(t.net) }));
  return box;
}
function paymentsNode(e, ctx, env) {
  if (!ctx.payments.length && !env.design) return null;
  const th = env.th, cols = e.props.cols.filter(c => c.v), sum = cols.reduce((t, c) => t + c.w, 0) || 1, fs = e.style.fs * env.scale;
  const box = el('div', { style: 'width:100%;' }); if (e.props.title) box.append(el('div', { textContent: e.props.title, style: `font-weight:700;color:${col(th, '@navy')};margin-bottom:1mm;` }));
  const t = el('table', { style: `width:100%;border-collapse:collapse;table-layout:fixed;direction:rtl;font-size:${fs}pt;` });
  t.append(el('colgroup', {}, ...cols.map(c => el('col', { style: `width:${c.w / sum * 100}%` }))), el('thead', {}, el('tr', {}, ...cols.map(c => el('th', { textContent: c.l, style: `background-color:${col(th, '@navy')};color:${col(th, '@gold')};padding:1.2mm;text-align:center;font-weight:700;` })))));
  const val = (p, k) => k === 'date' ? formatDate(p.paidAt) : k === 'amount' ? formatEGP(p.amountPiastres) : k === 'method' ? (p.method || '') : k === 'receipt' ? (p.receiptNo || '—') : (p.notes || '—');
  t.append(el('tbody', {}, ...ctx.payments.map(p => el('tr', {}, ...cols.map(c => cell(`padding:1mm 1.5mm;text-align:center;border-bottom:0.15mm solid ${col(th, '@goldLight')};`, val(p, c.k)))))));
  box.append(t); return box;
}
function termsNode(e, ctx, env) {
  const th = env.th, p = e.props, secs = p.sections.map(k => [k, (TERM_SECTIONS.find(s => s[0] === k) || [0, k])[1], k === 'clause' ? ctx.clause : (ctx.biz.terms || {})[k]]).filter(s => String(s[2] || '').trim());
  if (!secs.length) return env.design ? el('div', { textContent: 'لا توجد شروط مكتوبة — أضفها من «بيانات المعرض والشروط»', style: 'opacity:.55' }) : null;
  const box = el('div', { style: 'width:100%;' }); if (p.title) box.append(el('div', { textContent: p.title, style: `font-weight:700;color:${col(th, '@navy')};margin-bottom:0.8mm;` }));
  for (const [k, l, txt] of secs) box.append(el('div', { style: 'margin-bottom:0.6mm;white-space:pre-wrap;' }, ...(k === 'clause' ? [] : [el('b', { textContent: l + ': ' })]), String(txt)));
  return box;
}
function qrNode(e, ctx, env) {
  const text = fillTokens(e.props.text, ctx); if (!text.trim()) return null;
  let m; try { m = qrMatrix(text); } catch (err) { return env.design ? el('div', { textContent: err.message, style: 'color:#b91c1c;font-size:7pt' }) : null; }
  const n = m.length, side = Math.min(e.w, e.h), svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `-2 -2 ${n + 4} ${n + 4}`); svg.setAttribute('width', side + 'mm'); svg.setAttribute('height', side + 'mm'); svg.setAttribute('style', `display:block;margin:auto;width:${side}mm;height:${side}mm;shape-rendering:crispEdges;`);
  const bgR = document.createElementNS(svgNS, 'rect'); bgR.setAttribute('x', -2); bgR.setAttribute('y', -2); bgR.setAttribute('width', n + 4); bgR.setAttribute('height', n + 4); bgR.setAttribute('fill', '#fff');
  const path = document.createElementNS(svgNS, 'path'); path.setAttribute('d', qrPath(m)); path.setAttribute('fill', col(env.th, e.style.color) || '#000'); svg.append(bgR, path); return svg;
}
function contentFor(e, ctx, env, page) {
  const p = e.props, th = env.th;
  switch (e.type) {
    case 'text': { const t = fillTokens(p.text, ctx); return !t.trim() && !env.design ? null : el('div', { textContent: t, style: 'white-space:pre-wrap;width:100%;' }); }
    case 'field': {
      const v = resolveField(ctx, p.field); if (!v && !env.design) return null;
      return el('div', { style: 'width:100%;white-space:pre-wrap;' }, ...(p.label ? [el('span', { textContent: p.label, style: `color:${col(th, '@muted')};font-weight:400;` })] : []), el('span', { textContent: v || '—', style: `font-weight:${p.label || e.style.bold ? 700 : 400};${p.label ? `color:${col(th, '@navy')};` : ''}unicode-bidi:isolate;` }));
    }
    case 'logo': { if (!LOGO_DATA) return null; const side = Math.min(e.w, e.h); return el('img', { src: LOGO_DATA, alt: 'شعار المعرض', style: `display:block;margin:auto;width:${side}mm;height:${side}mm;object-fit:${p.circle ? 'cover' : 'contain'};${p.circle ? 'clip-path:circle(44.5% at 49.5% 50.5%);' : ''}` }); }
    case 'image': return p.src ? el('img', { src: p.src, style: 'display:block;width:100%;height:100%;object-fit:contain;' }) : (env.design ? el('div', { textContent: 'صورة (ارفعها من الخصائص)', style: 'opacity:.5;margin:auto;font-size:8pt' }) : null);
    case 'items': return null; // يُبنى خارجاً لأنه يعتمد على القطعة (chunk)
    case 'payments': return paymentsNode(e, ctx, env);
    case 'totals': return totalsNode(e, ctx, env);
    case 'terms': return termsNode(e, ctx, env);
    case 'qr': return qrNode(e, ctx, env);
    case 'signature': return p.kind === 'stamp'
      ? el('div', { style: `flex:1;border:0.4mm dashed ${col(th, '@muted')};border-radius:1.5mm;display:flex;align-items:center;justify-content:center;color:${col(th, '@muted')};`, textContent: p.label })
      : el('div', { style: 'margin-top:auto;width:100%;' }, el('div', { style: `border-top:0.3mm solid ${col(th, '@text')};padding-top:1mm;text-align:center;`, textContent: p.label }));
    case 'pagenum': return el('div', { textContent: String(p.text).replace('{page}', page.no).replace('{pages}', page.count), style: 'width:100%;' });
    default: return null; // line / rect: بلا محتوى
  }
}
/** وضع «ملء المساحة»: يعيد خطة الارتفاعات، أو null إن لم يكن مفعّلاً أو لم يبقَ للجدول حد أدنى مقبول. */
function planFill(tableEl, els, ctx, env) {
  if (!tableEl || env.roll || !tableEl.props.fill) return null;
  const slots = growSlots(els, tableEl, e => measuredHeight(e, ctx, env));
  if (!fillFits(tableEl, slots)) return null;
  return { slots, areaFor: (pi, last) => tableHeightFor(tableEl, slots, pi, last) };
}
/** عنصر واحد بمكانه النهائي (y,h بالمليمتر) */
function elementNode(e, ctx, env, geo, page, chunk) {
  let content;
  if (e.type === 'items') content = itemsContent(e, ctx, env, geo, chunk);
  else { content = contentFor(e, ctx, env, page); if (!content && e.type !== 'line' && e.type !== 'rect') return null; }
  const w = el('div', { className: 'pp-el', style: boxCss(e, env, geo) }); w.dataset.id = e.id; if (content) w.append(content);
  if (e.props.fit && (e.type === 'terms' || e.type === 'text')) w.dataset.fit = '1';
  return w;
}
/** أعلى ارتفاع فعلي لعنصر ينمو (سجل الدفعات) */
function measuredHeight(e, ctx, env) {
  const host = measureHost(e, env); const c = contentFor(e, ctx, env, { no: 1, count: 1 }); if (!c) { host.remove(); return 0; }
  host.append(c); const h = host.getBoundingClientRect().height / PX_PER_MM; host.remove(); return h;
}

/* ---------- تخطيط الصفحات ---------- */
function layoutPage(list, ctx, env, chunk, last, tableEl) {
  const ordered = [...list].sort((a, b) => a.y - b.y || a.z - b.z), out = []; let shift = 0;
  for (const e of ordered) {
    if (e.type === 'items') { const ah = last && e.props.shrink ? chunk.usedH : e.h; out.push({ e, y: e.y + shift, h: ah }); shift += ah - e.h; continue; }
    if (e.grow) { const h = e.type === 'payments' ? measuredHeight(e, ctx, env) : e.h; if (!h) { shift -= e.h; continue; } out.push({ e, y: e.y + shift, h: Math.max(h, 1) }); shift += h - e.h; continue; }
    out.push({ e, y: e.flow ? e.y + shift : e.y, h: e.h });
  }
  return out;
}
/**
 * يبني صفحات المستند. opts: { fontScale(%), calib:{dx,dy,sx,sy}, bgData, showBg }
 * يعيد { pages:[HTMLElement], paper:{w,h,roll}, count, bgData }
 */
function renderDocument(tpl, ctx, opts = {}) {
  const th = tpl.theme, roll = !!tpl.paper.roll, env = { th, roll, showEmpty: tpl.opts.showEmpty, scale: (opts.fontScale || 100) / 100, sizeUnit: tpl.opts.sizeUnit, design: false };
  const els = tpl.elements.filter(e => e.visible), tableEl = els.find(e => e.type === 'items');
  const plan = planFill(tableEl, els, ctx, env);
  env.fill = !!plan;
  const chunks = tableEl ? paginateItems(tableEl, ctx, env, plan ? plan.areaFor : undefined) : [{ units: [], usedH: 0 }];
  let pages = chunks.map((chunk, pi) => ({ chunk, place: [] }));
  pages.forEach((pg, pi) => {
    const last = pi === pages.length - 1, list = els.filter(e => scopeOk(e, pi, last));
    pg.place = env.fill ? layoutFilledPage(list, plan.slots, pi, last) : layoutPage(list, ctx, env, pg.chunk, last, tableEl);
  });
  // فيض الصفحة الأخيرة: العناصر المرنة التي لا تتسع تنتقل مع التذييل لصفحة جديدة بدل أن تتداخل
  if (!roll && !env.fill) {
    const lp = pages[pages.length - 1], fixedBelow = lp.place.filter(p => !p.e.flow && !p.e.grow && p.e.type !== 'items' && p.e.page === 'last').map(p => p.y);
    const limit = fixedBelow.length ? Math.min(...fixedBelow) - 0.5 : tpl.paper.h - 4, flowP = lp.place.filter(p => (p.e.flow || p.e.grow) && p.e.type !== 'items');
    const over = flowP.filter(p => p.y + p.h > limit).sort((a, b) => a.y - b.y);
    if (over.length) {
      const cut = over[0].y, moved = new Set([...flowP.filter(p => p.y >= cut - 0.001), ...lp.place.filter(p => p.e.page === 'last' && !p.e.flow && !p.e.grow && p.e.type !== 'items')]);
      const shiftN = 15 - cut, np = { chunk: { units: [], usedH: 0 }, place: [] };
      lp.place = lp.place.filter(p => !moved.has(p)); np.place = [...els.filter(e => e.page === 'all' && !e.flow && !e.grow && e.type !== 'items' && e.y < 45).map(e => ({ e, y: e.y, h: e.h })), ...[...moved].map(p => (p.e.flow || p.e.grow) ? { ...p, y: p.y + shiftN } : p)];
      pages.push(np);
    }
  }
  const count = pages.length; let H = tpl.paper.h;
  if (roll) { const mb = Math.max(...pages[0].place.map(p => p.y + p.h), 20); H = Math.ceil(mb + 4); }
  const c = { dx: (opts.calib?.dx || 0) + (tpl.calib?.dx || 0), dy: (opts.calib?.dy || 0) + (tpl.calib?.dy || 0), sx: (opts.calib?.sx || 100) / 100, sy: (opts.calib?.sy || 100) / 100 };
  const probe = el('div', { style: 'position:fixed;left:-30000px;top:0;visibility:hidden;' }); document.body.append(probe);
  const out = pages.map((pg, pi) => {
    const page = el('div', { className: 'pp-page', style: `position:relative;width:${tpl.paper.w}mm;height:${H}mm;background:#fff;overflow:hidden;` }); page.style.setProperty('--ph', H + 'mm'); page.dataset.page = pi + 1;
    if (opts.showBg && opts.bgData) page.append(el('div', { className: 'pp-bg' + (tpl.bg.printIt ? ' keep' : ''), style: `position:absolute;left:${tpl.bg.x}mm;top:${tpl.bg.y}mm;width:${tpl.bg.w}mm;height:${tpl.bg.h}mm;opacity:${tpl.bg.opacity};background-image:url(${opts.bgData});background-size:100% 100%;background-repeat:no-repeat;z-index:0;` }));
    const inner = el('div', { className: 'pp-inner', style: `position:absolute;left:0;top:0;width:100%;height:100%;transform-origin:0 0;transform:translate(${c.dx}mm,${c.dy}mm) scale(${c.sx},${c.sy});z-index:1;` });
    for (const p of pg.place.sort((a, b) => a.e.z - b.e.z)) { const n = elementNode(p.e, ctx, env, { x: p.e.x, y: p.y, h: p.h }, { no: pi + 1, count }, p.e.type === 'items' ? pg.chunk : null); if (n) inner.append(n); }
    page.append(inner); probe.append(page); return page;
  });
  // ملاءمة الخط: الشروط والنصوص الطويلة تصغّر خطها حتى تتسع بدل أن تُقص
  probe.querySelectorAll('[data-fit="1"]').forEach(w => { let fs = parseFloat(w.style.fontSize); while (w.scrollHeight > w.clientHeight + 1 && fs > 5.5) { fs -= 0.25; w.style.fontSize = fs + 'pt'; } });
  out.forEach(p => p.remove()); probe.remove();
  return { pages: out, paper: { w: tpl.paper.w, h: H, roll }, count };
}
/** عنصر واحد بمكانه التصميمي (للوحة المصمم): بيانات عيّنة، الجدول مقصوص على ارتفاعه */
function renderDesignElement(e, tpl, ctx, scale = 1) {
  const env = { th: tpl.theme, roll: false, showEmpty: true, scale, sizeUnit: tpl.opts.sizeUnit, design: true };
  return elementNode(e, ctx, env, { x: e.x, y: e.y, h: e.h }, { no: 1, count: 1 }, null) || el('div', { className: 'pp-el', style: boxCss(e, env, { x: e.x, y: e.y, h: e.h }) });
}

return {PX_PER_MM, renderDocument, renderDesignElement};
})();
__m["domain/layoutOps"] = (() => {
// عمليات تخطيط نقية (بلا DOM) للمصمم: محاذاة، توزيع، ترتيب، نطاقات الصفحات. كل القياسات بالمليمتر.
const round = (v, d = 2) => { const k = 10 ** d; return Math.round((Number(v) + Number.EPSILON) * k) / k; };
const snap = (v, step) => step > 0 ? round(Math.round(v / step) * step) : round(v);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function bbox(els) {
  if (!els.length) return null;
  const x1 = Math.min(...els.map(e => e.x)), y1 = Math.min(...els.map(e => e.y)), x2 = Math.max(...els.map(e => e.x + e.w)), y2 = Math.max(...els.map(e => e.y + e.h));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}
/** محاذاة: left|hcenter|right|top|vmiddle|bottom — إلى حدود التحديد، أو إلى الصفحة إذا كان العنصر وحيداً */
function alignElements(els, mode, page) {
  const box = els.length === 1 ? { x: 0, y: 0, w: page.w, h: page.h } : bbox(els);
  for (const e of els) {
    if (mode === 'left') e.x = box.x; else if (mode === 'right') e.x = box.x + box.w - e.w; else if (mode === 'hcenter') e.x = box.x + (box.w - e.w) / 2;
    else if (mode === 'top') e.y = box.y; else if (mode === 'bottom') e.y = box.y + box.h - e.h; else if (mode === 'vmiddle') e.y = box.y + (box.h - e.h) / 2;
    e.x = round(e.x); e.y = round(e.y);
  }
}
function centerOnPage(els, axis, page) {
  const b = bbox(els); if (!b) return;
  const dx = axis === 'x' ? (page.w - b.w) / 2 - b.x : 0, dy = axis === 'y' ? (page.h - b.h) / 2 - b.y : 0;
  els.forEach(e => { e.x = round(e.x + dx); e.y = round(e.y + dy); });
}
/** توزيع متساوٍ للمسافات بين 3 عناصر فأكثر */
function distribute(els, axis) {
  if (els.length < 3) return false;
  const k = axis === 'x' ? 'x' : 'y', s = axis === 'x' ? 'w' : 'h', list = [...els].sort((a, b) => a[k] - b[k]);
  const first = list[0], last = list[list.length - 1], total = (last[k] + last[s]) - first[k], used = list.reduce((t, e) => t + e[s], 0), gap = (total - used) / (list.length - 1);
  let pos = first[k]; for (const e of list) { e[k] = round(pos); pos += e[s] + gap; }
  return true;
}
function sameSize(els, dim) { if (els.length < 2) return; const ref = els[0]; els.forEach(e => { e[dim] = ref[dim]; }); }
/** ترتيب الطبقات: front|back|up|down — يعيد ترقيم z بأعداد صحيحة متتالية */
function reorder(all, ids, mode) {
  const sorted = [...all].sort((a, b) => a.z - b.z), sel = new Set(ids);
  if (mode === 'front') sorted.sort((a, b) => (sel.has(a.id) - sel.has(b.id)) || a.z - b.z);
  else if (mode === 'back') sorted.sort((a, b) => (sel.has(b.id) - sel.has(a.id)) || a.z - b.z);
  else if (mode === 'up') { for (let i = sorted.length - 2; i >= 0; i--) if (sel.has(sorted[i].id) && !sel.has(sorted[i + 1].id)) [sorted[i], sorted[i + 1]] = [sorted[i + 1], sorted[i]]; }
  else if (mode === 'down') { for (let i = 1; i < sorted.length; i++) if (sel.has(sorted[i].id) && !sel.has(sorted[i - 1].id)) [sorted[i], sorted[i - 1]] = [sorted[i - 1], sorted[i]]; }
  sorted.forEach((e, i) => { e.z = i + 1; });
}
/** «1,3-4» → [1,3,4] ضمن 1..total؛ نص فارغ = كل الصفحات */
function parseRange(str, total) {
  const s = String(str || '').trim(); if (!s) return Array.from({ length: total }, (_, i) => i + 1);
  const out = new Set();
  for (const part of s.split(/[,،\s]+/).filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part); if (!m) throw new Error('نطاق صفحات غير صالح: ' + part);
    let a = +m[1], b = m[2] ? +m[2] : a; if (a > b) [a, b] = [b, a];
    for (let i = a; i <= b; i++) if (i >= 1 && i <= total) out.add(i);
  }
  if (!out.size) throw new Error('لا توجد صفحات ضمن هذا النطاق'); return [...out].sort((x, y) => x - y);
}

return {round, snap, clamp, alignElements, centerOnPage, distribute, sameSize, reorder, parseRange};
})();
__m["features/printing/printing"] = (() => {
// خط الطباعة: طباعة بمقاس الورق الحقيقي 100% (بلا Fit to Page)، تصدير PDF بمقاس الورق، صفحة معايرة بالمليمتر.
const {el} = __m["core/dom"];
const {inlineStyles} = __m["features/archive/archive"];
const {pdfFromJpegs} = __m["infrastructure/pdf"];
const {PX_PER_MM} = __m["features/printing/renderDoc"];

const PT_PER_MM = 72 / 25.4;
const withoutBg = (node, keep) => { if (!keep) node.querySelectorAll('.pp-bg:not(.keep)').forEach(x => x.remove()); return node; };

/** يطبع الصفحات المختارة (أرقام تبدأ من 1) بعدد النسخ المطلوب. الخلفية الإرشادية لا تُطبع إلا إذا فُعّل خيار طباعتها في القالب. */
function printPages(pages, paper, { copies = 1, range = null, title = '' } = {}) {
  const sel = (range || pages.map((_, i) => i + 1)).map(n => pages[n - 1]).filter(Boolean); if (!sel.length) throw new Error('لا توجد صفحات للطباعة');
  const host = el('div', { id: 'pp-host' }), n = Math.min(99, Math.max(1, Math.round(copies) || 1));
  for (let c = 0; c < n; c++) sel.forEach(p => host.append(withoutBg(p.cloneNode(true), false)));
  const style = el('style', { id: 'pp-page-style', textContent: `@page{size:${paper.w}mm ${paper.h}mm;margin:0}` }), oldTitle = document.title;
  document.head.append(style); document.body.append(host); document.body.classList.add('ppd'); if (title) document.title = title;
  const done = () => { host.remove(); style.remove(); document.body.classList.remove('ppd'); document.title = oldTitle; };
  addEventListener('afterprint', done, { once: true }); setTimeout(() => { try { print(); } catch (e) { done(); throw e; } }, 60);
}
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('تعذّر تحويل الصفحة إلى صورة')); i.src = src; });
/** PDF بمقاس الورق الفعلي. النص يُحوَّل إلى صورة عالية الدقة (3×) للحفاظ على شكل الحروف العربية والشعار. */
async function exportPdf(pages, paper, { range = null, scale = 3 } = {}) {
  const sel = (range || pages.map((_, i) => i + 1)).map(n => pages[n - 1]).filter(Boolean); if (!sel.length) throw new Error('لا توجد صفحات للتصدير');
  const host = el('div', { style: 'position:fixed;left:-30000px;top:0;background:#fff' }); document.body.append(host); const out = [];
  try {
    for (const p of sel) {
      const node = withoutBg(p.cloneNode(true), false); host.append(node); await new Promise(r => setTimeout(r, 30));
      const W = Math.round(paper.w * PX_PER_MM), H = Math.round(paper.h * PX_PER_MM), clone = node.cloneNode(true); inlineStyles(node, clone);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${new XMLSerializer().serializeToString(clone)}</foreignObject></svg>`;
      const img = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)), c = document.createElement('canvas'); c.width = W * scale; c.height = H * scale;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('تعذّر إنشاء الصورة')), 'image/jpeg', 0.93));
      out.push({ data: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height, pw: +(paper.w * PT_PER_MM).toFixed(2), ph: +(paper.h * PT_PER_MM).toFixed(2) }); node.remove();
    }
  } finally { host.remove(); }
  return pdfFromJpegs(out);
}
/** صفحة معايرة: شبكة 1/5/10 مم وأرقام كل سم، علامات تقاطع على بعد 10 مم من كل حافة، ومربع 50×50 مم لقياس النسبة. */
function calibrationPage(paper) {
  const W = paper.w, H = paper.h || 200, ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('width', W + 'mm'); s.setAttribute('height', H + 'mm'); s.setAttribute('style', 'display:block');
  const add = (tag, a, text) => { const n = document.createElementNS(ns, tag); for (const k in a) n.setAttribute(k, a[k]); if (text) n.textContent = text; s.append(n); };
  for (let x = 0; x <= W; x++) add('line', { x1: x, y1: 0, x2: x, y2: H, stroke: x % 10 === 0 ? '#555' : x % 5 === 0 ? '#999' : '#ddd', 'stroke-width': x % 10 === 0 ? 0.2 : 0.08 });
  for (let y = 0; y <= H; y++) add('line', { x1: 0, y1: y, x2: W, y2: y, stroke: y % 10 === 0 ? '#555' : y % 5 === 0 ? '#999' : '#ddd', 'stroke-width': y % 10 === 0 ? 0.2 : 0.08 });
  for (let x = 10; x < W; x += 10) add('text', { x: x + 0.6, y: 5, 'font-size': 2.6, fill: '#000', 'font-family': 'Tahoma' }, String(x / 10));
  for (let y = 10; y < H; y += 10) add('text', { x: 1, y: y - 0.6, 'font-size': 2.6, fill: '#000', 'font-family': 'Tahoma' }, String(y / 10));
  for (const [cx, cy] of [[10, 10], [W - 10, 10], [10, H - 10], [W - 10, H - 10]]) { add('line', { x1: cx - 6, y1: cy, x2: cx + 6, y2: cy, stroke: '#000', 'stroke-width': 0.35 }); add('line', { x1: cx, y1: cy - 6, x2: cx, y2: cy + 6, stroke: '#000', 'stroke-width': 0.35 }); add('circle', { cx, cy, r: 2.5, fill: 'none', stroke: '#000', 'stroke-width': 0.35 }); }
  const bx = (W - 50) / 2, by = Math.max(20, (H - 50) / 2); add('rect', { x: bx, y: by, width: 50, height: 50, fill: 'none', stroke: '#b00020', 'stroke-width': 0.5 });
  add('text', { x: W / 2, y: by + 26, 'font-size': 4, fill: '#b00020', 'text-anchor': 'middle', 'font-family': 'Tahoma' }, 'مربع 50 × 50 مم');
  add('text', { x: W / 2, y: 18, 'font-size': 4.2, fill: '#000', 'text-anchor': 'middle', 'font-family': 'Tahoma', 'font-weight': 'bold' }, `صفحة المعايرة — ${W} × ${paper.h || 'تلقائي'} مم — الأرقام بالسنتيمتر`);
  const page = el('div', { className: 'pp-page', style: `position:relative;width:${W}mm;height:${H}mm;background:#fff;overflow:hidden;` }, s); page.style.setProperty('--ph', H + 'mm'); return page;
}
/** بيانات تجريبية بنفس شكل بيانات الفاتورة الفعلية */
function sampleDoc() {
  const today = new Date().toISOString().slice(0, 10), items = [
    { category: 'نوم', qty: 1, unitPricePiastres: 15000000, lines: [['الاستايل: مودرن', ''], ['دولاب (ضلفة)', '60 × 200 سم'], ['سرير (ميكانيزم)', '—'], ['تسريحة', '—'], ['كومودينو × 1', '—'], ['بانكيت', '—']].map(([text, size]) => ({ text, size })) },
    { category: 'أطفال', qty: 1, unitPricePiastres: 0, lines: [['الاستايل: مودرن', ''], ['دولاب (ضلفة)', '—'], ['سرير (سحارة)', '—'], ['تسريحة', '—']].map(([text, size]) => ({ text, size })) },
  ];
  return { customer: { name: 'حاتم أشرف', phone: '01111111111', address: 'الأقصر' }, invoice: { id: 'sample', invoiceDate: today, netContractPiastres: 15000000 }, items, payments: [{ status: 'active', amountPiastres: 5000000, paidAt: today, method: 'نقدي', notes: 'عربون', receiptNo: '1' }] };
}
/** صفحة بمقاسها الحقيقي داخل إطار مُكبَّر/مُصغَّر للعرض فقط (الطباعة تستخدم الصفحة الأصلية بدون تحجيم) */
function scaledSheet(page, zoom, paper) {
  const w = paper.w * PX_PER_MM * zoom, h = paper.h * PX_PER_MM * zoom;
  page.style.transformOrigin = '0 0'; page.style.transform = `scale(${zoom})`;
  return el('div', { className: 'pv-sheet', style: `width:${w}px;height:${h}px;position:relative;overflow:hidden` }, page);
}
const fileToDataUrl = (file, maxDim = 1600, type = 'image/jpeg') => new Promise((res, rej) => {
  const r = new FileReader(); r.onerror = () => rej(new Error('تعذّرت قراءة الملف'));
  r.onload = () => { const i = new Image(); i.onerror = () => rej(new Error('الملف ليس صورة صالحة')); i.onload = () => { const k = Math.min(1, maxDim / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); const g = c.getContext('2d'); if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(i, 0, 0, c.width, c.height); res(c.toDataURL(type, 0.86)); }; i.src = r.result; };
  r.readAsDataURL(file);
});

return {printPages, exportPdf, calibrationPage, sampleDoc, scaledSheet, fileToDataUrl};
})();
__m["features/printing/printView"] = (() => {
// شاشة الطباعة بالقوالب: معاينة فعلية بالمقاس الحقيقي، اختيار القالب والطابعة، نطاق صفحات، نسخ، PDF.
const {el} = __m["core/dom"];
const {toast} = __m["ui/ui"];
const {get, getAll, getByIndex, getKV} = __m["infrastructure/db/store"];
const {addSnapshot} = __m["infrastructure/repositories/invoiceRepository"];
const {getTemplates, getBg} = __m["features/printing/templates"];
const {makeCtx, getBiz, DEFAULT_CLAUSE_TEXT} = __m["features/printing/fields"];
const {renderDocument} = __m["features/printing/renderDoc"];
const {getProfiles, getPrintDefaults, savePrintDefaults, DOC_TYPES, docTypeName, getCalib} = __m["infrastructure/printerStore"];
const {parseRange, clamp, round} = __m["domain/layoutOps"];
const {printPages, exportPdf, scaledSheet, calibrationPage} = __m["features/printing/printing"];
const {savePdfBytes, getBackupFolder} = __m["features/archive/archive"];
const {safeName} = __m["infrastructure/backup"];
const {PX_PER_MM} = __m["features/printing/renderDoc"];
const {nowISO, formatDate} = __m["core/formatters"];

const opt = (v, t, sel) => el('option', { value: v, textContent: t, selected: !!sel });
const fld = (label, ...c) => el('label', { className: 'f' }, label, ...c);

async function renderPrint(v, params) {
  const id = params.get('id'), inv = await get('invoices', id); if (!inv) throw new Error('الفاتورة غير موجودة');
  const [customer, items, payments, snaps, templates, profiles, defaults, biz, clause, allInv] = await Promise.all([get('customers', inv.customerId), getByIndex('invoiceItems', 'invoiceId', id), getByIndex('payments', 'invoiceId', id), getByIndex('printSnapshots', 'invoiceId', id), getTemplates(), getProfiles(), getPrintDefaults(), getBiz(), getKV('settings', 'priceClause', DEFAULT_CLAUSE_TEXT), getAll('invoices')]);
  items.sort((a, b) => a.lineNo - b.lineNo); payments.sort((a, b) => a.paidAt.localeCompare(b.paidAt) || a.createdAt.localeCompare(b.createdAt)); snaps.sort((a, b) => a.version - b.version);
  const current = { customer, invoice: inv, items, payments }, seq = allInv.filter(i => i.status === 'active').sort((a, b) => (a.createdAt || a.invoiceDate).localeCompare(b.createdAt || b.invoiceDate)).findIndex(i => i.id === id), docNo = seq >= 0 ? String(seq + 1).padStart(5, '0') : '';
  const active = payments.filter(p => p.status === 'active');
  const st = { doc: params.get('doc') || 'sales', tplId: params.get('tpl') || '', profId: '', ver: 'cur', pay: params.get('pay') || (active.length ? active[active.length - 1].id : ''), zoom: 0.9, one: false, pageNo: 1, showBg: false };
  const pickTpl = () => { const list = templates.filter(t => t.docType === st.doc); if (!list.some(t => t.id === st.tplId)) st.tplId = (list.find(t => t.id === defaults[st.doc]?.templateId) || list[0])?.id || ''; };
  const pickProf = () => { if (!profiles.some(p => p.id === st.profId)) st.profId = (profiles.find(p => p.id === defaults[st.doc]?.profileId) || profiles[0])?.id || ''; };
  pickTpl(); pickProf();
  let doc = null, tpl = null, bg = null; const stage = el('div', { className: 'pv-stage' }), info = el('div', { className: 'pv-hint', style: 'margin-bottom:10px' }), warn = el('div', { className: 'err' });
  const copies = el('input', { type: 'number', min: 1, max: 99, value: 1, style: 'width:80px' }), range = el('input', { placeholder: 'الكل — مثال: 1,3-4', style: 'width:150px' });
  const profile = () => profiles.find(p => p.id === st.profId);
  async function build() {
    warn.textContent = ''; tpl = templates.find(t => t.id === st.tplId); if (!tpl) { stage.replaceChildren(el('div', { className: 'empty', textContent: 'لا يوجد قالب لهذا النوع من المستندات. أنشئ واحداً من «قوالب الطباعة».' })); doc = null; return; }
    bg = tpl.bg.has ? await getBg(tpl.id) : null;
    const data = st.ver === 'cur' ? current : snaps.find(s => s.id === st.ver)?.snapshot || current, pay = st.doc === 'receipt' ? (data.payments.find(p => p.id === st.pay) || null) : null;
    const ctx = makeCtx(data, { biz, clause, payment: pay, docNo, docTitle: docTypeName(st.doc) }), pr = profile(), cal = getCalib(pr, tpl.paper.id);
    try {
      doc = renderDocument(tpl, ctx, { calib: cal, fontScale: pr?.fontScale || 100, bgData: bg, showBg: st.showBg && !!bg });
      if (st.doc === 'receipt' && !pay) warn.textContent = 'اختر الدفعة المطلوب طباعة إيصالها (لا توجد دفعات نشطة).';
      const m = pr?.margins || {}, W = doc.paper.w, H = doc.paper.h, bad = tpl.elements.filter(e => e.visible && e.type !== 'line' && e.type !== 'rect' && (e.x < (m.left || 0) || e.x + e.w > W - (m.right || 0) || e.y < (m.top || 0) || e.y + e.h > H - (m.bottom || 0))).length;
      info.textContent = `${doc.count} صفحة — الورق ${doc.paper.w} × ${round(doc.paper.h, 1)} مم — الطباعة بحجم 100% بلا تحجيم.` + (bad ? ` تنبيه: ${bad} عنصر داخل هامش الطابعة غير القابل للطباعة.` : '');
      st.pageNo = clamp(st.pageNo, 1, doc.count); const shown = st.one ? [doc.pages[st.pageNo - 1]] : doc.pages;
      stage.replaceChildren(...shown.map(p => scaledSheet(p, st.zoom, doc.paper)));
    } catch (e) { doc = null; stage.replaceChildren(el('div', { className: 'err', textContent: e.message })); }
  }
  const sel = (options, val, on) => { const s = el('select', {}, ...options.map(([a, b]) => opt(a, b, a === val))); s.onchange = () => on(s.value); return s; };
  const rebuild = () => { draw(); build(); };
  const tools = el('div', { className: 'pv-tools' });
  function draw() {
    const tpls = templates.filter(t => t.docType === st.doc);
    tools.replaceChildren(fld('نوع المستند', sel(DOC_TYPES, st.doc, x => { st.doc = x; st.tplId = ''; pickTpl(); const d = defaults[x]; if (d?.profileId && profiles.some(p => p.id === d.profileId)) st.profId = d.profileId; rebuild(); })),
      fld('القالب', sel(tpls.length ? tpls.map(t => [t.id, t.name]) : [['', '— لا قوالب —']], st.tplId, x => { st.tplId = x; build(); })), fld('الطابعة', sel(profiles.map(p => [p.id, p.name]), st.profId, x => { st.profId = x; copies.value = profile()?.copies || 1; build(); })),
      ...(st.doc === 'receipt' ? [fld('الدفعة', sel(active.length ? active.map(p => [p.id, `${formatDate(p.paidAt)} — ${p.amountPiastres / 100}`]) : [['', '—']], st.pay, x => { st.pay = x; build(); }))] : []),
      fld('نسخة البيانات', sel([['cur', 'الحالية'], ...snaps.map(s => [s.id, `نسخة ${s.version} — ${s.printedAt.slice(0, 10)}`])], st.ver, x => { st.ver = x; build(); })),
      fld('عدد النسخ', copies), fld('الصفحات', range));
  }
  const modeBar = el('div', { className: 'pv-tools' },
    el('button', { className: 'btn light', type: 'button', textContent: '−', onclick: () => { st.zoom = clamp(round(st.zoom - .1, 2), .3, 3); build(); } }), el('button', { className: 'btn light', type: 'button', textContent: '+', onclick: () => { st.zoom = clamp(round(st.zoom + .1, 2), .3, 3); build(); } }),
    el('button', { className: 'btn light', type: 'button', textContent: 'ملاءمة العرض', onclick: () => { if (doc) { st.zoom = clamp(round((stage.clientWidth - 60) / (doc.paper.w * PX_PER_MM), 2), .3, 3); build(); } } }),
    el('button', { className: 'btn light', type: 'button', textContent: 'صفحة واحدة / الكل', onclick: () => { st.one = !st.one; build(); } }),
    el('button', { className: 'btn light', type: 'button', textContent: '◀', onclick: () => { if (doc) { st.one = true; st.pageNo = st.pageNo <= 1 ? doc.count : st.pageNo - 1; build(); } } }), el('button', { className: 'btn light', type: 'button', textContent: '▶', onclick: () => { if (doc) { st.one = true; st.pageNo = st.pageNo >= doc.count ? 1 : st.pageNo + 1; build(); } } }),
    el('label', { className: 'dz-cols' }, el('label', {}, el('input', { type: 'checkbox', onchange: ev => { st.showBg = ev.target.checked; build(); } }), ' عرض الخلفية الإرشادية (لا تُطبع)')));
  const pages = () => { const n = doc.count; try { return parseRange(range.value, n); } catch (e) { throw e; } };
  const act = el('div', { className: 'actions' },
    el('button', { className: 'btn', type: 'button', textContent: '🖨 طباعة', onclick: async () => {
      warn.textContent = ''; try { if (!doc) throw new Error('لا يوجد مستند للطباعة'); const pr = pages(); printPages(doc.pages, doc.paper, { copies: Number(copies.value) || 1, range: pr, title: `${safeName(customer?.name || 'عميل')} - ${docTypeName(st.doc)}` });
        if (st.ver === 'cur' && st.doc !== 'receipt') { snaps.push(await addSnapshot({ invoiceId: id, printedAt: nowISO(), version: snaps.length + 1, snapshot: structuredClone(current) })); draw(); } } catch (e) { warn.textContent = e.message; } } }),
    el('button', { className: 'btn light', type: 'button', textContent: 'تصدير PDF', onclick: async () => { warn.textContent = ''; try { if (!doc) throw new Error('لا يوجد مستند'); const bytes = await exportPdf(doc.pages, doc.paper, { range: pages() }), name = `${safeName(customer?.name || 'عميل')} - ${docTypeName(st.doc)} - ${inv.invoiceDate}.pdf`, r = await savePdfBytes(bytes, name, customer, await getBackupFolder(true)); toast(r.where === 'folder' ? 'حُفظت النسخة في مجلد العميل' : 'تم تنزيل ملف PDF'); } catch (e) { warn.textContent = e.message; } } }),
    el('button', { className: 'btn light', type: 'button', textContent: 'حفظ القالب والطابعة كافتراضي لهذا المستند', onclick: async () => { defaults[st.doc] = { templateId: st.tplId, profileId: st.profId }; await savePrintDefaults(defaults); toast('تم حفظ الإعداد الافتراضي'); } }),
    el('button', { className: 'btn light', type: 'button', textContent: 'طباعة صفحة معايرة', onclick: () => { try { const w = doc?.paper.w || 210, h = doc?.paper.h || 297; printPages([calibrationPage({ w, h })], { w, h }, { title: 'صفحة معايرة' }); } catch (e) { warn.textContent = e.message; } } }),
    el('a', { className: 'btn light', href: `#/invoice?id=${id}`, textContent: 'رجوع للفاتورة' }), tpl || st.tplId ? el('a', { className: 'btn light', href: '#/print/templates', textContent: 'إدارة القوالب' }) : '');
  v.replaceChildren(el('div', { className: 'card no-print' }, el('h3', { textContent: `طباعة — ${customer?.name || ''}` }), tools, act, warn), el('div', { className: 'card no-print' }, info, modeBar, stage));
  copies.value = profile()?.copies || 1; draw(); await build();
}

return {renderPrint};
})();
__m["features/printing/templateAdmin"] = (() => {
// إدارة قوالب الطباعة + القوالب الافتراضية لكل مستند + بيانات المعرض والشروط.
const {promptDialog, confirmDialog} = __m["ui/dialog"];
const {el} = __m["core/dom"];
const {toast, toastUndo} = __m["ui/ui"];
const {getTemplates, saveTemplate, deleteTemplate, getBg, setBg, duplicateTemplate, restoreBuiltin, exportTemplateJSON, importTemplateJSON, normalizeTemplate, newElement} = __m["features/printing/templates"];
const {DOC_TYPES, docTypeName, getPrintDefaults, savePrintDefaults, getProfiles} = __m["infrastructure/printerStore"];
const {getBiz, saveBiz, TERM_SECTIONS} = __m["features/printing/fields"];

const opt = (v, t, sel) => el('option', { value: v, textContent: t, selected: !!sel });
const fld = (label, ...c) => el('label', { className: 'f' }, label, ...c);
const download = (name, text) => { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }); document.body.append(a); a.click(); a.remove(); };

async function renderTemplates(v) {
  const draw = async () => {
    const [list, defaults, profiles, biz] = await Promise.all([getTemplates(), getPrintDefaults(), getProfiles(), getBiz()]), err = el('div', { className: 'err' });
    const run = fn => async () => { err.textContent = ''; try { await fn(); } catch (e) { err.textContent = e.message; } };
    const isDef = t => defaults[t.docType]?.templateId === t.id || (!defaults[t.docType]?.templateId && list.find(x => x.docType === t.docType)?.id === t.id);
    /* --- قوالب --- */
    const nName = el('input', { placeholder: 'اسم القالب الجديد' }), nType = el('select', {}, ...DOC_TYPES.map(([a, b]) => opt(a, b))), nBase = el('select', {}, opt('', 'قالب فارغ'), ...list.map(t => opt(t.id, `نسخة من: ${t.name}`)));
    const create = run(async () => {
      const name = nName.value.trim() || 'قالب جديد'; let t;
      if (nBase.value) { t = await duplicateTemplate(nBase.value, name); t.docType = nType.value; t = await saveTemplate(t); }
      else t = await saveTemplate(normalizeTemplate({ name, docType: nType.value, paper: { id: 'A4', w: 210, h: 297, orientation: 'portrait' }, elements: [newElement('logo', { x: 172, y: 10, w: 28, h: 28 })] }));
      location.hash = `#/print/designer?id=${t.id}`;
    });
    const file = el('input', { type: 'file', accept: '.json,application/json', onchange: run(async () => { const f = file.files[0]; if (!f) return; const t = await importTemplateJSON(await f.text()); toast('تم استيراد القالب'); await draw(); }) });
    const rows = list.map(t => el('tr', {}, el('td', {}, el('b', { textContent: t.name }), t.builtin ? el('span', { className: 'chip', textContent: 'أصلي', style: 'margin-inline-start:6px' }) : ''), el('td', { textContent: docTypeName(t.docType) }), el('td', { textContent: `${t.paper.w} × ${t.paper.roll ? 'رول' : t.paper.h} مم` }), el('td', { textContent: isDef(t) ? '✓ افتراضي' : '' }), el('td', { textContent: (t.updatedAt || '').slice(0, 10) }),
      el('td', {}, el('div', { className: 'actions' },
        el('a', { className: 'btn', href: `#/print/designer?id=${t.id}`, textContent: 'تعديل' }),
        el('button', { className: 'btn light', type: 'button', textContent: 'نسخ', onclick: run(async () => { await duplicateTemplate(t.id); await draw(); }) }),
        el('button', { className: 'btn light', type: 'button', textContent: 'إعادة تسمية', onclick: run(async () => { const n = await promptDialog({ title: 'إعادة تسمية القالب', label: 'الاسم الجديد', value: t.name, required: true, confirmText: 'حفظ الاسم' }); if (n) { await saveTemplate({ ...t, name: n }); await draw(); } }) }),
        el('button', { className: 'btn light', type: 'button', textContent: 'افتراضي', onclick: run(async () => { defaults[t.docType] = { ...(defaults[t.docType] || {}), templateId: t.id }; await savePrintDefaults(defaults); await draw(); }) }),
        el('button', { className: 'btn light', type: 'button', textContent: 'تصدير', onclick: run(async () => download(`${t.name}.template.json`, await exportTemplateJSON(t.id))) }),
        t.builtin ? el('button', { className: 'btn light', type: 'button', textContent: 'استعادة الأصلي', onclick: run(async () => { if (await confirmDialog({ title: 'استعادة القالب الأصلي', message: 'سيُستبدل تصميم القالب بالتصميم الأصلي (تُفقد تعديلاتك عليه).', confirmText: 'استعادة', danger: true })) { await restoreBuiltin(t.id); await draw(); } }) })
          : el('button', { className: 'btn danger', type: 'button', textContent: 'حذف', onclick: run(async () => { const snapshot = structuredClone(t), bg = await getBg(t.id); await deleteTemplate(t.id); await draw(); toastUndo(`تم حذف القالب «${snapshot.name}»`, async () => { await saveTemplate(snapshot, false); if (bg) await setBg(snapshot.id, bg); await draw(); }); }) })))));
    /* --- افتراضيات --- */
    const defRows = DOC_TYPES.map(([k, label]) => { const ts = list.filter(t => t.docType === k), d = defaults[k] || {};
      const ts_ = el('select', {}, ...ts.map(t => opt(t.id, t.name, t.id === (d.templateId || ts[0]?.id)))), ps = el('select', {}, ...profiles.map(p => opt(p.id, p.name, p.id === (d.profileId || profiles[0]?.id))));
      const sv = run(async () => { defaults[k] = { templateId: ts_.value, profileId: ps.value }; await savePrintDefaults(defaults); toast('تم الحفظ'); }); ts_.onchange = sv; ps.onchange = sv;
      return el('tr', {}, el('td', { textContent: label }), el('td', {}, ts_), el('td', {}, ps)); });
    /* --- بيانات المعرض والشروط --- */
    const b = structuredClone(biz), inp = (key, ph, multi) => { const i = el(multi ? 'textarea' : 'input', { value: key.split('.').reduce((o, k) => o[k], b) || '', placeholder: ph || '', className: 'wide' }); if (multi) i.rows = 3; i.oninput = () => { const ks = key.split('.'), last = ks.pop(); ks.reduce((o, k) => o[k], b)[last] = i.value; }; return i; };
    const bizCard = el('div', { className: 'card' }, el('h3', { textContent: 'بيانات المعرض والشروط (تُستخدم في كل القوالب)' }), el('div', { className: 'row' }, fld('اسم المعرض', inp('name')), fld('هاتف المعرض', inp('phone')), fld('واتساب', inp('whatsapp')), fld('العنوان', inp('address')), fld('المدير', inp('manager')), fld('الموظف المسؤول', inp('employee'))), fld('العبارة الختامية (التذييل)', inp('footer')), ...TERM_SECTIONS.filter(s => s[0] !== 'clause').map(([k, l]) => fld(l, inp('terms.' + k, '', true))),
      el('div', { className: 'actions' }, el('button', { className: 'btn', type: 'button', textContent: 'حفظ البيانات والشروط', onclick: run(async () => { await saveBiz(b); toast('تم الحفظ'); }) })));
    v.replaceChildren(el('div', { className: 'card' }, el('h3', { textContent: 'قوالب الطباعة' }),
      el('div', { className: 'row' }, fld('اسم القالب', nName), fld('نوع المستند', nType), fld('الأساس', nBase), el('button', { className: 'btn', type: 'button', textContent: 'إنشاء وفتح المصمم', onclick: create }), fld('استيراد قالب (JSON)', file)), err,
      el('div', { className: 'tw' }, el('table', {}, el('thead', {}, el('tr', {}, ...['القالب', 'المستند', 'الورق', '', 'آخر تعديل', 'إجراءات'].map(h => el('th', { textContent: h })))), el('tbody', {}, ...rows)))),
      el('div', { className: 'card' }, el('h3', { textContent: 'الإعدادات الافتراضية لكل نوع مستند' }), el('div', { className: 'tw' }, el('table', {}, el('thead', {}, el('tr', {}, ...['المستند', 'القالب الافتراضي', 'الطابعة الافتراضية'].map(h => el('th', { textContent: h })))), el('tbody', {}, ...defRows)))), bizCard);
  };
  await draw();
}

return {renderTemplates};
})();
__m["features/printing/printerAdmin"] = (() => {
// تعريفات الطابعات ومقاسات الورق ومعايرة الطباعة بالمليمتر (لكل طابعة ولكل مقاس ورق).
const {el} = __m["core/dom"];
const {toast, toastUndo} = __m["ui/ui"];
const {getPapers, saveCustomPapers, getProfiles, saveProfiles, newProfile, PRINTER_TYPES, FEEDS, BUILTIN_PAPERS, paperSize} = __m["infrastructure/printerStore"];
const {calibrationPage, printPages} = __m["features/printing/printing"];
const {uid} = __m["core/formatters"];
const {clamp} = __m["domain/layoutOps"];

const opt = (v, t, sel) => el('option', { value: v, textContent: t, selected: !!sel });
const fld = (label, ...c) => el('label', { className: 'f' }, label, ...c);
const num = (val, set, o = {}) => { const i = el('input', { type: 'number', value: val, step: o.step || 1, style: 'width:100px' }); i.oninput = () => { if (i.value !== '') set(Number(i.value)); }; return i; };
const PRESET = { thermal80: ['T80', 'roll'], thermal58: ['T58', 'roll'], dotmatrix: ['A4', 'continuous'] };

async function renderPrinters(v) {
  const draw = async () => {
    const [papers, profiles] = await Promise.all([getPapers(), getProfiles()]), err = el('div', { className: 'err' }), custom = papers.filter(p => !BUILTIN_PAPERS.some(b => b.id === p.id));
    const run = fn => async () => { err.textContent = ''; try { await fn(); } catch (e) { err.textContent = e.message; } };
    const pn = el('input', { placeholder: 'اسم المقاس' }), pw = el('input', { type: 'number', placeholder: 'العرض مم', style: 'width:110px' }), ph = el('input', { type: 'number', placeholder: 'الارتفاع مم', style: 'width:110px' });
    const paperCard = el('div', { className: 'card' }, el('h3', { textContent: 'مقاسات الورق' }),
      el('div', { className: 'tw' }, el('table', {}, el('thead', {}, el('tr', {}, ...['المقاس', 'العرض × الارتفاع (مم)', ''].map(h => el('th', { textContent: h })))), el('tbody', {}, ...papers.map(p => el('tr', {}, el('td', { textContent: p.name }), el('td', { textContent: p.roll ? `${p.w} × تلقائي (رول)` : `${p.w} × ${p.h}` }), el('td', {}, BUILTIN_PAPERS.some(b => b.id === p.id) ? '' : el('button', { className: 'btn danger', type: 'button', textContent: 'حذف', onclick: run(async () => { if (profiles.some(x => x.paperId === p.id)) throw new Error('المقاس مستخدم في تعريف طابعة'); await saveCustomPapers(custom.filter(c => c.id !== p.id)); await draw(); }) }))))))),
      el('div', { className: 'row' }, fld('مقاس جديد', pn), fld('العرض', pw), fld('الارتفاع', ph), el('button', { className: 'btn', type: 'button', textContent: 'إضافة', onclick: run(async () => { const w = Number(pw.value), h = Number(ph.value); if (!pn.value.trim() || !(w >= 20 && w <= 2000) || !(h >= 20 && h <= 5000)) throw new Error('أدخل اسماً وأبعاداً صحيحة بالمليمتر (العرض 20–2000، الارتفاع 20–5000)'); await saveCustomPapers([...custom, { id: 'c-' + uid().slice(0, 8), name: pn.value.trim(), w, h }]); await draw(); }) })), err);
    const profCards = profiles.map(p => {
      const sel = (opts, val, set) => { const s = el('select', {}, ...opts.map(([a, b]) => opt(a, b, a === val))); s.onchange = () => set(s.value); return s; };
      let calPaper = p.paperId; const calBox = el('div', { className: 'row' });
      const drawCal = () => { const c = p.calib[calPaper] = { dx: 0, dy: 0, sx: 100, sy: 100, ...(p.calib[calPaper] || {}) }; calBox.replaceChildren(fld('إزاحة X (مم)', num(c.dx, x => { c.dx = clamp(x, -50, 50); }, { step: .1 })), fld('إزاحة Y (مم)', num(c.dy, x => { c.dy = clamp(x, -50, 50); }, { step: .1 })), fld('قياس أفقي %', num(c.sx, x => { c.sx = clamp(x, 90, 110); }, { step: .1 })), fld('قياس رأسي %', num(c.sy, x => { c.sy = clamp(x, 90, 110); }, { step: .1 }))); };
      drawCal(); const paperSel = el('select', {}, ...papers.map(q => opt(q.id, q.name, q.id === p.paperId))), calSel = el('select', {}, ...papers.map(q => opt(q.id, q.name, q.id === calPaper)));
      paperSel.onchange = () => { p.paperId = paperSel.value; }; calSel.onchange = () => { calPaper = calSel.value; drawCal(); };
      const typeSel = sel(PRINTER_TYPES, p.type, x => { p.type = x; const pre = PRESET[x]; if (pre) { p.paperId = pre[0]; p.feed = pre[1]; paperSel.value = pre[0]; } });
      const name = el('input', { value: p.name, oninput: () => { p.name = name.value; } });
      return el('details', { className: 'card', open: profiles.length <= 2 }, el('summary', { textContent: `${p.name} — ${(PRINTER_TYPES.find(t => t[0] === p.type) || [0, p.type])[1]}`, style: 'font-weight:700;cursor:pointer' }),
        el('div', { className: 'row' }, fld('الاسم', name), fld('النوع', typeSel), fld('الورق الافتراضي', paperSel), fld('الاتجاه', sel([['portrait', 'عمودي'], ['landscape', 'أفقي']], p.orientation, x => { p.orientation = x; })), fld('نوع التغذية', sel(FEEDS, p.feed, x => { p.feed = x; })), fld('عدد النسخ', num(p.copies, x => { p.copies = clamp(Math.round(x), 1, 99); })), fld('حجم الخط %', num(p.fontScale, x => { p.fontScale = clamp(x, 50, 200); }))),
        el('div', { className: 'row' }, ...[['top', 'هامش أعلى'], ['bottom', 'هامش أسفل'], ['left', 'هامش يسار'], ['right', 'هامش يمين']].map(([k, l]) => fld(l + ' (مم)', num(p.margins[k], x => { p.margins[k] = clamp(x, 0, 50); }, { step: .5 })))),
        el('h4', { textContent: 'معايرة الطباعة لمقاس الورق' }), fld('مقاس الورق', calSel), calBox,
        el('label', { className: 'dz-cols' }, el('label', {}, el('input', { type: 'checkbox', checked: p.escpos.cutter, onchange: ev => { p.escpos.cutter = ev.target.checked; } }), ' قاطع الورق (ESC/POS — قيد التجهيز: يُحفظ الإعداد فقط)')), el('label', { className: 'dz-cols' }, el('label', {}, el('input', { type: 'checkbox', checked: p.escpos.drawer, onchange: ev => { p.escpos.drawer = ev.target.checked; } }), ' درج النقود (ESC/POS — قيد التجهيز)')),
        el('div', { className: 'actions' }, el('button', { className: 'btn', type: 'button', textContent: 'حفظ', onclick: run(async () => { await saveProfiles(profiles); toast('تم حفظ تعريف الطابعة'); await draw(); }) }),
          el('button', { className: 'btn light', type: 'button', textContent: 'طباعة صفحة معايرة', onclick: run(async () => { const pp = papers.find(q => q.id === calPaper) || papers[0], sz = paperSize(pp, p.orientation), h = sz.h || 200; printPages([calibrationPage({ w: sz.w, h })], { w: sz.w, h }, { title: 'صفحة معايرة' }); }) }),
          el('button', { className: 'btn light', type: 'button', textContent: 'نسخ', onclick: run(async () => { await saveProfiles([...profiles, { ...structuredClone(p), id: uid(), name: p.name + ' (نسخة)' }]); await draw(); }) }),
          el('button', { className: 'btn danger', type: 'button', textContent: 'حذف', onclick: run(async () => { if (profiles.length < 2) throw new Error('يجب بقاء تعريف طابعة واحد على الأقل'); const before = structuredClone(profiles); await saveProfiles(profiles.filter(x => x.id !== p.id)); await draw(); toastUndo(`تم حذف تعريف الطابعة «${p.name}»`, async () => { await saveProfiles(before); await draw(); }); }) })));
    });
    v.replaceChildren(el('div', { className: 'card' }, el('h3', { textContent: 'الطابعات' }),
      el('div', { className: 'actions' }, el('button', { className: 'btn', type: 'button', textContent: 'إضافة تعريف طابعة', onclick: run(async () => { await saveProfiles([...profiles, newProfile()]); await draw(); }) }))), ...profCards, paperCard);
  };
  await draw();
}

return {renderPrinters};
})();
__m["features/printing/designer"] = (() => {
// مصمم قوالب الطباعة: لوحة ورقة بالمليمتر (سحب/تحجيم/محاذاة/تحديد متعدد/تراجع) + لوحة خصائص + معاينة صفحات فعلية.
const {confirmDialog} = __m["ui/dialog"];
const {el} = __m["core/dom"];
const {toast} = __m["ui/ui"];
const {getKV, getAll, get, getByIndex} = __m["infrastructure/db/store"];
const {getTemplate, saveTemplate, restoreBuiltin, newElement, TYPE_NAMES, THEME_LABELS, FONTS, getBg, setBg, exportTemplateJSON} = __m["features/printing/templates"];
const {FIELDS, makeCtx, getBiz, fieldLabel, DEFAULT_CLAUSE_TEXT, TERM_SECTIONS} = __m["features/printing/fields"];
const {renderDesignElement, renderDocument, PX_PER_MM} = __m["features/printing/renderDoc"];
const {alignElements, centerOnPage, distribute, sameSize, reorder, snap, round, clamp} = __m["domain/layoutOps"];
const {getPapers, DOC_TYPES, paperSize, getProfiles, getCalib} = __m["infrastructure/printerStore"];
const {printPages, sampleDoc, calibrationPage, scaledSheet, fileToDataUrl} = __m["features/printing/printing"];
const {formatDate} = __m["core/formatters"];

const opt = (v, t, sel) => el('option', { value: v, textContent: t, selected: !!sel });
const fld = (label, ...c) => el('label', { className: 'dz-fld' }, el('span', { textContent: label }), ...c);
const hexOf = (th, v) => /^#[0-9a-f]{6}$/i.test(v) ? v : (v && v[0] === '@' && /^#[0-9a-f]{6}$/i.test(th[v.slice(1)]) ? th[v.slice(1)] : '#ffffff');
const download = (name, text, type = 'application/json') => { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); };

async function renderDesigner(v, params) {
  const id = params.get('id'), found = await getTemplate(id); if (!found) throw new Error('القالب غير موجود');
  let tpl = structuredClone(found), bgData = await getBg(id);
  const [papers, profiles, biz, clauseText, invList, customers] = await Promise.all([getPapers(), getProfiles(), getBiz(), getKV('settings', 'priceClause', DEFAULT_CLAUSE_TEXT), getAll('invoices'), getAll('customers')]);
  const custName = Object.fromEntries(customers.map(c => [c.id, c.name]));
  let data = sampleDoc(), profileId = profiles[0]?.id || '', mode = 'edit', zoom = 1, snapStep = 1, showGrid = true, showBg = true, dirty = false, clip = [];
  const sel = new Set(), hist = [], redo = []; let ctx = null, drag = null;
  v.classList.add('dz-view');
  const snapshot = () => JSON.stringify({ name: tpl.name, docType: tpl.docType, paper: tpl.paper, theme: tpl.theme, bg: tpl.bg, opts: tpl.opts, calib: tpl.calib, elements: tpl.elements });
  hist.push(snapshot());
  const E = i => tpl.elements.find(e => e.id === i), selEls = () => [...sel].map(E).filter(Boolean), pageH = () => tpl.paper.roll ? (tpl.paper.ch || 200) : tpl.paper.h;
  const mkCtx = () => { ctx = makeCtx(data, { biz, clause: clauseText, payment: data.payments.find(p => p.status === 'active') || null, docNo: '00001', docTitle: (DOC_TYPES.find(d => d[0] === tpl.docType) || [0, tpl.name])[1] }); };
  mkCtx();

  /* ---------- الحالة والتاريخ ---------- */
  const status = el('span', { className: 'dz-status' });
  const setDirty = d => { dirty = d; status.textContent = d ? '● تعديلات غير محفوظة' : 'محفوظ'; status.style.color = d ? '#b45309' : ''; onbeforeunload = d ? () => 'لديك تعديلات غير محفوظة' : null; };
  const commit = () => { const s = snapshot(); if (s === hist[hist.length - 1]) return; hist.push(s); if (hist.length > 80) hist.shift(); redo.length = 0; setDirty(true); };
  const restore = s => { const o = JSON.parse(s); Object.assign(tpl, { name: o.name, docType: o.docType, paper: o.paper, theme: o.theme, bg: o.bg, opts: o.opts, calib: o.calib, elements: o.elements }); [...sel].forEach(i => { if (!E(i)) sel.delete(i); }); mkCtx(); fullRedraw(); };
  const undo = () => { if (hist.length < 2) return; redo.push(hist.pop()); restore(hist[hist.length - 1]); setDirty(true); };
  const redoFn = () => { if (!redo.length) return; const s = redo.pop(); hist.push(s); restore(s); setDirty(true); };

  /* ---------- اللوحة ---------- */
  const page = el('div', { className: 'dz-page' }), sizer = el('div', { className: 'dz-sizer' }, page), stage = el('div', { className: 'dz-stage' }, sizer);
  const gridL = el('div', { className: 'dz-grid' }), ov = el('div', { className: 'dz-ov' });
  const toMM = ev => { const r = page.getBoundingClientRect(); return { x: (ev.clientX - r.left) / (r.width / tpl.paper.w), y: (ev.clientY - r.top) / (r.height / pageH()) }; };
  function layout() {
    const W = tpl.paper.w, H = pageH(), pm = PX_PER_MM * zoom;
    page.style.cssText = `width:${W}mm;height:${H}mm;transform:scale(${zoom});`; sizer.style.width = W * pm + 'px'; sizer.style.height = H * pm + 'px';
    const g = 'rgba(37,99,235,.28)', g5 = 'rgba(37,99,235,.12)', g1 = 'rgba(37,99,235,.07)';
    gridL.style.display = showGrid ? '' : 'none';
    gridL.style.backgroundImage = `linear-gradient(to right,${g} .12mm,transparent .12mm),linear-gradient(to bottom,${g} .12mm,transparent .12mm),linear-gradient(to right,${g5} .1mm,transparent .1mm),linear-gradient(to bottom,${g5} .1mm,transparent .1mm)${zoom >= 1.4 ? `,linear-gradient(to right,${g1} .08mm,transparent .08mm),linear-gradient(to bottom,${g1} .08mm,transparent .08mm)` : ''}`;
    gridL.style.backgroundSize = `10mm 10mm,10mm 10mm,5mm 5mm,5mm 5mm${zoom >= 1.4 ? ',1mm 1mm,1mm 1mm' : ''}`;
    sizer.querySelectorAll('.dz-ruler').forEach(r => r.remove());
    const rh = el('div', { className: 'dz-ruler', style: `left:0;top:-20px;width:${W * pm}px;height:18px` }), rv = el('div', { className: 'dz-ruler', style: `left:-24px;top:0;width:22px;height:${H * pm}px` });
    for (let x = 0; x <= W; x += 10) rh.append(el('span', { textContent: x / 10, style: `left:${x * pm + 2}px;top:3px` }));
    for (let y = 0; y <= H; y += 10) rv.append(el('span', { textContent: y / 10, style: `top:${y * pm + 1}px;left:3px` }));
    sizer.append(rh, rv);
  }
  function bgNode() { if (!showBg || !bgData || !tpl.bg.has) return null; return el('div', { style: `position:absolute;left:${tpl.bg.x}mm;top:${tpl.bg.y}mm;width:${tpl.bg.w}mm;height:${tpl.bg.h}mm;opacity:${tpl.bg.opacity};background-image:url(${bgData});background-size:100% 100%;z-index:0;pointer-events:none` }); }
  const nodeFor = e => { const n = renderDesignElement(e, tpl, ctx); if (!e.visible) n.style.opacity = '.3'; return n; };
  function drawEls() { page.replaceChildren(...[bgNode()].filter(Boolean), ...[...tpl.elements].sort((a, b) => a.z - b.z).map(nodeFor), gridL, ov); drawSel(); }
  function refreshEl(e) { const old = page.querySelector(`.pp-el[data-id="${e.id}"]`), n = nodeFor(e); if (old) old.replaceWith(n); else page.insertBefore(n, gridL); drawSel(); }
  function drawSel() {
    ov.replaceChildren(); const els = selEls();
    els.forEach(e => {
      const b = el('div', { className: 'dz-sel' + (els.length > 1 ? ' multi' : ''), style: `left:${e.x}mm;top:${e.y}mm;width:${e.w}mm;height:${Math.max(e.h, 0.4)}mm` });
      if (els.length === 1) for (const [d, cx, cy] of [['nw', 0, 0], ['n', .5, 0], ['ne', 1, 0], ['w', 0, .5], ['e', 1, .5], ['sw', 0, 1], ['s', .5, 1], ['se', 1, 1]]) { const h = el('div', { className: 'dz-h', style: `left:calc(${cx * 100}% - 1.2mm);top:calc(${cy * 100}% - 1.2mm);cursor:${d}-resize` }); h.dataset.h = d; b.append(h); }
      ov.append(b);
    });
  }
  const guides = []; const clearGuides = () => { guides.splice(0).forEach(g => g.remove()); };
  const guide = (vertical, pos) => { const g = el('div', { className: 'dz-guide', style: vertical ? `left:${pos}mm;top:0;width:.25mm;height:100%` : `top:${pos}mm;left:0;height:.25mm;width:100%` }); ov.append(g); guides.push(g); };
  function snapMove(prim, nx, ny, skip) {
    const others = tpl.elements.filter(e => !skip.has(e.id) && e.visible), W = tpl.paper.w, H = pageH(), tol = 1.2; clearGuides();
    const xs = [0, W / 2, W, ...others.flatMap(o => [o.x, o.x + o.w / 2, o.x + o.w])], ys = [0, H / 2, H, ...others.flatMap(o => [o.y, o.y + o.h / 2, o.y + o.h])];
    const fit = (vals, lines) => { let best = null; for (const a of vals) for (const l of lines) { const d = l - a; if (Math.abs(d) <= tol && (best === null || Math.abs(d) < Math.abs(best.d))) best = { d, l }; } return best; };
    const bx = fit([nx, nx + prim.w / 2, nx + prim.w], xs), by = fit([ny, ny + prim.h / 2, ny + prim.h], ys);
    if (snapStep > 0 && !bx) nx = snap(nx, snapStep); if (snapStep > 0 && !by) ny = snap(ny, snapStep);
    if (bx) { nx += bx.d; guide(true, bx.l); } if (by) { ny += by.d; guide(false, by.l); }
    return [round(nx), round(ny)];
  }
  page.addEventListener('pointerdown', ev => {
    if (mode !== 'edit' || ev.button !== 0) return; const p = toMM(ev), hnd = ev.target.closest('[data-h]'), hit = ev.target.closest('.pp-el'); page.setPointerCapture(ev.pointerId);
    if (hnd) { const e = selEls()[0]; drag = { kind: 'resize', dir: hnd.dataset.h, start: p, o: { x: e.x, y: e.y, w: e.w, h: e.h }, id: e.id, moved: false }; return; }
    if (hit) {
      const i = hit.dataset.id; if (ev.shiftKey || ev.ctrlKey || ev.metaKey) { sel.has(i) ? sel.delete(i) : sel.add(i); } else if (!sel.has(i)) { sel.clear(); sel.add(i); }
      drag = { kind: 'move', start: p, prim: i, origs: new Map(selEls().map(e => [e.id, { x: e.x, y: e.y }])), moved: false }; drawSel(); renderProps(); return;
    }
    if (!ev.shiftKey) sel.clear(); drag = { kind: 'marq', start: p, box: el('div', { className: 'dz-marq' }) }; ov.append(drag.box); drawSel(); renderProps();
  });
  page.addEventListener('pointermove', ev => {
    if (!drag) return; const p = toMM(ev), dx = p.x - drag.start.x, dy = p.y - drag.start.y;
    if (drag.kind === 'move') {
      if (!drag.moved && Math.hypot(dx, dy) < 0.4) return; drag.moved = true; const prim = E(drag.prim), o = drag.origs.get(drag.prim);
      const [nx, ny] = snapMove(prim, o.x + dx, o.y + dy, new Set(drag.origs.keys())), ddx = nx - o.x, ddy = ny - o.y;
      for (const [i, oo] of drag.origs) { const e = E(i); e.x = round(oo.x + ddx); e.y = round(oo.y + ddy); const n = page.querySelector(`.pp-el[data-id="${i}"]`); if (n) { n.style.left = e.x + 'mm'; n.style.top = e.y + 'mm'; } }
      const sels = ov.querySelectorAll('.dz-sel'); selEls().forEach((e, k) => { sels[k].style.left = e.x + 'mm'; sels[k].style.top = e.y + 'mm'; });
    } else if (drag.kind === 'resize') {
      drag.moved = true; const e = E(drag.id), o = drag.o, d = drag.dir; let { x, y, w, h } = o; const sn = v => snapStep > 0 ? snap(v, snapStep) : round(v);
      if (d.includes('e')) w = Math.max(1, sn(o.x + o.w + dx) - o.x); if (d.includes('s')) h = Math.max(0.2, sn(o.y + o.h + dy) - o.y);
      if (d.includes('w')) { const nx = Math.min(sn(o.x + dx), o.x + o.w - 1); w = o.x + o.w - nx; x = nx; } if (d.includes('n')) { const ny = Math.min(sn(o.y + dy), o.y + o.h - 0.2); h = o.y + o.h - ny; y = ny; }
      Object.assign(e, { x: round(x), y: round(y), w: round(w), h: round(h) }); refreshEl(e);
    } else if (drag.kind === 'marq') {
      const x1 = Math.min(p.x, drag.start.x), y1 = Math.min(p.y, drag.start.y), x2 = Math.max(p.x, drag.start.x), y2 = Math.max(p.y, drag.start.y);
      drag.box.style.cssText = `left:${x1}mm;top:${y1}mm;width:${x2 - x1}mm;height:${y2 - y1}mm`;
      sel.clear(); tpl.elements.forEach(e => { if (e.x < x2 && e.x + e.w > x1 && e.y < y2 && e.y + Math.max(e.h, .5) > y1) sel.add(e.id); }); drag.sel = true;
    }
  });
  const endDrag = () => { if (!drag) return; const d = drag; drag = null; clearGuides(); d.box?.remove(); if (d.moved) { commit(); selEls().forEach(refreshEl); } drawSel(); renderProps(); };
  page.addEventListener('pointerup', endDrag); page.addEventListener('pointercancel', endDrag);

  /* ---------- عمليات التعديل ---------- */
  const applySel = (fn, { redrawProps = false } = {}) => { const els = selEls(); els.forEach(fn); els.forEach(refreshEl); setDirty(true); if (redrawProps) renderProps(); };
  const addEl = (type, over = {}) => {
    const e = newElement(type, over), r = stage.getBoundingClientRect(), pm = PX_PER_MM * zoom;
    if (over.x === undefined) { e.x = round(clamp((stage.scrollLeft + r.width / 2 - 28) / pm - e.w / 2, 0, tpl.paper.w - e.w)); e.y = round(clamp((stage.scrollTop + r.height / 2 - 28) / pm - e.h / 2, 0, pageH() - e.h)); }
    e.z = Math.max(0, ...tpl.elements.map(x => x.z)) + 1; tpl.elements.push(e); sel.clear(); sel.add(e.id); commit(); drawEls(); renderProps(); renderLayers(); return e;
  };
  const del = () => { if (!sel.size) return; tpl.elements = tpl.elements.filter(e => !sel.has(e.id)); sel.clear(); commit(); drawEls(); renderProps(); renderLayers(); };
  const dup = () => { const els = selEls(); if (!els.length) return; sel.clear(); for (const e of els) { const c = structuredClone(e); c.id = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()); c.x = round(e.x + 4); c.y = round(e.y + 4); c.z = Math.max(...tpl.elements.map(x => x.z)) + 1; c.name += ' (نسخة)'; tpl.elements.push(c); sel.add(c.id); } commit(); drawEls(); renderProps(); renderLayers(); };
  const nudge = (dx, dy) => { if (!sel.size) return; applySel(e => { e.x = round(e.x + dx); e.y = round(e.y + dy); }); commit(); };
  const kd = ev => {
    if (!v.isConnected) return removeEventListener('keydown', kd); const t = ev.target; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || mode !== 'edit') return;
    const k = ev.key, ctl = ev.ctrlKey || ev.metaKey, st = ev.shiftKey ? 5 : ev.altKey ? 0.1 : 0.5;
    if (ctl && k === 'z') { ev.preventDefault(); ev.shiftKey ? redoFn() : undo(); } else if (ctl && k === 'y') { ev.preventDefault(); redoFn(); }
    else if (ctl && k === 'd') { ev.preventDefault(); dup(); } else if (ctl && k === 'a') { ev.preventDefault(); tpl.elements.forEach(e => sel.add(e.id)); drawSel(); renderProps(); }
    else if (ctl && k === 'c') { clip = selEls().map(e => structuredClone(e)); } else if (ctl && k === 'v' && clip.length) { sel.clear(); for (const e of clip) { const c = structuredClone(e); c.id = crypto.randomUUID(); c.x = round(c.x + 5); c.y = round(c.y + 5); c.z = Math.max(...tpl.elements.map(x => x.z)) + 1; tpl.elements.push(c); sel.add(c.id); } commit(); drawEls(); renderProps(); renderLayers(); }
    else if (k === 'Delete' || k === 'Backspace') { ev.preventDefault(); del(); } else if (k === 'Escape') { sel.clear(); drawSel(); renderProps(); }
    else if (k === 'ArrowLeft') { ev.preventDefault(); nudge(-st, 0); } else if (k === 'ArrowRight') { ev.preventDefault(); nudge(st, 0); } else if (k === 'ArrowUp') { ev.preventDefault(); nudge(0, -st); } else if (k === 'ArrowDown') { ev.preventDefault(); nudge(0, st); }
  };
  addEventListener('keydown', kd);

  /* ---------- خصائص ---------- */
  const side = el('div', { className: 'dz-side' }), props = el('div', { className: 'dz-props' }), layers = el('ul', { className: 'dz-layers' });
  const numBox = (val, set, o = {}) => { const i = el('input', { type: 'number', value: round(val ?? 0, 2), step: o.step || 0.5 }); if (o.min !== undefined) i.min = o.min; if (o.max !== undefined) i.max = o.max; i.oninput = () => { if (i.value !== '') set(Number(i.value)); }; i.onchange = commit; return i; };
  const txtBox = (val, set, multi) => { const i = el(multi ? 'textarea' : 'input', { value: val ?? '' }); if (multi) i.rows = 4; i.oninput = () => set(i.value); i.onchange = commit; return i; };
  const checkBox = (label, val, set) => el('label', { className: 'dz-cols' }, el('label', {}, el('input', { type: 'checkbox', checked: !!val, onchange: ev => { set(ev.target.checked); commit(); } }), ' ' + label));
  const selBox = (opts, val, set) => { const s = el('select', {}, ...opts.map(([a, b]) => opt(a, b, a === val))); s.onchange = () => { set(s.value); commit(); }; return s; };
  function colorCtl(val, set, allowNone) {
    const sel = el('select', {}, ...(allowNone ? [opt('', 'بدون')] : []), ...Object.entries(THEME_LABELS).map(([k, l]) => opt('@' + k, l)), opt('custom', 'لون مخصص…')), ci = el('input', { type: 'color', value: hexOf(tpl.theme, val) });
    sel.value = !val ? '' : val[0] === '@' ? val : 'custom'; if (!val && !allowNone) sel.value = 'custom';
    sel.onchange = () => { set(sel.value === 'custom' ? ci.value : sel.value); ci.value = hexOf(tpl.theme, sel.value === 'custom' ? ci.value : sel.value); commit(); };
    ci.oninput = () => { sel.value = 'custom'; set(ci.value); }; ci.onchange = commit; return el('div', { className: 'dz-colors' }, sel, ci);
  }
  const tokenInsert = ta => { const s = el('select', {}, opt('', 'إدراج حقل بيانات…'), ...FIELDS.map(([k, l]) => opt(k, l))); s.onchange = () => { if (!s.value) return; const t = `{${s.value}}`, a = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, a) + t + ta.value.slice(ta.selectionEnd ?? a); ta.oninput(); ta.onchange(); s.value = ''; }; return s; };
  function colsEditor(e, defs) {
    const wrap = el('div', { className: 'dz-cols' });
    e.props.cols.forEach((c, i) => wrap.append(el('div', { style: 'display:flex;gap:4px;align-items:center' },
      el('input', { type: 'checkbox', checked: c.v, onchange: ev => { c.v = ev.target.checked; refreshEl(e); commit(); } }), el('input', { value: c.l, style: 'flex:1;min-height:30px', oninput: ev => { c.l = ev.target.value; refreshEl(e); setDirty(true); }, onchange: commit }),
      el('input', { type: 'number', value: c.w, min: 2, max: 80, title: 'العرض النسبي', oninput: ev => { c.w = Math.max(1, Number(ev.target.value) || 1); refreshEl(e); setDirty(true); }, onchange: commit }),
      el('button', { className: 'btn light', type: 'button', textContent: '↑', onclick: () => { if (i > 0) { [e.props.cols[i - 1], e.props.cols[i]] = [e.props.cols[i], e.props.cols[i - 1]]; refreshEl(e); commit(); renderProps(); } } }),
      el('button', { className: 'btn light', type: 'button', textContent: '↓', onclick: () => { if (i < e.props.cols.length - 1) { [e.props.cols[i + 1], e.props.cols[i]] = [e.props.cols[i], e.props.cols[i + 1]]; refreshEl(e); commit(); renderProps(); } } }))));
    return wrap;
  }
  function typeProps(e) {
    const p = e.props, out = [], re = () => refreshEl(e);
    if (e.type === 'text') { const t = txtBox(p.text, x => { p.text = x; re(); setDirty(true); }, true); out.push(fld('النص (يدعم {الحقول})', t, tokenInsert(t)), checkBox('تصغير الخط تلقائياً ليتسع', p.fit, x => { p.fit = x; })); }
    if (e.type === 'field') out.push(fld('الحقل', selBox(FIELDS, p.field, x => { p.field = x; if (!p.label || FIELDS.some(f => p.label === f[1] + ': ')) p.label = fieldLabel(x) + ': '; re(); renderProps(); })), fld('العنوان قبل القيمة', txtBox(p.label, x => { p.label = x; re(); setDirty(true); })));
    if (e.type === 'logo') out.push(checkBox('اقتصاص دائري (كما في الشعار الأصلي)', p.circle, x => { p.circle = x; re(); }));
    if (e.type === 'image') out.push(fld('رفع صورة', el('input', { type: 'file', accept: 'image/*', onchange: async ev => { const f = ev.target.files[0]; if (!f) return; try { p.src = await fileToDataUrl(f, 900, 'image/png'); re(); commit(); } catch (er) { toast(er.message); } } })), el('button', { className: 'btn light', type: 'button', textContent: 'إزالة الصورة', onclick: () => { p.src = ''; re(); commit(); } }));
    if (e.type === 'items') out.push(colsEditor(e), checkBox('خلفيات متبادلة للأصناف', p.zebra, x => { p.zebra = x; re(); }), checkBox('إخفاء أعمدة الأسعار تلقائياً إن لم تُسعَّر الأصناف', p.autoHidePrice, x => { p.autoHidePrice = x; re(); }), checkBox('تقليص الجدول حسب عدد الأصناف (للأوراق غير المطبوعة)', p.shrink, x => { p.shrink = x; }));
    if (e.type === 'items') {
      const onFill = x => { p.fill = x; re(); };
      out.push(checkBox('ملء مساحة الجدول (يتمدد ويتقلص والرأس والتذييل ثابتان)', p.fill, onFill));
    }
    if (e.type === 'payments') out.push(fld('العنوان', txtBox(p.title, x => { p.title = x; re(); setDirty(true); })), colsEditor(e));
    if (e.type === 'totals') out.push(...[['net', 'الإجمالي النهائي'], ['paid', 'المدفوعات'], ['remaining', 'المتبقي'], ['credit', 'رصيد دائن (يظهر عند وجود زيادة)']].map(([k, l]) => checkBox(l, p.rows[k], x => { p.rows[k] = x; re(); })), checkBox('عرض الإجمالي بالحروف العربية', p.words, x => { p.words = x; re(); }));
    if (e.type === 'terms') out.push(fld('العنوان', txtBox(p.title, x => { p.title = x; re(); setDirty(true); })), ...TERM_SECTIONS.map(([k, l]) => checkBox(l, p.sections.includes(k), x => { p.sections = x ? [...new Set([...p.sections, k])] : p.sections.filter(s => s !== k); re(); })), checkBox('تصغير الخط تلقائياً ليتسع', p.fit, x => { p.fit = x; }));
    if (e.type === 'qr') { const t = txtBox(p.text, x => { p.text = x; re(); setDirty(true); }, true); out.push(fld('محتوى الرمز (يدعم {الحقول})', t, tokenInsert(t))); }
    if (e.type === 'signature') out.push(fld('العنوان', txtBox(p.label, x => { p.label = x; re(); setDirty(true); })), fld('الشكل', selBox([['line', 'خط توقيع'], ['stamp', 'مربع ختم']], p.kind, x => { p.kind = x; re(); })));
    if (e.type === 'pagenum') out.push(fld('الصيغة ({page} و{pages})', txtBox(p.text, x => { p.text = x; re(); setDirty(true); })));
    return out;
  }
  function alignBar(els) {
    const pg = { w: tpl.paper.w, h: pageH() }, run = fn => () => { fn(); els.forEach(refreshEl); commit(); renderProps(); }, b = (t, fn, title) => el('button', { type: 'button', textContent: t, title, onclick: run(fn) });
    return el('div', { className: 'dz-tools' }, b('⇤ يسار', () => alignElements(els, 'left', pg)), b('↔ منتصف', () => alignElements(els, 'hcenter', pg)), b('⇥ يمين', () => alignElements(els, 'right', pg)), b('⤒ أعلى', () => alignElements(els, 'top', pg)), b('↕ وسط', () => alignElements(els, 'vmiddle', pg)), b('⤓ أسفل', () => alignElements(els, 'bottom', pg)),
      b('توزيع أفقي', () => { if (!distribute(els, 'x')) toast('التوزيع يحتاج 3 عناصر فأكثر'); }), b('توزيع رأسي', () => { if (!distribute(els, 'y')) toast('التوزيع يحتاج 3 عناصر فأكثر'); }), b('نفس العرض', () => sameSize(els, 'w')), b('نفس الارتفاع', () => sameSize(els, 'h')),
      b('توسيط الصفحة ↔', () => centerOnPage(els, 'x', pg)), b('توسيط الصفحة ↕', () => centerOnPage(els, 'y', pg)));
  }
  const orderBar = () => { const go = m => () => { reorder(tpl.elements, [...sel], m); drawEls(); commit(); renderLayers(); }; return el('div', { className: 'dz-tools' }, ...[['أمام الكل', 'front'], ['للأمام', 'up'], ['للخلف', 'down'], ['خلف الكل', 'back']].map(([t, m]) => el('button', { type: 'button', textContent: t, onclick: go(m) }))); };
  function renderProps() {
    props.replaceChildren(); const els = selEls();
    if (!els.length) return templatePanel();
    const first = els[0], s = first.style, multi = els.length > 1;
    props.append(el('h4', { textContent: multi ? `تحديد متعدد (${els.length})` : `${TYPE_NAMES[first.type]}` }), alignBar(els), orderBar());
    if (!multi) props.append(fld('اسم العنصر', txtBox(first.name, x => { first.name = x; setDirty(true); }, false)), checkBox('ظاهر في الطباعة', first.visible, x => { first.visible = x; refreshEl(first); renderLayers(); }),
      el('div', { className: 'dz-row2' }, fld('الصفحات', selBox([['all', 'كل الصفحات'], ['first', 'الأولى فقط'], ['last', 'الأخيرة فقط']], first.page, x => { first.page = x; })), fld('الحركة مع الجدول', selBox([['0', 'ثابت'], ['1', 'يتحرك مع الجدول']], first.flow ? '1' : '0', x => { first.flow = x === '1'; })), ),
      el('h4', { textContent: 'الموضع والمقاس (مم)' }), el('div', { className: 'dz-row4' }, fld('X', numBox(first.x, x => applySel(e => { e.x = x; }))), fld('Y', numBox(first.y, x => applySel(e => { e.y = x; }))), fld('عرض', numBox(first.w, x => applySel(e => { e.w = Math.max(.1, x); }), { min: .1 })), fld('ارتفاع', numBox(first.h, x => applySel(e => { e.h = Math.max(0, x); }), { min: 0 }))));
    props.append(el('h4', { textContent: 'الخط والمحاذاة' }),
      el('div', { className: 'dz-row2' }, fld('حجم الخط (pt)', numBox(s.fs, x => applySel(e => { e.style.fs = clamp(x, 3, 96); }), { step: .5, min: 3 })), fld('الخط', selBox(FONTS.map(f => [f, f]), s.ff, x => applySel(e => { e.style.ff = x; })))),
      el('div', { className: 'dz-row2' }, fld('المحاذاة', selBox([['right', 'يمين'], ['center', 'وسط'], ['left', 'يسار']], s.align, x => applySel(e => { e.style.align = x; }))), fld('الاتجاه', selBox([['rtl', 'عربي RTL'], ['ltr', 'لاتيني LTR']], s.dir, x => applySel(e => { e.style.dir = x; })))),
      el('div', { className: 'dz-row2' }, fld('المحاذاة الرأسية', selBox([['top', 'أعلى'], ['middle', 'وسط'], ['bottom', 'أسفل']], s.va, x => applySel(e => { e.style.va = x; }))), fld('تباعد الأسطر', numBox(s.lh, x => applySel(e => { e.style.lh = clamp(x, .8, 4); }), { step: .05 }))),
      checkBox('خط عريض', s.bold, x => applySel(e => { e.style.bold = x; })), checkBox('زخرفة هندسية ذهبية على الخلفية', s.pat, x => applySel(e => { e.style.pat = x; })), fld('لون النص', colorCtl(s.color, x => applySel(e => { e.style.color = x; }), false)),
      el('h4', { textContent: 'الخلفية والحدود' }), fld('لون الخلفية', colorCtl(s.bg, x => applySel(e => { e.style.bg = x; }), true)),
      el('div', { className: 'dz-row2' }, fld('سمك الحد (مم)', numBox(s.bw, x => applySel(e => { e.style.bw = Math.max(0, x); }), { step: .1, min: 0 })), fld('لون الحد', colorCtl(s.bc, x => applySel(e => { e.style.bc = x; }), false))),
      el('div', { className: 'dz-row2' }, fld('تدوير الزوايا (مم)', numBox(s.br, x => applySel(e => { e.style.br = Math.max(0, x); }), { step: .5, min: 0 })), fld('مسافة داخلية (مم)', numBox(s.pad, x => applySel(e => { e.style.pad = Math.max(0, x); }), { step: .5, min: 0 }))),
      fld('الشفافية (0–1)', numBox(s.opacity, x => applySel(e => { e.style.opacity = clamp(x, 0, 1); }), { step: .05, min: 0, max: 1 })));
    if (!multi) { const tp = typeProps(first); if (tp.length) props.append(el('h4', { textContent: 'خصائص ' + TYPE_NAMES[first.type] }), ...tp); }
    props.append(el('div', { className: 'actions', style: 'margin-top:10px' }, el('button', { className: 'btn light', type: 'button', textContent: 'نسخ العنصر', onclick: dup }), el('button', { className: 'btn danger', type: 'button', textContent: 'حذف', onclick: del })));
  }
  function templatePanel() {
    const t = tpl; props.append(el('h4', { textContent: 'إعدادات القالب' }), fld('اسم القالب', txtBox(t.name, x => { t.name = x; setDirty(true); })), fld('نوع المستند', selBox(DOC_TYPES, t.docType, x => { t.docType = x; mkCtx(); drawEls(); })));
    const pSel = el('select', {}, ...papers.map(p => opt(p.id, `${p.name}${p.roll ? '' : ` (${p.w}×${p.h})`}`, p.id === t.paper.id)), opt('custom', 'مقاس مخصص', !papers.some(p => p.id === t.paper.id)));
    const apply = (p, orient) => { const old = { w: t.paper.w, h: t.paper.h }, sz = paperSize(p, orient); t.paper = { id: p.id, w: sz.w, h: sz.roll ? 0 : sz.h, orientation: orient, roll: sz.roll, ch: t.paper.ch || 200 }; if (Math.abs(t.bg.w - old.w) < .01) { t.bg.w = sz.w; t.bg.h = sz.h || 297; } commit(); layout(); drawEls(); renderProps(); };
    pSel.onchange = () => { const p = papers.find(x => x.id === pSel.value); if (p) apply(p, t.paper.orientation); else { t.paper.id = 'custom'; commit(); renderProps(); } };
    props.append(fld('مقاس الورق', pSel), fld('الاتجاه', selBox([['portrait', 'عمودي'], ['landscape', 'أفقي']], t.paper.orientation, x => { const p = papers.find(q => q.id === t.paper.id) || { id: 'custom', w: Math.min(t.paper.w, t.paper.h), h: Math.max(t.paper.w, t.paper.h) }; apply(p, x); })));
    props.append(el('div', { className: 'dz-row2' }, fld('عرض الورق (مم)', numBox(t.paper.w, x => { t.paper.w = clamp(x, 20, 2000); t.paper.id = 'custom'; layout(); drawEls(); setDirty(true); }, { step: 1 })), t.paper.roll ? fld('ارتفاع لوحة التصميم', numBox(t.paper.ch, x => { t.paper.ch = clamp(x, 50, 2000); layout(); drawEls(); setDirty(true); }, { step: 5 })) : fld('ارتفاع الورق (مم)', numBox(t.paper.h, x => { t.paper.h = clamp(x, 20, 5000); t.paper.id = 'custom'; layout(); drawEls(); setDirty(true); }, { step: 1 }))));
    props.append(el('h4', { textContent: 'ألوان القالب' }), ...Object.entries(THEME_LABELS).map(([k, l]) => fld(l, el('input', { type: 'color', value: t.theme[k], oninput: ev => { t.theme[k] = ev.target.value; drawEls(); setDirty(true); }, onchange: commit }))));
    props.append(el('h4', { textContent: 'خيارات' }), fld('وحدة المقاسات في الجدول', selBox([['cm', 'سنتيمتر'], ['m', 'متر']], t.opts.sizeUnit, x => { t.opts.sizeUnit = x; drawEls(); })), checkBox('إظهار الحقول الفارغة', t.opts.showEmpty, x => { t.opts.showEmpty = x; }));
    props.append(el('h4', { textContent: 'ورقة مطبوعة مسبقاً (خلفية إرشادية)' }),
      fld('صورة الورقة', el('input', { type: 'file', accept: 'image/*', onchange: async ev => { const f = ev.target.files[0]; if (!f) return; try { bgData = await fileToDataUrl(f, 2200); await setBg(id, bgData); tpl.bg.has = true; tpl.bg.x = 0; tpl.bg.y = 0; tpl.bg.w = tpl.paper.w; tpl.bg.h = pageH(); showBg = true; commit(); drawEls(); renderProps(); toast('تم رفع الخلفية'); } catch (er) { toast(er.message); } } })),
      el('div', { className: 'dz-row2' }, fld('الشفافية', numBox(t.bg.opacity, x => { t.bg.opacity = clamp(x, 0, 1); drawEls(); setDirty(true); }, { step: .05, min: 0, max: 1 })), el('button', { className: 'btn light', type: 'button', textContent: 'إزالة الخلفية', onclick: async () => { await setBg(id, null); bgData = null; tpl.bg.has = false; commit(); drawEls(); renderProps(); } })),
      el('div', { className: 'dz-row4' }, fld('X', numBox(t.bg.x, x => { t.bg.x = x; drawEls(); setDirty(true); })), fld('Y', numBox(t.bg.y, x => { t.bg.y = x; drawEls(); setDirty(true); })), fld('عرض', numBox(t.bg.w, x => { t.bg.w = Math.max(1, x); drawEls(); setDirty(true); })), fld('ارتفاع', numBox(t.bg.h, x => { t.bg.h = Math.max(1, x); drawEls(); setDirty(true); }))),
      checkBox('⚠ طباعة الخلفية مع المستند (لا تفعّله على الورق المطبوع مسبقاً)', t.bg.printIt, x => { t.bg.printIt = x; }));
    props.append(el('h4', { textContent: 'إزاحة القالب (معايرة)' }), el('div', { className: 'dz-row2' }, fld('إزاحة X (مم)', numBox(t.calib.dx, x => { t.calib.dx = clamp(x, -50, 50); setDirty(true); }, { step: .1 })), fld('إزاحة Y (مم)', numBox(t.calib.dy, x => { t.calib.dy = clamp(x, -50, 50); setDirty(true); }, { step: .1 }))));
  }
  function renderLayers() {
    layers.replaceChildren(...[...tpl.elements].sort((a, b) => b.z - a.z).map(e => { const li = el('li', { className: (sel.has(e.id) ? 'on ' : '') + (e.visible ? '' : 'off') }, el('span', { textContent: e.visible ? '👁' : '—', onclick: ev => { ev.stopPropagation(); e.visible = !e.visible; commit(); refreshEl(e); renderLayers(); }, title: 'إظهار/إخفاء' }), el('span', { textContent: e.name, style: 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' })); li.onclick = ev => { if (ev.shiftKey) sel.has(e.id) ? sel.delete(e.id) : sel.add(e.id); else { sel.clear(); sel.add(e.id); } drawSel(); renderProps(); renderLayers(); }; return li; }));
  }

  /* ---------- الشريط العلوي والمعاينة ---------- */
  const profSel = el('select', {}, ...profiles.map(p => opt(p.id, p.name, p.id === profileId))); profSel.onchange = () => { profileId = profSel.value; if (mode === 'preview') drawPreview(); };
  const dataSel = el('select', {}, opt('sample', 'بيانات تجريبية'), ...[...invList].filter(i => i.status === 'active').sort((a, b) => (b.invoiceDate || '').localeCompare(a.invoiceDate || '')).slice(0, 40).map(i => opt(i.id, `${custName[i.customerId] || '—'} — ${formatDate(i.invoiceDate)}`)));
  dataSel.onchange = async () => { try { if (dataSel.value === 'sample') data = sampleDoc(); else { const inv = await get('invoices', dataSel.value), [c, items, payments] = await Promise.all([get('customers', inv.customerId), getByIndex('invoiceItems', 'invoiceId', inv.id), getByIndex('payments', 'invoiceId', inv.id)]); items.sort((a, b) => a.lineNo - b.lineNo); data = { customer: c, invoice: inv, items, payments }; } mkCtx(); fullRedraw(); } catch (e) { toast(e.message); } };
  const profile = () => profiles.find(p => p.id === profileId), calibNow = () => { const pr = profile(); return { cal: getCalib(pr, tpl.paper.id), fs: pr?.fontScale || 100 }; };
  const buildDoc = () => { const { cal, fs } = calibNow(); return renderDocument(tpl, ctx, { calib: cal, fontScale: fs, bgData, showBg }); };
  const pvStage = el('div', { className: 'pv-stage', style: 'display:none' });
  function drawPreview() { try { const d = buildDoc(); pvStage.replaceChildren(el('div', { className: 'dz-status', textContent: `${d.count} صفحة — مقاس الورق ${d.paper.w} × ${round(d.paper.h, 1)} مم` , style: 'margin-bottom:8px;direction:rtl'}), ...d.pages.map(p => scaledSheet(p, zoom, d.paper))); } catch (e) { pvStage.textContent = e.message; } }
  function fullRedraw() { layout(); drawEls(); renderLayers(); renderProps(); if (mode === 'preview') drawPreview(); }
  const setMode = m => { mode = m; stage.style.display = m === 'edit' ? '' : 'none'; pvStage.style.display = m === 'edit' ? 'none' : ''; modeBtn.textContent = m === 'edit' ? '👁 معاينة الصفحات' : '✎ العودة للتحرير'; if (m === 'preview') drawPreview(); };
  const setZoom = z => { zoom = clamp(round(z, 2), 0.3, 4); zoomLbl.textContent = Math.round(zoom * 100) + '%'; layout(); if (mode === 'preview') drawPreview(); };
  const zoomLbl = el('span', { textContent: '100%', style: 'min-width:44px;text-align:center;font-weight:700' }), modeBtn = el('button', { className: 'btn light', type: 'button', textContent: '👁 معاينة الصفحات', onclick: () => setMode(mode === 'edit' ? 'preview' : 'edit') });
  const save = async () => { try { tpl.bg.has = !!bgData; const s = await saveTemplate(tpl); tpl = structuredClone(s); hist.length = 0; hist.push(snapshot()); setDirty(false); toast('تم حفظ القالب'); } catch (e) { toast(e.message); } };
  const doPrint = () => { try { const d = buildDoc(); printPages(d.pages, d.paper, { copies: profile()?.copies || 1, title: tpl.name }); } catch (e) { toast(e.message); } };
  const top = el('div', { className: 'dz-top' },
    el('button', { className: 'btn', type: 'button', textContent: '💾 حفظ', onclick: save }), status, el('span', { style: 'flex:1' }),
    el('button', { className: 'btn light', type: 'button', textContent: '↶', title: 'تراجع', onclick: undo }), el('button', { className: 'btn light', type: 'button', textContent: '↷', title: 'إعادة', onclick: redoFn }),
    el('button', { className: 'btn light', type: 'button', textContent: '−', onclick: () => setZoom(zoom - .1) }), zoomLbl, el('button', { className: 'btn light', type: 'button', textContent: '+', onclick: () => setZoom(zoom + .1) }), el('button', { className: 'btn light', type: 'button', textContent: 'ملاءمة', onclick: () => setZoom(clamp((stage.clientWidth - 60) / (tpl.paper.w * PX_PER_MM), .3, 3)) }),
    fld('الشبكة', selBox([['1', '1 مم'], ['0.5', '0.5 مم'], ['5', '5 مم'], ['0', 'بلا التقاط']], String(snapStep), x => { snapStep = Number(x); })), el('label', { className: 'dz-cols' }, el('label', {}, el('input', { type: 'checkbox', checked: true, onchange: ev => { showGrid = ev.target.checked; layout(); } }), ' شبكة')), el('label', { className: 'dz-cols' }, el('label', {}, el('input', { type: 'checkbox', checked: true, onchange: ev => { showBg = ev.target.checked; drawEls(); if (mode === 'preview') drawPreview(); } }), ' الخلفية')),
    fld('بيانات المعاينة', dataSel), fld('الطابعة (للمعايرة)', profSel), modeBtn, el('button', { className: 'btn light', type: 'button', textContent: '🖨 طباعة تجريبية', onclick: doPrint }),
    el('button', { className: 'btn light', type: 'button', textContent: 'طباعة صفحة معايرة', onclick: () => { try { const pg = calibrationPage({ w: tpl.paper.w, h: pageH() }); printPages([pg], { w: tpl.paper.w, h: pageH() }, { title: 'صفحة معايرة' }); } catch (e) { toast(e.message); } } }),
    el('button', { className: 'btn light', type: 'button', textContent: 'تصدير القالب', onclick: async () => { download(`${tpl.name}.template.json`, await exportTemplateJSON(id)); } }),
    found.builtin ? el('button', { className: 'btn light', type: 'button', textContent: 'استعادة التصميم الأصلي', onclick: async () => { if (!(await confirmDialog({ title: 'استعادة التصميم الأصلي', message: 'سيُستبدل تصميم هذا القالب بالتصميم الأصلي (تُفقد تعديلاتك عليه).', confirmText: 'استعادة', danger: true }))) return; await restoreBuiltin(id); tpl = structuredClone(await getTemplate(id)); bgData = null; sel.clear(); hist.length = 0; hist.push(snapshot()); setDirty(false); fullRedraw(); toast('تمت استعادة القالب الأصلي'); } }) : '');
  const pal = [['text', 'نص ثابت'], ['logo', 'الشعار'], ['image', 'صورة'], ['items', 'جدول الأصناف'], ['payments', 'سجل الدفعات'], ['totals', 'الإجماليات'], ['terms', 'الشروط'], ['line', 'خط فاصل'], ['rect', 'مستطيل / خلفية'], ['qr', 'QR Code'], ['signature', 'توقيع / ختم'], ['pagenum', 'ترقيم الصفحات']];
  const fieldAdd = el('select', {}, opt('', 'إضافة حقل بيانات…'), ...FIELDS.map(([k, l]) => opt(k, l))); fieldAdd.onchange = () => { if (!fieldAdd.value) return; addEl('field', { name: fieldLabel(fieldAdd.value), props: { field: fieldAdd.value, label: fieldLabel(fieldAdd.value) + ': ' } }); fieldAdd.value = ''; };
  side.append(el('h4', { textContent: 'إضافة عنصر' }), el('div', { className: 'dz-pal' }, ...pal.map(([t, l]) => el('button', { type: 'button', textContent: l, onclick: () => { if (t === 'items' && tpl.elements.some(e => e.type === 'items')) return toast('القالب يحتوي جدول أصناف بالفعل'); addEl(t); } }))), fld('', fieldAdd),
    el('div', { className: 'dz-pal', style: 'margin-top:6px' }, el('button', { type: 'button', textContent: 'تاريخ', onclick: () => addEl('field', { name: 'التاريخ', props: { field: 'invoice.date', label: 'التاريخ: ' } }) }), el('button', { type: 'button', textContent: 'رقم المستند', onclick: () => addEl('field', { name: 'رقم المستند', props: { field: 'doc.no', label: 'رقم المستند: ' } }) })),
    el('h4', { textContent: 'الطبقات' }), layers);
  v.replaceChildren(top, el('div', { className: 'dz' }, props, el('div', {}, stage, pvStage), side));
  setDirty(false); layout(); drawEls(); renderLayers(); renderProps();
  setTimeout(() => setZoom(clamp((stage.clientWidth - 60) / (tpl.paper.w * PX_PER_MM), .3, 3)), 30);
  addEventListener('hashchange', () => { v.classList.remove('dz-view'); removeEventListener('keydown', kd); onbeforeunload = null; }, { once: true });
}

return {renderDesigner};
})();
__m["features/printing/feature"] = (() => {
const {renderPrint} = __m["features/printing/printView"];
const {renderTemplates} = __m["features/printing/templateAdmin"];
const {renderPrinters} = __m["features/printing/printerAdmin"];
const {renderDesigner} = __m["features/printing/designer"];

const printingFeature = {
  id: 'printing',
  routes: [
    { path: '/print', title: 'الطباعة بالقوالب', render: renderPrint, navPath: '/print/templates' },
    { path: '/print/templates', title: 'قوالب الطباعة', render: renderTemplates },
    { path: '/print/designer', title: 'مصمم قوالب الطباعة', render: renderDesigner, navPath: '/print/templates' },
    { path: '/print/printers', title: 'الطابعات ومقاسات الورق', render: renderPrinters },
  ],
  navSub: [
    { parent: 'settings', label: 'قوالب الطباعة', path: '/print/templates', order: 30 },
    { parent: 'settings', label: 'الطابعات ومقاسات الورق', path: '/print/printers', order: 40 },
  ],
};

return {printingFeature};
})();
__m["features/settings/backupSession"] = (() => {
/**
 * حالة جلسة النسخ الاحتياطي المشتركة بين أقسام الشاشة: لا تُفعَّل الاستعادة قبل أن يُنشأ المستخدم نسخة
 * حالية في هذه الجلسة، وكل قسم نسخ يُعلن إنجازه فتتحدّث بقية الأقسام (آخر نسخة، زر الاستعادة).
 */
function createBackupSession() {
  const listeners = [];
  let done = false;
  return {
    get done() { return done; },
    onChange(listener) { listeners.push(listener); },
    async markDone() {
      done = true;
      for (const listener of listeners) await listener();
    },
  };
}

/** منطقة الرسائل المشتركة: خطأ (أحمر) ونجاح. تُنشأ مرة واحدة وتُمرَّر لكل الأقسام. */
function createNotice(el) {
  const error = el('div', { className: 'err' });
  const success = el('div', {});
  return {
    error, success,
    fail(text) { error.textContent = text; },
    clearError() { error.textContent = ''; },
    done(text) { success.textContent = text; },
  };
}

return {createBackupSession, createNotice};
})();
__m["features/settings/sections/card"] = (() => {
const {el} = __m["core/dom"];

/** بطاقة إعدادات بعنوان: الشكل الموحد لكل قسم في الشاشة. */
const settingsCard = (title, ...children) => el('div', { className: 'card' }, el('h3', { textContent: title }), ...children);

/** زر حفظ/تنفيذ عادي بنفس الشكل في كل الأقسام. */
const actionButton = (text, onclick, { light = false, disabled = false } = {}) =>
  el('button', { className: light ? 'btn light' : 'btn', type: 'button', textContent: text, onclick, disabled });

return {settingsCard, actionButton};
})();
__m["features/settings/sections/printLinksSection"] = (() => {
const {el} = __m["core/dom"];
const {settingsCard} = __m["features/settings/sections/card"];

/** روابط سريعة لشاشتي الطباعة (القوالب، والطابعات ومقاسات الورق) من داخل الإعدادات. */
function printLinksSection() {
  return settingsCard('الطباعة: القوالب والطابعات', el('div', { className: 'actions' },
    el('a', { className: 'btn', href: '#/print/templates', textContent: 'قوالب الطباعة' }),
    el('a', { className: 'btn', href: '#/print/printers', textContent: 'الطابعات ومقاسات الورق' })));
}

return {printLinksSection};
})();
__m["features/settings/sections/backupSection"] = (() => {
const {alertDialog} = __m["ui/dialog"];
const {el} = __m["core/dom"];
const {getKV} = __m["infrastructure/db/store"];
const {downloadBackup, validateBackup, restoreBackup} = __m["infrastructure/backup"];
const {settingsCard, actionButton} = __m["features/settings/sections/card"];

const formatStamp = (iso) => new Date(iso).toLocaleString('en-GB');

function lastBackupLine() {
  const line = el('p');
  const refresh = async () => {
    const at = await getKV('metadata', 'lastExportAt', null);
    line.textContent = at ? `آخر نسخة احتياطية: ${formatStamp(at)}` : 'لم تُنشأ نسخة احتياطية بعد.';
  };
  return { line, refresh };
}

function previewOf(backup) {
  const rows = [
    ['تاريخ النسخة', formatStamp(backup.exportedAt)], ['العملاء', backup.counts.customers], ['الفواتير', backup.counts.invoices],
    ['الدفعات', backup.counts.payments], ['المصروفات', backup.counts.expenses], ['سجل التدقيق', backup.counts.auditLogs]];
  return [el('ul', {}, ...rows.map(([label, n]) => el('li', { textContent: `${label}: ${n}` }))),
    el('p', { className: 'err', textContent: 'تحذير: ستُستبدل كل البيانات الحالية بمحتوى هذه النسخة.' })];
}

/** الاستعادة: ملف ← معاينة ← تأكيد صريح ← استبدال كامل، ولا تُفعَّل قبل نسخة حالية. */
function restoreControls({ notice, session }) {
  const file = el('input', { type: 'file', accept: '.json,application/json' });
  const preview = el('div');
  const confirmBox = el('input', { type: 'checkbox' });
  const go = actionButton('استعادة (استبدال كامل)', null, { disabled: true });
  const gate = el('div', { className: 'hint' });
  let backup = null;

  const refreshGate = () => {
    go.disabled = !(backup && confirmBox.checked && session.done);
    gate.textContent = backup && !session.done ? 'أنشئ نسخة احتياطية حالية أولاً لتفعيل الاستعادة' : '';
  };
  file.onchange = async () => {
    backup = null;
    preview.replaceChildren();
    notice.clearError();
    refreshGate();
    try {
      backup = validateBackup(JSON.parse(await file.files[0].text()));
      refreshGate();
      preview.append(...previewOf(backup));
    } catch (error) { notice.fail('ملف مرفوض (لم تتغير البيانات): ' + error.message); }
  };
  confirmBox.onchange = refreshGate;
  go.onclick = async () => {
    go.disabled = true;
    try {
      await restoreBackup(backup);
      await alertDialog({ title: 'استعادة النسخة', message: 'تمت الاستعادة بنجاح.' });
      location.reload();
    } catch (error) {
      notice.fail('فشلت الاستعادة وبقيت البيانات القديمة: ' + error.message);
      refreshGate();
    }
  };
  session.onChange(refreshGate);
  const confirmLabel = el('label', {}, confirmBox, ' أفهم أن البيانات الحالية ستُستبدل');
  return [el('h4', { textContent: 'استعادة نسخة' }), file, preview, confirmLabel, el('div', {}, go), gate];
}

async function backupSection(ctx) {
  const { notice, session } = ctx;
  const { line, refresh } = lastBackupLine();
  await refresh();
  session.onChange(refresh);
  const create = actionButton('إنشاء نسخة احتياطية الآن', async () => {
    try {
      const result = await downloadBackup();
      notice.done(`تم إنشاء النسخة: ${result.name}`);
      await session.markDone();
    } catch (error) { notice.fail(error.message); }
  });
  return settingsCard('النسخ الاحتياطي والاستعادة', create, line, ...restoreControls(ctx), notice.error, notice.success);
}

return {backupSection};
})();
__m["features/settings/sections/folderBackupSection"] = (() => {
const {el} = __m["core/dom"];
const {backupToFolder, downloadCustomerZip, saveHandle, loadHandle} = __m["infrastructure/backup"];
const {settingsCard, actionButton} = __m["features/settings/sections/card"];

const canPickFolder = () => typeof window.showDirectoryPicker === 'function';

async function ensureWritePermission(handle) {
  const options = { mode: 'readwrite' };
  const granted = (await handle.queryPermission(options)) === 'granted' || (await handle.requestPermission(options)) === 'granted';
  if (!granted) throw new Error('لم يُمنح إذن الكتابة في المجلد');
}

/** نسخة مفصلة: مجلد لكل عميل وملف مستقل لكل شهر مصروفات، إما داخل مجلد يختاره المستخدم أو كملف ZIP. */
async function folderBackupSection({ notice, session }) {
  const supported = canPickFolder();
  const folderLabel = el('p', { textContent: 'لم يُحدَّد مجلد بعد.' });
  let folder = null;
  loadHandle().then((handle) => {
    folder = handle;
    if (handle) folderLabel.textContent = `المجلد المحدد: ${handle.name}`;
  }).catch(() => {});

  const pick = actionButton('اختيار / تغيير مجلد النسخ', async () => {
    notice.clearError();
    try {
      const handle = await window.showDirectoryPicker({ mode: 'readwrite', id: 'workshop-backup' });
      await saveHandle(handle);
      folder = handle;
      folderLabel.textContent = `المجلد المحدد: ${handle.name}`;
    } catch (error) { if (error.name !== 'AbortError') notice.fail('تعذّر اختيار المجلد: ' + error.message); }
  }, { disabled: !supported });

  const run = actionButton('نسخ احتياطي إلى المجلد (لكل عميل + لكل شهر)', async () => {
    notice.clearError();
    notice.done('');
    if (!folder) return notice.fail('اختر مجلد النسخ أولاً.');
    try {
      await ensureWritePermission(folder);
      run.disabled = true;
      const result = await backupToFolder(folder);
      notice.done(`تم الحفظ في «${folder.name}»: ${result.customers} عميل، ${result.files} ملفاً.`);
      await session.markDone();
    } catch (error) { notice.fail('فشل النسخ إلى المجلد: ' + error.message); } finally { run.disabled = !supported; }
  }, { disabled: !supported });

  const zip = actionButton('تنزيل نسخة مفصلة ZIP (لكل عميل + لكل شهر)', async () => {
    notice.clearError();
    try {
      const result = await downloadCustomerZip();
      notice.done(`بدأ تنزيل ${result.name} (${result.customers} عميل، ${result.files} ملفاً).`);
      await session.markDone();
    } catch (error) { notice.fail(error.message); }
  });
  const actions = el('div', { className: 'actions' }, ...(supported ? [pick, run] : []), zip);
  return settingsCard('نسخة مفصلة: مجلد لكل عميل وملف لكل شهر مصروفات', supported ? folderLabel : '', actions);
}

return {folderBackupSection};
})();
__m["features/settings/cropEditor"] = (() => {
const {el} = __m["core/dom"];
const PAGE_W = 210, PAGE_H = 297, MIN = 40;
/** الحفظ الداخلي بالمليمتر (أعداد صحيحة) والعرض بالسنتيمتر: 21 × 29.7 سم */
const cm = mm => Number((mm / 10).toFixed(1));
const toMm = v => Math.round(Number(v) * 10);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const boxFromMargins = m => ({ x: m.left, y: m.top, w: PAGE_W - m.left - m.right, h: PAGE_H - m.top - m.bottom });
const marginsOf = b => ({ top: b.y, bottom: PAGE_H - b.y - b.h, left: b.x, right: PAGE_W - b.x - b.w });
function fitBox(b) { const w = clamp(b.w, MIN, PAGE_W), h = clamp(b.h, MIN, PAGE_H); return { x: clamp(b.x, 0, PAGE_W - w), y: clamp(b.y, 0, PAGE_H - h), w, h }; }
/** نقية: تحريك أو تغيير حجم مربع القص بالمليمتر مع بقائه داخل الورقة وبحد أدنى للحجم. mode: move | n s e w ne nw se sw */
function resizeBox(s, mode, dx, dy) {
  if (mode === 'move') return { x: clamp(s.x + dx, 0, PAGE_W - s.w), y: clamp(s.y + dy, 0, PAGE_H - s.h), w: s.w, h: s.h };
  let x1 = s.x, y1 = s.y, x2 = s.x + s.w, y2 = s.y + s.h;
  if (mode.includes('w')) x1 = clamp(s.x + dx, 0, x2 - MIN);
  if (mode.includes('e')) x2 = clamp(s.x + s.w + dx, x1 + MIN, PAGE_W);
  if (mode.includes('n')) y1 = clamp(s.y + dy, 0, y2 - MIN);
  if (mode.includes('s')) y2 = clamp(s.y + s.h + dy, y1 + MIN, PAGE_H);
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** محرر قص: ورقة A4 مصغّرة (1.5 بكسل لكل مم) وفيها مستطيل منطقة الطباعة يُسحب ويُحجَّم. يعيد الهوامش بالمليمتر. */
function cropEditor(init, onChange) {
  const PX = 1.5; let b = fitBox(boxFromMargins(init));
  const dim = el('span', { className: 'crop-dim' }), handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(m => el('span', { className: 'crop-h h-' + m }));
  const box = el('div', { className: 'crop-box' }, dim, ...handles);
  const page = el('div', { className: 'crop-page', style: `width:${PAGE_W * PX}px;height:${PAGE_H * PX}px` }, box);
  const draw = () => { box.style.left = b.x * PX + 'px'; box.style.top = b.y * PX + 'px'; box.style.width = b.w * PX + 'px'; box.style.height = b.h * PX + 'px'; dim.textContent = `${cm(b.w)} × ${cm(b.h)} سم`; };
  const bind = (node, mode) => {
    node.onpointerdown = e => {
      e.preventDefault(); e.stopPropagation(); node.setPointerCapture(e.pointerId);
      const sx = e.clientX, sy = e.clientY, start = { ...b };
      node.onpointermove = ev => { b = resizeBox(start, mode, Math.round((ev.clientX - sx) / PX), Math.round((ev.clientY - sy) / PX)); draw(); onChange(marginsOf(b)); };
      node.onpointerup = node.onpointercancel = () => { node.onpointermove = node.onpointerup = node.onpointercancel = null; };
    };
  };
  bind(box, 'move'); handles.forEach((h, i) => bind(h, ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'][i]));
  draw();
  const cap = el('div', { className: 'crop-cap', textContent: `A4 — ${cm(PAGE_W)} × ${cm(PAGE_H)} سم` });
  return { root: el('div', { className: 'crop-col' }, page, cap), set: m => { b = fitBox(boxFromMargins(m)); draw(); } };
}

return {cm, toMm, cropEditor};
})();
__m["features/settings/samplePrintData"] = (() => {
// بيانات فاتورة تجريبية لطباعة «صفحة اختبار» تُظهر أثر الهوامش دون أي بيانات حقيقية.
function sampleInvoiceData() {
  const today = new Date().toISOString().slice(0, 10);
  return {
    customer: { name: 'عميل تجريبي', phone: '01000000000' },
    invoice: { invoiceDate: today, netContractPiastres: 500000 },
    items: [
      { category: 'نوم', description: '', sizeText: '', qty: 1, unitPricePiastres: 500000, notes: '',
        lines: [
          { text: 'الاستايل: كلاسيك', size: '' },
          { text: 'دولاب (ضلفة)', size: '200 × 120 سم' },
          { text: 'سرير (ميكانيزم)', size: '160 × 200 سم' },
        ] },
      { category: 'مطبخ', description: '12 ضلفة', sizeText: '', qty: 1, unitPricePiastres: 0, notes: '' },
    ],
    payments: [{ status: 'active', amountPiastres: 100000, paidAt: today, method: 'نقدي' }],
  };
}

return {sampleInvoiceData};
})();
__m["features/settings/sections/printLayoutSection"] = (() => {
const {el} = __m["core/dom"];
const {setKV} = __m["infrastructure/db/store"];
const {lab} = __m["ui/controls"];
const {DEFAULT_CLAUSE, getLayout, sheet, templateArea} = __m["features/invoices/sheet"];
const {cropEditor, cm, toMm} = __m["features/settings/cropEditor"];
const {sampleInvoiceData} = __m["features/settings/samplePrintData"];
const {settingsCard, actionButton} = __m["features/settings/sections/card"];

const MARGIN_KEYS = ['top', 'bottom', 'left', 'right', 'ft', 'fb', 'fl', 'fr'];
const MAX_MARGIN_MM = 200;

const numberField = (mm) => el('input', { type: 'number', min: 0, max: 20, step: 0.1, value: cm(mm) });

/** يقرأ النموذج ويتحقق: الهوامش بالمليمتر الصحيح بين 0 و200، ومنطقة الطباعة لا تقل عن 4 سم. */
function readLayout(form) {
  const layout = { mode: form.mode.value, totals: form.totals.checked, payments: form.payments.checked };
  for (const key of MARGIN_KEYS) layout[key] = toMm(form[key].value);
  for (const key of MARGIN_KEYS) {
    const valid = Number.isInteger(layout[key]) && layout[key] >= 0 && layout[key] <= MAX_MARGIN_MM;
    if (!valid) throw new Error('الهوامش بالسنتيمتر: من 0 إلى 20 (بدقة 0.1 سم)');
  }
  if (layout.left + layout.right > 170 || layout.top + layout.bottom > 257) {
    throw new Error('منطقة الطباعة صغيرة جداً (الحد الأدنى 4 سم عرضاً وارتفاعاً)');
  }
  return layout;
}

function buildForm(layout) {
  const mode = el('select', {},
    el('option', { value: 'letterhead', textContent: 'ورق مطبوع مسبقاً (الجدول فقط)' }),
    el('option', { value: 'full', textContent: 'فاتورة كاملة' }));
  mode.value = layout.mode;
  const checkbox = (on) => el('input', { type: 'checkbox', checked: !!on });
  const form = { mode, totals: checkbox(layout.totals), payments: checkbox(layout.payments) };
  for (const key of MARGIN_KEYS) form[key] = numberField(layout[key]);
  return form;
}

/** طباعة ورقة تجريبية بالهوامش الحالية عبر حاوية مؤقتة تُفرَّغ بعد الطباعة. */
function printTestPage(layout, holder) {
  holder.replaceChildren(sheet(sampleInvoiceData(), DEFAULT_CLAUSE, { ...layout, mode: 'letterhead' }));
  document.body.classList.add('pt');
  addEventListener('afterprint', () => { document.body.classList.remove('pt'); holder.replaceChildren(); }, { once: true });
  setTimeout(() => print(), 50);
}

async function printLayoutSection({ notice }) {
  const layout = await getLayout();
  const form = buildForm(layout);
  const holder = el('div', { className: 'pt-holder' });
  const crop = cropEditor({ top: layout.top, bottom: layout.bottom, left: layout.left, right: layout.right }, (m) => {
    for (const side of ['top', 'bottom', 'left', 'right']) form[side].value = cm(m[side]);
  });
  for (const side of ['top', 'bottom', 'left', 'right']) {
    form[side].oninput = () => crop.set(Object.fromEntries(['top', 'bottom', 'left', 'right'].map((k) => [k, toMm(form[k].value) || 0])));
  }
  const attempt = (action) => () => { notice.clearError(); try { action(); } catch (error) { notice.fail(error.message); } };
  const save = actionButton('حفظ', async () => {
    notice.clearError();
    try {
      await setKV('settings', 'printLayout', readLayout(form));
      notice.done('تم حفظ إعدادات الطباعة');
    } catch (error) { notice.fail(error.message); }
  });
  const fit = actionButton('ضبط حسب القالب', attempt(() => {
    const area = templateArea();
    for (const side of Object.keys(area)) form[side].value = cm(area[side]);
    crop.set(area);
    notice.done('ضُبطت منطقة الطباعة على المساحة البيضاء بين الترويسة والتذييل، اضغط «حفظ» لتثبيتها');
  }), { light: true });
  const test = actionButton('طباعة صفحة اختبار', attempt(() => printTestPage(readLayout(form), holder)), { light: true });

  const card = settingsCard('ورق الفواتير والطباعة',
    el('div', { className: 'crop-wrap' }, crop.root, el('div', { className: 'crop-fields' },
      lab('الهامش العلوي (سم)', form.top), lab('الهامش السفلي (سم)', form.bottom), lab('الهامش الأيسر (سم)', form.left),
      lab('الهامش الأيمن (سم)', form.right), lab('وضع الطباعة الافتراضي', form.mode))),
    el('h4', { textContent: 'هوامش «فاتورة كاملة» (الهامش الأبيض حول الصفحة)' }),
    el('div', { className: 'row' },
      lab('أعلى (سم)', form.ft), lab('أسفل (سم)', form.fb), lab('يسار (سم)', form.fl), lab('يمين (سم)', form.fr)),
    el('label', {}, form.totals, ' طباعة الإجمالي والمدفوعات والمتبقي'), el('label', {}, form.payments, ' طباعة سجل الدفعات'),
    el('div', { className: 'actions' }, save, fit, test));
  return [card, holder];
}

return {printLayoutSection};
})();
__m["features/settings/sections/printOptionsSection"] = (() => {
const {el} = __m["core/dom"];
const {getKV, setKV} = __m["infrastructure/db/store"];
const {applyPageNumbers} = __m["features/invoices/sheet"];
const {settingsCard} = __m["features/settings/sections/card"];

/** خانة اختيار تحفظ قيمتها فور تغييرها. */
async function savedCheckbox(key, fallback, notice, afterSave) {
  const box = el('input', { type: 'checkbox', checked: !!(await getKV('settings', key, fallback)) });
  box.onchange = async () => {
    await setKV('settings', key, box.checked);
    afterSave?.(box.checked);
    notice.done('تم حفظ إعداد الطباعة');
  };
  return box;
}

async function printOptionsSection({ notice }) {
  const pageNumbers = await savedCheckbox('pageNumbers', false, notice, applyPageNumbers);
  const autoPdf = await savedCheckbox('autoPdf', true, notice);
  return settingsCard('الطباعة',
    el('label', {}, autoPdf, ' حفظ نسخة PDF من الفاتورة باسم العميل عند الطباعة'),
    el('label', {}, pageNumbers, ' ترقيم الصفحات «صفحة 1 من N» أسفل الفاتورة (تجريبي)'));
}

return {printOptionsSection};
})();
__m["features/settings/sections/sheetDesignSection"] = (() => {
const {el} = __m["core/dom"];
const {setKV} = __m["infrastructure/db/store"];
const {lab} = __m["ui/controls"];
const {getLayout, sheet} = __m["features/invoices/sheet"];
const {clause} = __m["features/invoices/invoiceDefaults"];
const {DEFAULT_DESIGN, ICON_LABELS, getDesign, isHex} = __m["features/invoices/sheetDesign"];
const {settingsCard, actionButton} = __m["features/settings/sections/card"];

const TEXT_FIELDS = [
  ['name', 'اسم المعرض (الترويسة)'], ['sub', 'السطر الفرعي'], ['tag', 'الشعار النصي'],
  ['signLabel', 'عنوان خانة العميل'], ['admin', 'اسم الإدارة'], ['phone', 'رقم التواصل أسفل الورقة'],
];
const LOGO_MAX_PX = 512;

/** يصغّر الشعار المرفوع إلى حد أقصى 512 بكسل ويحفظه كبيانات مضمّنة. */
const readLogo = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => {
    const k = Math.min(1, LOGO_MAX_PX / Math.max(img.width, img.height));
    const canvas = el('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url); resolve(canvas.toDataURL('image/png'));
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('تعذّر قراءة صورة الشعار')); };
  img.src = url;
});

const blankData = () => ({ customer: {}, invoice: {}, items: [], payments: [] });

async function sheetDesignSection({ notice }) {
  const [layout, clauseText, saved] = await Promise.all([getLayout(), clause(), getDesign()]);
  const design = { ...saved, icons: { ...saved.icons }, wm: { ...saved.wm } };
  const holder = el('div', { className: 'pt-holder' });
  const preview = el('div', { className: 'sd-preview' });
  const build = (previewWm = false) => sheet(blankData(), clauseText, { ...layout, design, blank: true, previewWm });
  const refresh = () => preview.replaceChildren(build(true));

  const fields = TEXT_FIELDS.map(([key, label]) => {
    const input = el('input', { type: 'text', value: design[key] || '', className: 'wide' });
    input.oninput = () => { design[key] = input.value; refresh(); };
    return lab(label, input);
  });
  const color = (key, label) => {
    const input = el('input', { type: 'color', value: design[key] });
    input.oninput = () => { design[key] = input.value; refresh(); };
    return lab(label, input);
  };
  const logoInput = el('input', { type: 'file', accept: 'image/*' });
  logoInput.onchange = async () => {
    notice.clearError();
    try {
      if (logoInput.files[0]) { design.logo = await readLogo(logoInput.files[0]); refresh(); }
    } catch (error) { notice.fail(error.message); }
  };
  const resetLogo = actionButton('الشعار الافتراضي', () => { design.logo = ''; logoInput.value = ''; refresh(); }, { light: true });
  const iconBoxes = ICON_LABELS.map(([key, label]) => {
    const box = el('input', { type: 'checkbox', checked: !!design.icons[key] });
    box.onchange = () => { design.icons[key] = box.checked; refresh(); };
    return el('label', {}, box, ' ' + label);
  });

  const wmOn = el('input', { type: 'checkbox', checked: !!design.wm.on });
  wmOn.onchange = () => { design.wm.on = wmOn.checked; refresh(); };
  const slider = (key, label, min, max) => {
    const out = el('b', { textContent: design.wm[key] + '%' });
    const input = el('input', { type: 'range', min, max, step: 1, value: design.wm[key] });
    input.oninput = () => { design.wm[key] = Number(input.value); out.textContent = input.value + '%'; refresh(); };
    return lab(label, el('span', { className: 'row' }, input, out));
  };
  const wmRow = el('div', { className: 'row' }, el('label', {}, wmOn, ' طباعة العلامة المائية (شعار المعرض) في منتصف الجدول'),
    slider('opacity', 'الشفافية (أقل = أخف)', 2, 40), slider('size', 'الحجم', 30, 100));
  const save = actionButton('حفظ التصميم', async () => {
    notice.clearError();
    if (!isHex(design.navy) || !isHex(design.gold)) return notice.fail('اللون غير صالح');
    await setKV('settings', 'sheetDesign', design);
    notice.done('تم حفظ تصميم الترويسة والتذييل');
  });
  const reset = actionButton('استعادة التصميم الأصلي', () => {
    Object.assign(design, structuredClone(DEFAULT_DESIGN));
    notice.done('تمت الاستعادة، اضغط «حفظ التصميم» لتثبيتها');
    const fresh = buildCard(); section.replaceWith(fresh); section = fresh; refresh();
  }, { light: true });
  const printBlank = actionButton('طباعة قالب فارغ (A4)', () => {
    holder.replaceChildren(build());
    document.body.classList.add('pt');
    addEventListener('afterprint', () => { document.body.classList.remove('pt'); holder.replaceChildren(); }, { once: true });
    setTimeout(() => print(), 50);
  });

  function buildCard() {
    return settingsCard('تصميم الترويسة والتذييل وقالب الورق الفارغ',
      el('div', { className: 'row' }, ...fields),
      el('div', { className: 'row' }, color('navy', 'لون الترويسة والجداول'), color('gold', 'اللون الذهبي'),
        lab('شعار الترويسة', logoInput), resetLogo),
      el('div', { className: 'row' }, ...iconBoxes), wmRow,
      el('div', { className: 'actions' }, save, printBlank, reset),
      el('h4', { textContent: 'معاينة القالب' }), preview);
  }
  let section = buildCard(); refresh();
  return [section, holder];
}

return {sheetDesignSection};
})();
__m["features/settings/sections/priceClauseSection"] = (() => {
const {el} = __m["core/dom"];
const {getKV, setKV} = __m["infrastructure/db/store"];
const {DEFAULT_CLAUSE} = __m["features/invoices/sheet"];
const {settingsCard, actionButton} = __m["features/settings/sections/card"];

async function priceClauseSection({ notice }) {
  const clause = el('textarea', { rows: 4, value: await getKV('settings', 'priceClause', DEFAULT_CLAUSE), className: 'wide' });
  const save = actionButton('حفظ النص', async () => { await setKV('settings', 'priceClause', clause.value); notice.done('تم حفظ النص'); });
  return settingsCard('شرط الأسعار في الفاتورة', clause, save);
}

return {priceClauseSection};
})();
__m["features/settings/sections/storageSection"] = (() => {
const {el} = __m["core/dom"];
const {settingsCard, actionButton} = __m["features/settings/sections/card"];

const MB = 1048576;

function storageEstimate() {
  const line = el('p', { textContent: '…' });
  (async () => {
    const estimate = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
    const used = estimate && (estimate.usage / MB).toFixed(2);
    const quota = estimate && (estimate.quota / MB).toFixed(0);
    line.textContent = estimate ? `المستخدم تقريباً: ${used} م.ب من ${quota} م.ب` : '';
  })();
  return line;
}

async function storageSection({ notice }) {
  const persist = actionButton('طلب تخزين دائم', async () => {
    const granted = navigator.storage?.persist ? await navigator.storage.persist() : false;
    notice.done(granted ? 'منح المتصفح التخزين الدائم' : 'لم يمنح المتصفح التخزين الدائم (القرار للمتصفح)');
  });
  return settingsCard('التخزين', storageEstimate(), persist);
}

return {storageSection};
})();
__m["features/settings/settings"] = (() => {
// شاشة الإعدادات: قائمة أقسام مستقلة. لإضافة قسم جديد اكتب ملفاً في sections/ وأضفه إلى SECTIONS.
const {el} = __m["core/dom"];
const {createBackupSession, createNotice} = __m["features/settings/backupSession"];
const {printLinksSection} = __m["features/settings/sections/printLinksSection"];
const {backupSection} = __m["features/settings/sections/backupSection"];
const {folderBackupSection} = __m["features/settings/sections/folderBackupSection"];
const {printLayoutSection} = __m["features/settings/sections/printLayoutSection"];
const {printOptionsSection} = __m["features/settings/sections/printOptionsSection"];
const {sheetDesignSection} = __m["features/settings/sections/sheetDesignSection"];
const {priceClauseSection} = __m["features/settings/sections/priceClauseSection"];
const {storageSection} = __m["features/settings/sections/storageSection"];

/** كل قسم دالة (ctx) ← عقدة أو مصفوفة عقد، بالترتيب الظاهر في الشاشة. ctx = { notice, session }. */
const SECTIONS = [
  printLinksSection, backupSection, folderBackupSection, printLayoutSection,
  sheetDesignSection, printOptionsSection, priceClauseSection, storageSection,
];

async function renderSettings(view) {
  const ctx = { notice: createNotice(el), session: createBackupSession() };
  for (const build of SECTIONS) view.append(...[].concat(await build(ctx)));
}

return {renderSettings};
})();
__m["features/settings/feature"] = (() => {
const {renderSettings} = __m["features/settings/settings"];

const settingsFeature = {
  id: 'settings',
  routes: [{ path: '/settings', title: 'الإعدادات والنسخ الاحتياطي', render: renderSettings }],
  nav: [{
    id: 'settings', order: 90, label: 'الإعدادات', path: '/settings',
    icon: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-2-4-2 1-2-1V5H9v2L7 8 5 7 3 11l2 1v2l-2 1 2 4 2-1 2 1v2h6v-2l2-1 2 1 2-4-2-1z',
    sub: [{ label: 'الإعدادات العامة', path: '/settings', order: 10 }],
  }],
};

return {settingsFeature};
})();
__m["features/expenses/expensesPage"] = (() => {
// قسم المصروفات: تسجيل مصروف (مع الورشة المصروف عليها) + ملف مستقل لكل شهر من 1 إلى آخر يوم، قابل للطباعة.
const {confirmDialog} = __m["ui/dialog"];
const {el} = __m["core/dom"];
const {getAll, getKV} = __m["infrastructure/db/store"];
const {addMoney, updateExpense} = __m["infrastructure/repositories/ledgerRepository"];
const {deleteExpenseForever} = __m["infrastructure/repositories/purgeRepository"];
const {formatEGP, formatDate, parsePiastres, localToday, moneyInputText} = __m["core/formatters"];
const {WORKSHOPS, businessNameFrom, expenseMonths, isMonth, monthBounds, monthExpenses,
  monthLabel, monthOf, shiftMonth, summarizeExpenses, workshopName,} = __m["domain/expenses"];
const {expenseReportHtml} = __m["domain/expenseReport"];
const {toast} = __m["ui/ui"];
const {navigate} = __m["shell/router"];
const {carpentersPanel} = __m["features/expenses/carpentersPanel"];

const lab = (text, input) => el('label', { className: 'f' }, text + ' ', input);
const kpi = (title, value) => el('div', { className: 'card kpi' }, el('span', { textContent: title }), el('b', { textContent: value }));
const cell = (c) => (c instanceof Node ? el('td', {}, c) : el('td', { textContent: String(c) }));
const table = (heads, rows) => el('table', {}, el('thead', {}, el('tr', {}, ...heads.map((h) => el('th', { textContent: h })))),
  el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map(cell)))));
const chip = (id) => el('span', { className: `chip w-${id || 'none'}`, textContent: workshopName(id) });

let editingId = null; // المصروف المفتوح للتعديل

/** بطاقة تعديل مصروف: تاريخ، بند، ورشة، مبلغ، ملاحظات. */
function editForm(expense, categories, error) {
  const date = el('input', { type: 'date', value: expense.date });
  const category = el('input', { value: expense.category, maxLength: 100 });
  category.setAttribute('list', 'expense-categories');
  const workshop = el('select', {}, ...WORKSHOPS.map((w) => el('option', { value: w.id, textContent: w.name })));
  workshop.value = expense.workshop || '';
  const amount = el('input', { value: moneyInputText(expense.amountPiastres), inputMode: 'decimal' });
  const notes = el('input', { value: expense.notes || '' });
  const save = el('button', { className: 'btn', type: 'button', textContent: 'حفظ التعديل', onclick: async () => {
    error.textContent = '';
    try {
      await updateExpense(expense.id, {
        date: date.value, category: category.value, workshop: workshop.value,
        amountPiastres: parsePiastres(amount.value), notes: notes.value,
      });
      editingId = null;
      toast('تم تعديل المصروف ✓');
      goTo(monthOf(date.value));
    } catch (e) { error.textContent = e.message; }
  } });
  const stop = () => { editingId = null; navigate(); };
  const cancel = el('button', { className: 'btn light', type: 'button', textContent: 'إلغاء', onclick: stop });
  return el('div', { className: 'card no-print' }, el('h3', { textContent: 'تعديل المصروف' }),
    el('div', { className: 'row' }, lab('التاريخ', date), lab('البند', category), lab('خاص بـ', workshop),
      lab('المبلغ', amount), lab('ملاحظات', notes), save, cancel),
    el('datalist', { id: 'expense-categories' }, ...categories.map((c) => el('option', { value: c }))));
}

/** الانتقال لشهر: يغيّر الرابط، أو يعيد الرسم إن كنا فيه أصلاً. */
function goTo(ym) {
  const hash = `#/expenses?m=${ym}`;
  if (location.hash === hash) navigate(); else location.hash = hash;
}

/** طباعة تقرير الشهر من صفحة مستقلة داخل إطار مخفي، فلا تتأثر بقائمة التطبيق ولا بأنماطه. */
function printHtml(html) {
  document.querySelectorAll('iframe[data-print]').forEach((old) => old.remove());
  const frame = el('iframe', { title: 'طباعة المصروفات', srcdoc: html, className: 'print-frame' });
  frame.dataset.print = 'expenses';
  frame.onload = () => { frame.contentWindow.focus(); frame.contentWindow.print(); };
  document.body.append(frame);
}

function entryForm(categories, error) {
  const date = el('input', { type: 'date', value: localToday(), required: true });
  const category = el('input', { placeholder: 'بند المصروف (خامات، بنزين...)', required: true });
  category.setAttribute('list', 'expense-categories');
  const choices = WORKSHOPS.map((w) => el('option', { value: w.id, textContent: w.name }));
  const workshop = el('select', { required: true }, el('option', { value: '', textContent: '— اختر الورشة —' }), ...choices);
  const amount = el('input', { placeholder: 'المبلغ بالجنيه', inputMode: 'decimal', required: true });
  const notes = el('input', { placeholder: 'ملاحظات (اختياري)' });
  const form = el('form', { className: 'row', onsubmit: async (event) => {
    event.preventDefault();
    error.textContent = '';
    try {
      const record = await addMoney('expense', {
        date: date.value, category: category.value, workshop: workshop.value,
        amountPiastres: parsePiastres(amount.value), notes: notes.value,
      });
      toast(`تم تسجيل المصروف على ${workshopName(record.workshop)} ✓`);
      goTo(monthOf(record.date));
    } catch (e) { error.textContent = e.message; }
  } }, lab('التاريخ', date), lab('البند', category), lab('خاص بـ', workshop), lab('المبلغ', amount), lab('ملاحظات', notes),
  el('button', { className: 'btn', type: 'submit', textContent: 'تسجيل المصروف' }));
  const list = el('datalist', { id: 'expense-categories' }, ...categories.map((c) => el('option', { value: c })));
  return el('div', { className: 'card no-print' }, el('h3', { textContent: 'تسجيل مصروف' }), form, list);
}

function monthFile({ ym, rows, business, error }) {
  const { from, to } = monthBounds(ym), sum = summarizeExpenses(rows);
  const picker = el('input', { type: 'month', value: ym, onchange: (e) => { if (isMonth(e.target.value)) goTo(e.target.value); } });
  const nav = el('div', { className: 'row no-print' }, lab('الشهر', picker),
    el('button', { className: 'btn light', type: 'button', textContent: '▶ الشهر التالي', onclick: () => goTo(shiftMonth(ym, 1)) }),
    el('button', { className: 'btn light', type: 'button', textContent: 'الشهر الحالي', onclick: () => goTo(localToday().slice(0, 7)) }),
    el('button', { className: 'btn light', type: 'button', textContent: 'الشهر السابق ◀', onclick: () => goTo(shiftMonth(ym, -1)) }),
    el('button', { className: 'btn', type: 'button', textContent: 'طباعة مصروفات الشهر', onclick: () => {
      if (!rows.length) return toast('لا توجد مصروفات في هذا الشهر لطباعتها');
      printHtml(expenseReportHtml({ business, ym, rows, printedAt: localToday() }));
    } }));
  const actions = (e) => el('div', { className: 'actions no-print' },
    el('button', { className: 'btn light sm', type: 'button', textContent: 'تعديل', onclick: () => { editingId = e.id; navigate(); } }),
    el('button', { className: 'btn danger sm', type: 'button', textContent: 'حذف', onclick: async () => {
      const message = `حذف مصروف «${e.category}» (${formatEGP(e.amountPiastres)}) نهائياً؟\nسيُمحى من الخزينة كأنه لم يكن.`;
      if (!(await confirmDialog({ title: 'حذف مصروف', message, confirmText: 'حذف نهائياً', danger: true }))) return;
      error.textContent = '';
      try { await deleteExpenseForever(e.id); toast('تم حذف المصروف'); navigate(); } catch (x) { error.textContent = x.message; }
    } }));
  const body = rows.length
    ? table(['م', 'التاريخ', 'البند', 'خاص بـ', 'ملاحظات', 'المبلغ', ''],
      rows.map((e, i) => [
        i + 1, formatDate(e.date), e.category, chip(e.workshop), e.notes || '—', formatEGP(e.amountPiastres), actions(e),
      ]))
    : el('div', { className: 'empty', textContent: 'لا توجد مصروفات في هذا الشهر.' });
  return el('div', { className: 'card' }, el('h3', { textContent: `ملف مصروفات شهر ${monthLabel(ym)}` }),
    el('p', { className: 'grp-h', textContent: `من ${formatDate(from)} إلى ${formatDate(to)}` }), nav,
    el('div', { className: 'grid' }, kpi('إجمالي مصروفات الشهر', formatEGP(sum.total)),
      ...sum.byWorkshop.map((g) => kpi(g.name, formatEGP(g.total)))),
    body);
}

function monthsList(months, current) {
  const heads = ['الشهر', 'عدد المصروفات', ...WORKSHOPS.map((w) => w.name), 'الإجمالي'];
  const rows = months.map((m) => [
    el('a', { href: `#/expenses?m=${m.ym}`, textContent: monthLabel(m.ym), className: m.ym === current ? 'cur' : '' }), m.count,
    ...WORKSHOPS.map((w) => formatEGP(m.byWorkshop.find((g) => g.id === w.id).total)), formatEGP(m.total)]);
  return el('div', { className: 'card no-print' }, el('h3', { textContent: 'ملفات الشهور' }),
    months.length ? table(heads, rows) : el('div', { className: 'empty', textContent: 'لا توجد مصروفات مسجلة بعد.' }));
}

async function renderExpenses(view, params) {
  const [expenses, biz] = await Promise.all([getAll('expenses'), getKV('settings', 'printBiz', {})]);
  const asked = params.get('m'), ym = isMonth(asked) ? asked : localToday().slice(0, 7);
  const error = el('div', { className: 'err no-print' });
  const categories = [...new Set(expenses.map((e) => e.category).filter(Boolean))].sort();
  const editing = expenses.find((e) => e.id === editingId && e.status === 'active');
  view.append(...(editing ? [editForm(editing, categories, error)] : []), entryForm(categories, error), error, await carpentersPanel(),
    monthFile({ ym, rows: monthExpenses(expenses, ym), business: businessNameFrom(biz), error }),
    monthsList(expenseMonths(expenses), ym));
}

return {renderExpenses};
})();
__m["features/expenses/feature"] = (() => {
const {renderExpenses} = __m["features/expenses/expensesPage"];

const expensesFeature = {
  id: 'expenses',
  routes: [{ path: '/expenses', title: 'المصروفات', render: renderExpenses }],
  nav: [{ id: 'expenses', order: 55, label: 'المصروفات', path: '/expenses', icon: 'M6 3h12l2 5H4zM4 8v13h16V8M9 13h6' }],
};

return {expensesFeature};
})();
__m["features/merchants/merchantsPage"] = (() => {
// صفحة التجار: ملف لكل تاجر، وفواتيره (نفس بنود العفش وجدول الفاتورة) تُطبع بلا ترويسة ولا تذييل.
const {el} = __m["core/dom"];
const {getAll, getKV, setKV} = __m["infrastructure/db/store"];
const {loadCatalog} = __m["infrastructure/catalogStore"];
const {formatDate, formatEGP, localToday, parsePiastres, uid, nowISO, moneyInputText} = __m["core/formatters"];
const {itemsSum, merchantAccount, merchantInvoiceKey, merchantInvoiceTotals, merchantInvoicesFrom, merchantKey,
  merchantsFrom, validateMerchant, validateMerchantInvoice, allocatePayment,} = __m["domain/merchants"];
const {toLatinDigits} = __m["core/validators"];
const {lab} = __m["ui/controls"];
const {toast, toastUndo} = __m["ui/ui"];
const {focusIn, mountFab} = __m["ui/fab"];
const {navigate} = __m["shell/router"];
const {createItemBuilder} = __m["features/invoices/editor/itemBuilder"];
const {itemsTable} = __m["features/invoices/editor/itemsTable"];
const {getLayout, sheet} = __m["features/invoices/sheet"];
const {printAs} = __m["features/archive/archive"];
const {deleteMerchantForever, deleteMerchantInvoiceForever} = __m["infrastructure/repositories/purgeRepository"];

const kpi = (title, value) => el('div', { className: 'card kpi' }, el('span', { textContent: title }), el('b', { textContent: value }));
const cell = (c) => (c instanceof Node ? el('td', {}, c) : el('td', { textContent: String(c) }));
const table = (heads, rows) => el('table', {}, el('thead', {}, el('tr', {}, ...heads.map((h) => el('th', { textContent: h })))),
  el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map(cell)))));
const button = (text, onclick, cls = 'btn') => el('button', { className: cls, type: 'button', textContent: text, onclick });
const link = (href, text, cls = 'btn sm') => el('a', { className: cls, href, textContent: text });
/** مبلغ حقل بالقروش: الفارغ = 0، وأي نص غير صالح يرمي خطأً يظهر للمستخدم (بدل أن يُعامَل كصفر بصمت). */
const money = (input, label = 'المبلغ') => {
  if (!input.value.trim()) return 0;
  try { return parsePiastres(input.value); } catch { throw new Error(`${label} غير صالح: اكتب أرقاماً فقط (مثل 1500 أو 1500.50)`); }
};
/** حقل هاتف: أرقام فقط وحتى 11 رقماً (يقبل الأرقام العربية). */
const phoneInput = (value = '') => {
  const input = el('input', { placeholder: '11 رقماً', inputMode: 'numeric', maxLength: 11, value });
  input.oninput = () => { input.value = toLatinDigits(input.value).replace(/\D/g, '').slice(0, 11); };
  return input;
};
const piastresText = moneyInputText;
const newPayment = (amountPiastres, paidAt) => ({
  id: uid(), status: 'active', amountPiastres, paidAt, method: 'نقدي', receiptNo: null, notes: '',
});

const load = async () => {
  const rows = await getAll('settings');
  return { merchants: merchantsFrom(rows), invoices: merchantInvoicesFrom(rows) };
};

/** ينفّذ إجراءً ويعرض خطأه في مكانه. */
const attempt = (error, task) => async () => {
  error.textContent = '';
  try { await task(); } catch (e) { error.textContent = e.message; }
};

// ---------- قائمة التجار + إضافة سريعة ----------
/** إضافة سريعة: اسم التاجر (جديد أو موجود) + الهاتف (للجديد فقط) ثم فتح فاتورة جديدة.
 *  التاجر الجديد لا يُحفظ إلا مع حفظ أول فاتورة له. */
function quickCard(merchants) {
  const error = el('div', { className: 'err' });
  const name = el('input', { placeholder: 'اسم التاجر', maxLength: 60, autocomplete: 'off' });
  name.setAttribute('list', 'merchant-names');
  const phone = phoneInput();
  const known = () => merchants.find((m) => m.name === name.value.trim().replace(/\s+/g, ' '));
  const save = button('إنشاء فاتورة', attempt(error, async () => {
    const merchant = known();
    if (merchant) { location.hash = `#/merchants?m=${merchant.id}&new=1`; return; }
    const data = validateMerchant({ name: name.value, phone: phone.value }, merchants);
    location.hash = `#/merchants?new=1&name=${encodeURIComponent(data.name)}&phone=${data.phone}`;
  }), 'btn');
  const form = el('form', { className: 'row', onsubmit: (e) => { e.preventDefault(); save.click(); } },
    lab('التاجر', name), lab('الهاتف', phone), save);
  const names = el('datalist', { id: 'merchant-names' }, ...merchants.map((m) => el('option', { value: m.name })));
  return el('div', { className: 'card' }, el('h3', { textContent: 'إضافة سريعة' }), form, error, names);
}

/** يحذف التاجر مع فواتيره ويعرض «تراجع» يعيد كل ذلك كما كان (بدل سؤال التأكيد). */
async function deleteMerchantWithUndo(merchant, mine) {
  await deleteMerchantForever(merchant.id);
  const withInvoices = mine.length ? ` مع ${mine.length} فاتورة` : '';
  toastUndo(`تم حذف التاجر «${merchant.name}»${withInvoices}`, async () => {
    await setKV('settings', merchantKey(merchant.id), merchant);
    for (const inv of mine) await setKV('settings', merchantInvoiceKey(inv.id), inv);
    navigate();
  });
}

/** زر حذف التاجر في القائمة (يُعيد رسم الصفحة بعده). */
const rowDelete = (merchant, mine) => button('حذف', async () => {
  await deleteMerchantWithUndo(merchant, mine);
  navigate();
}, 'btn danger sm');

function merchantsList({ merchants, invoices }) {
  const rows = merchants.map((m) => {
    const mine = invoices.filter((i) => i.merchantId === m.id), a = merchantAccount(mine);
    return [m.name, m.phone || '—', a.count, formatEGP(a.total), formatEGP(a.paid), formatEGP(a.remaining),
      el('span', { className: 'actions' }, link(`#/merchants?m=${m.id}`, 'فتح الملف'), rowDelete(m, mine))];
  });
  const empty = el('div', { className: 'empty', textContent: 'لم تُضف تجاراً بعد.' });
  return [quickCard(merchants), el('div', { className: 'card' }, el('h3', { textContent: 'التجار' }),
    merchants.length ? table(['التاجر', 'الهاتف', 'الفواتير', 'الإجمالي', 'المدفوع', 'المتبقي', ''], rows) : empty)];
}

/** تحصيل سريع من التاجر: يُوزَّع على أقدم فواتيره المستحقة. */
function collectRow(merchant, mine) {
  const error = el('div', { className: 'err' });
  const amount = el('input', { placeholder: 'المبلغ', inputMode: 'decimal' });
  const save = button('تحصيل', attempt(error, async () => {
    const parts = allocatePayment(mine, money(amount, 'مبلغ التحصيل'));
    for (const part of parts) {
      const inv = mine.find((i) => i.id === part.id);
      await setKV('settings', merchantInvoiceKey(inv.id), { ...inv, payments: [...inv.payments, newPayment(part.amount, localToday())] });
    }
    toast('تم التحصيل ✓');
    navigate();
  }));
  const all = button('المتبقي كله', () => { amount.value = String(merchantAccount(mine).remaining / 100); }, 'btn light sm');
  const onsubmit = (e) => { e.preventDefault(); save.click(); };
  const form = el('form', { className: 'row', onsubmit }, lab('تحصيل من التاجر', amount), all, save);
  return el('div', { className: 'card' }, form, error);
}

// ---------- تعديل بيانات التاجر ----------
function editMerchantCard(merchant, merchants) {
  const error = el('div', { className: 'err' });
  const name = el('input', { value: merchant.name, maxLength: 60 });
  const phone = phoneInput(merchant.phone || '');
  const date = el('input', { type: 'date', value: merchant.createdAt || localToday() });
  const save = button('حفظ التعديل', attempt(error, async () => {
    const others = merchants.filter((m) => m.id !== merchant.id);
    const data = validateMerchant({ name: name.value, phone: phone.value, date: date.value }, others);
    await setKV('settings', merchantKey(merchant.id), { ...merchant, ...data, createdAt: date.value });
    toast('تم تعديل بيانات التاجر ✓');
    navigate();
  }));
  const card = el('div', { className: 'card', hidden: true }, el('h3', { textContent: 'تعديل بيانات التاجر' }),
    el('div', { className: 'row' }, lab('الاسم', name), lab('الهاتف', phone), lab('التاريخ', date), save), error);
  return card;
}

/** حذف تاجر نهائياً مع كل فواتيره. */
function dropMerchantButton(merchant, mine) {
  const error = el('span', { className: 'err' });
  const wrap = el('span', {}, button('حذف التاجر', attempt(error, async () => {
    await deleteMerchantWithUndo(merchant, mine);
    location.hash = '#/merchants';
  }), 'btn danger'), error);
  return wrap;
}

// ---------- ملف التاجر ----------
function merchantFile(merchant, invoices, merchants) {
  const edit = editMerchantCard(merchant, merchants);
  const mine = invoices.filter((i) => i.merchantId === merchant.id), a = merchantAccount(mine);
  const rows = mine.map((inv) => {
    const t = merchantInvoiceTotals(inv);
    return [formatDate(inv.date), inv.items.length, formatEGP(t.total), formatEGP(t.paid), formatEGP(t.remaining),
      link(`#/merchants?m=${merchant.id}&i=${inv.id}`, 'فتح')];
  });
  const empty = el('div', { className: 'empty', textContent: 'لا توجد فواتير لهذا التاجر.' });
  return [
    el('div', { className: 'card inv-bar' },
      el('div', { className: 'inv-info' }, el('h2', { className: 'pname', textContent: merchant.name }),
        el('span', { className: 'pal-sub', textContent: `${merchant.phone || ''}  —  ${formatDate(merchant.createdAt)}` })),
      el('div', { className: 'actions' }, link(`#/merchants?m=${merchant.id}&new=1`, 'فاتورة جديدة', 'btn'),
        button('تعديل البيانات', () => { edit.hidden = !edit.hidden; }, 'btn light'), link('#/merchants', 'كل التجار', 'btn light'),
        dropMerchantButton(merchant, mine))),
    edit,
    el('div', { className: 'grid' }, kpi('عدد الفواتير', String(a.count)), kpi('إجمالي الفواتير', formatEGP(a.total)),
      kpi('إجمالي المدفوع', formatEGP(a.paid)), kpi('المتبقي على التاجر', formatEGP(a.remaining))),
    ...(a.remaining > 0 ? [collectRow(merchant, mine)] : []),
    el('div', { className: 'card' }, el('h3', { textContent: 'الفواتير' }),
      mine.length ? table(['التاريخ', 'البنود', 'الإجمالي', 'المدفوع', 'المتبقي', ''], rows) : empty),
  ];
}

// ---------- فاتورة جديدة ----------
/** pending = تاجر جديد لم يُحفظ بعد: يُحفظ مع أول فاتورة فقط، فلا يبقى تاجر بلا فواتير لو انصرف المستخدم. */
async function newInvoice(merchant, pending = false) {
  await loadCatalog();
  const items = [];
  const date = el('input', { type: 'date', value: localToday() });
  const total = el('input', { placeholder: 'الإجمالي بالجنيه', inputMode: 'decimal' });
  const paid = el('input', { placeholder: 'المدفوع بالجنيه (اختياري)', inputMode: 'decimal' });
  const list = el('div'), error = el('div', { className: 'err no-print' });
  let manual = false, saving = false;
  const redraw = () => {
    const sum = itemsSum(items);
    if (!manual && sum > 0) total.value = piastresText(sum);
    list.replaceChildren(itemsTable(items, (i) => { items.splice(i, 1); redraw(); }));
  };
  total.oninput = () => { manual = total.value.trim() !== ''; };
  const onAdd = (item) => { items.push(item); redraw(); toast(`تمت إضافة البند (${items.length}) ✓`); };
  const builder = createItemBuilder({ exceptional: false, onAdd });
  const save = button('حفظ الفاتورة', attempt(error, async () => {
    const totalPiastres = money(total, 'الإجمالي'), paidPiastres = money(paid, 'المدفوع');
    validateMerchantInvoice({ date: date.value, items, totalPiastres, paidPiastres });
    if (saving) return;
    saving = true;
    try {
      if (pending) {
        const data = validateMerchant({ name: merchant.name, phone: merchant.phone }, merchantsFrom(await getAll('settings')));
        await setKV('settings', merchantKey(merchant.id), { ...merchant, ...data });
      }
      const payments = paidPiastres > 0 ? [newPayment(paidPiastres, date.value)] : [];
      const inv = { id: uid(), merchantId: merchant.id, date: date.value, items, totalPiastres, payments, createdAt: nowISO() };
      await setKV('settings', merchantInvoiceKey(inv.id), inv);
      location.hash = `#/merchants?m=${merchant.id}&i=${inv.id}`;
    } catch (e) { saving = false; throw e; }
  }));
  redraw();
  return [
    el('div', { className: 'card inv-bar' }, el('h3', { textContent: `فاتورة جديدة للتاجر: ${merchant.name}` }),
      link(pending ? '#/merchants' : `#/merchants?m=${merchant.id}`, 'رجوع', 'btn light')),
    el('div', { className: 'card no-print' }, el('div', { className: 'row' }, lab('التاريخ', date))),
    builder.card,
    el('div', { className: 'card no-print' }, list,
      el('div', { className: 'row' }, lab('الإجمالي (جنيه)', total), lab('المدفوع (جنيه)', paid))),
    error, el('div', { className: 'actions no-print' }, save),
  ];
}

// ---------- عرض الفاتورة وطباعتها (جدول فقط) ----------
async function invoiceView(merchant, inv) {
  const [layout, saved] = await Promise.all([getLayout(), getKV('settings', 'merchantPrint', {})]);
  const margins = { top: Number(saved.top) || 0, bottom: Number(saved.bottom) || 0 };
  const holder = el('div', { className: 'merchant-sheet' }), error = el('div', { className: 'err no-print' });
  const invoice = { invoiceDate: inv.date, netContractPiastres: inv.totalPiastres };
  const data = { customer: { name: merchant.name, phone: merchant.phone }, invoice, items: inv.items, payments: inv.payments };
  const strip = el('div', { className: 'mp-strip' },
    el('span', {}, el('small', { textContent: 'السيد / ' }), el('b', { textContent: merchant.name })),
    el('span', {}, el('small', { textContent: 'التاريخ: ' }), el('b', { textContent: formatDate(inv.date) })),
    ...(merchant.phone ? [el('span', {}, el('small', { textContent: 'الهاتف: ' }), el('b', { textContent: merchant.phone }))] : []));
  const draw = () => {
    const design = { ...layout.design, wm: { ...layout.design.wm, on: false } };
    holder.replaceChildren(strip, sheet(data, '', { ...layout, ...margins, design, mode: 'letterhead', totals: true, payments: false }));
  };
  const top = el('input', { type: 'number', min: 0, step: 'any', value: margins.top });
  const bottom = el('input', { type: 'number', min: 0, step: 'any', value: margins.bottom });
  const keep = async () => {
    margins.top = Number(top.value) || 0; margins.bottom = Number(bottom.value) || 0;
    await setKV('settings', 'merchantPrint', margins); draw();
  };
  top.onchange = bottom.onchange = keep;
  const t = merchantInvoiceTotals(inv);
  const payAmount = el('input', { placeholder: `حتى ${formatEGP(t.remaining)}`, inputMode: 'decimal' });
  const pay = button('تسجيل دفعة', attempt(error, async () => {
    const amount = money(payAmount, 'مبلغ الدفعة');
    if (amount <= 0) throw new Error('اكتب مبلغ الدفعة');
    if (amount > t.remaining) throw new Error(`الدفعة أكبر من المتبقي (${formatEGP(t.remaining)})`);
    await setKV('settings', merchantInvoiceKey(inv.id), { ...inv, payments: [...inv.payments, newPayment(amount, localToday())] });
    toast('تم تسجيل الدفعة ✓'); navigate();
  }), 'btn light');
  const remove = button('حذف الفاتورة', attempt(error, async () => {
    await deleteMerchantInvoiceForever(inv.id);
    toastUndo('تم حذف الفاتورة', async () => { await setKV('settings', merchantInvoiceKey(inv.id), inv); navigate(); });
    location.hash = `#/merchants?m=${merchant.id}`;
  }), 'btn danger');
  draw();
  const state = t.remaining > 0 ? `المتبقي ${formatEGP(t.remaining)}` : 'مسددة بالكامل';
  const info = el('span', { className: 'chip ' + (t.remaining > 0 ? 'due' : 'ok'), textContent: state });
  return [
    el('div', { className: 'card no-print inv-bar' }, el('div', { className: 'inv-info' }, el('b', { textContent: merchant.name }), info),
      el('div', { className: 'actions' }, button('طباعة', () => printAs(`فاتورة ${merchant.name}`)),
        link(`#/merchants?m=${merchant.id}`, 'ملف التاجر', 'btn light'), remove)),
    el('div', { className: 'card no-print' }, el('div', { className: 'row' }, lab('دفعة جديدة (جنيه)', payAmount), pay,
      lab('مسافة أعلى الجدول (مم)', top), lab('مسافة أسفل الجدول (مم)', bottom))),
    error, holder,
  ];
}

/** تاجر جديد قادم من «الإضافة السريعة» (لم يُحفظ): من الاسم والهاتف في الرابط، وإلا null. */
function pendingMerchant(params, merchants) {
  if (params.get('new') !== '1' || !params.get('name')) return null;
  try {
    return { id: uid(), ...validateMerchant({ name: params.get('name'), phone: params.get('phone') }, merchants), createdAt: localToday() };
  } catch { return null; }
}

async function renderMerchants(view, params) {
  const { merchants, invoices } = await load();
  const merchant = merchants.find((m) => m.id === params.get('m'));
  if (!merchant) {
    const draft = pendingMerchant(params, merchants);
    if (draft) return view.append(...(await newInvoice(draft, true)));
    view.append(...merchantsList({ merchants, invoices }));
    mountFab(view).set('تاجر جديد', () => focusIn(view, 'input[list="merchant-names"]'));
    return undefined;
  }
  const inv = invoices.find((i) => i.id === params.get('i') && i.merchantId === merchant.id);
  if (inv) return view.append(...(await invoiceView(merchant, inv)));
  if (params.get('new') === '1') return view.append(...(await newInvoice(merchant)));
  view.append(...merchantFile(merchant, invoices, merchants));
  mountFab(view).set('فاتورة جديدة', () => { location.hash = `#/merchants?m=${merchant.id}&new=1`; });
  return undefined;
}

return {renderMerchants};
})();
__m["features/merchants/feature"] = (() => {
const {renderMerchants} = __m["features/merchants/merchantsPage"];

const merchantsFeature = {
  id: 'merchants',
  routes: [{ path: '/merchants', title: 'فواتير التجار', render: renderMerchants }],
  nav: [{
    id: 'merchants', order: 25, label: 'التجار', path: '/merchants',
    icon: 'M3 9l1-5h16l1 5M3 9h18M5 9v11h14V9M9 20v-6h6v6',
  }],
};

return {merchantsFeature};
})();
__m["shell/registry"] = (() => {
// سجل الميزات: القائمة الوحيدة التي تُعدَّل عند إضافة ميزة جديدة. الترتيب هنا لا يؤثر على القائمة الجانبية (لها order).
const {financeFeature} = __m["features/finance/feature"];
const {customersFeature} = __m["features/customers/feature"];
const {invoicesFeature} = __m["features/invoices/feature"];
const {catalogFeature} = __m["features/catalog/feature"];
const {printingFeature} = __m["features/printing/feature"];
const {settingsFeature} = __m["features/settings/feature"];
const {expensesFeature} = __m["features/expenses/feature"];
const {merchantsFeature} = __m["features/merchants/feature"];

const FEATURES = [
  financeFeature, invoicesFeature, customersFeature, merchantsFeature, expensesFeature, catalogFeature, printingFeature, settingsFeature,
];

return {FEATURES};
})();
__m["ui/moneyInput"] = (() => {
// تنسيق حقول المبالغ أثناء الكتابة: فواصل الآلاف (15000 → 15,000) مع الحفاظ على مكان المؤشر.
// يُطبَّق تلقائياً على كل حقل inputmode="decimal" نصي (حقول المقاسات type=number لا تتأثر).
// parsePiastres يتجاهل الفواصل أصلاً، فالقيمة المنسّقة تُقرأ كما هي.
const AR = '٠١٢٣٤٥٦٧٨٩';
const SELECTOR = 'input[inputmode="decimal"]:not([type="number"])';

/** يترك الأرقام ونقطة عشرية واحدة (حتى خانتين) ويضيف فواصل الآلاف. */
function formatMoneyText(raw) {
  const text = String(raw).replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/[٫]/g, '.').replace(/[^\d.]/g, '');
  const dot = text.indexOf('.');
  const whole = (dot >= 0 ? text.slice(0, dot) : text).replace(/^0+(?=\d)/, '');
  const fraction = dot >= 0 ? text.slice(dot + 1).replace(/\./g, '').slice(0, 2) : null;
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction === null ? grouped : `${grouped || '0'}.${fraction}`;
}

function onInput(event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.matches(SELECTOR)) return;
  const before = input.value;
  const after = formatMoneyText(before);
  if (after === before) return;
  const caret = input.selectionStart ?? before.length;
  const significant = before.slice(0, caret).replace(/[^\d٠-٩.٫]/g, '').length;   // الأرقام والنقطة قبل المؤشر
  input.value = after;
  let seen = 0, position = 0;
  while (position < after.length && seen < significant) { if (/[\d.]/.test(after[position])) seen++; position++; }
  input.setSelectionRange(position, position);
}

/** تُستدعى مرة واحدة عند بدء التطبيق (مستمع على المستند في مرحلة الالتقاط ليسبق معالجات الحقول نفسها). */
function initMoneyInputs() {
  document.addEventListener('input', onInput, true);
}

return {formatMoneyText, initMoneyInputs};
})();
__m["shell/chrome"] = (() => {
// سلوك الإطار العام للصفحة: طي القائمة الجانبية، زر البحث السريع، وزر التحصيل.
const {initMoneyInputs} = __m["ui/moneyInput"];
const {alertDialog} = __m["ui/dialog"];
const {openPalette, initShortcuts} = __m["features/quickAccess/quick"];

const isMobile = () => matchMedia('(max-width:800px)').matches;

function rememberCollapsed(collapsed) {
  try { localStorage.setItem('elwaziri.sidebarCollapsed', collapsed ? '1' : '0'); } catch { /* التخزين غير متاح: لا يهم */ }
}

/** إخفاء الشعار إن تعذّر تحميله (بدل معالج مضمّن في الصفحة لا تسمح به سياسة الأمان). */
function hideBrokenLogo() {
  const logo = document.querySelector('.brand-logo');
  if (!logo) return;
  const hide = () => { logo.style.display = 'none'; };
  logo.addEventListener('error', hide);
  if (logo.complete && logo.naturalWidth === 0) hide();
}

/** تنبيهات الطبقات الدنيا (مثل قاعدة البيانات) تُعرض بحوار النظام بدل alert الأصلية. */
function listenForNotices() {
  addEventListener('app:notice', (e) => { e.preventDefault(); alertDialog({ message: e.detail.message }); });
}

const THEME_KEY = 'wz-theme';
const MOON = 'M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z';
const SUN = 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6L4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4'
  + 'M19.8 4.2l-1.4 1.4M12 7a5 5 0 100 10 5 5 0 000-10z';

/** زر الوضع الليلي: يتبع وضع النظام افتراضياً، وضغطه يثبّت اختياراً يدوياً يُحفظ على هذا الجهاز. */
function initTheme() {
  const button = document.getElementById('theme');
  if (!button) return;
  const media = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : media.matches);
  const paint = () => {
    const dark = isDark();
    const label = dark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الليلي';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(dark));
    button.querySelector('path').setAttribute('d', dark ? SUN : MOON);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#071F38' : '#0B2A4A');
  };
  button.addEventListener('click', () => {
    const next = isDark() ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch { /* التخزين غير متاح: يبقى الاختيار لهذه الجلسة فقط */ }
    paint();
  });
  media.addEventListener?.('change', paint);
  paint();
}

function initChrome() {
  hideBrokenLogo();
  listenForNotices();
  initMoneyInputs();
  initTheme();
  const body = document.body;
  const saved = (() => { try { return localStorage.getItem('elwaziri.sidebarCollapsed'); } catch { return null; } })();
  const tablet = matchMedia('(min-width:801px) and (max-width:1100px)').matches;
  if (saved === '1' || (saved === null && tablet)) body.classList.add('collapsed');
  document.getElementById('toggle').onclick = () => {
    if (isMobile()) return body.classList.toggle('open');
    rememberCollapsed(body.classList.toggle('collapsed'));
  };
  document.getElementById('shade').onclick = () => body.classList.remove('open');
  document.getElementById('gsearch').onclick = () => openPalette();
  document.getElementById('qcollect').onclick = () => openPalette('collect');
  initShortcuts();
}

return {initChrome};
})();
__m["shell/mobileNav"] = (() => {
// الملاحة السفلية للهاتف (شكل تطبيق): الرئيسية، الفواتير، زر + مركزي (فاتورة جديدة / تحصيل / عميل)، العملاء، المزيد (القائمة).
const {el} = __m["core/dom"];
const {openPalette} = __m["features/quickAccess/quick"];

const PLUS = 'M12 5v14M5 12h14';
const MORE = 'M4 6h16M4 12h16M4 18h16';

const icon = (path) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'ic');
  const p = document.createElementNS(svg.namespaceURI, 'path');
  p.setAttribute('d', path);
  svg.append(p);
  return svg;
};

const iconOfNav = (path, fallback) => {
  const d = document.querySelector(`#nav a[data-path="${path}"] path`)?.getAttribute('d');
  return icon(d || fallback);
};

function tab(path, label, fallbackIcon) {
  const link = el('a', { className: 'tab', href: '#' + path }, iconOfNav(path, fallbackIcon), el('span', { textContent: label }));
  link.dataset.path = path;
  return link;
}

function quickSheet() {
  const previous = document.activeElement;
  const close = () => { document.removeEventListener('keydown', onKey); layer.remove(); previous?.focus?.(); };
  const onKey = (event) => { if (event.key === 'Escape') close(); };
  const act = (text, run) => el('button', { className: 'qs-item', type: 'button', onclick: () => { close(); run(); } },
    el('b', { textContent: text }));
  const layer = el('div', { className: 'qsheet-layer no-print', onclick: (event) => { if (event.target === layer) close(); } },
    el('div', { className: 'qsheet', role: 'dialog', ariaModal: 'true', ariaLabel: 'إجراء سريع' },
      el('div', { className: 'qs-grip' }),
      act('فاتورة جديدة', () => { location.hash = '#/invoices/new'; }),
      act('تحصيل دفعة', () => openPalette('collect')),
      act('إضافة عميل', () => { location.hash = '#/customers'; }),
      el('button', { className: 'qs-cancel', type: 'button', textContent: 'إغلاق', onclick: close })));
  document.body.append(layer);
  document.addEventListener('keydown', onKey);
  layer.querySelector('.qs-item')?.focus();
}

/** يبني الشريط بعد بناء القائمة الجانبية (يأخذ أيقوناتها) ويضيء التبويب الموافق للصفحة الحالية. */
function initMobileNav() {
  const bar = el('nav', { id: 'tabbar', className: 'no-print', ariaLabel: 'التنقل السريع' },
    tab('/', 'الرئيسية', 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10'),
    tab('/invoices', 'الفواتير', 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7'),
    el('button', { className: 'tab-fab', type: 'button', ariaLabel: 'إجراء سريع', onclick: quickSheet }, icon(PLUS)),
    tab('/customers', 'العملاء', 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6'),
    el('button', { className: 'tab', type: 'button', onclick: () => document.body.classList.toggle('open') },
      icon(MORE), el('span', { textContent: 'المزيد' })));
  document.body.append(bar);
  const paint = () => requestAnimationFrame(() => {
    const active = document.querySelector('#nav a.active')?.dataset.path;
    bar.querySelectorAll('a.tab').forEach((a) => {
      const on = a.dataset.path === active;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  });
  addEventListener('hashchange', paint);
  paint();
}

return {initMobileNav};
})();
__m["shell/responsiveTables"] = (() => {
// على الهاتف تتحول الجداول إلى بطاقات: كل خلية تحمل عنوان عمودها (data-label) ويتولى CSS العرض.
// الجداول داخل ورقة الفاتورة والتصميم لا تُمسّ لأنها مطبوعة بمقاس A4.
const SKIP = '.sheet, .lh, .dz, .no-rt';

function labelsOf(table) {
  const labels = [];
  table.querySelectorAll('thead th').forEach((th) => {
    for (let i = 0; i < (th.colSpan || 1); i++) labels.push(th.textContent.trim());
  });
  return labels;
}

function enhance(table) {
  if (table.closest(SKIP)) return;
  const labels = labelsOf(table);
  if (!labels.length) return;
  table.classList.add('rt');
  table.querySelectorAll('tbody tr').forEach((row) => {
    [...row.children].forEach((cell, i) => {
      if (cell.dataset.label === undefined) cell.dataset.label = cell.colSpan > 1 ? '' : labels[i] || '';
    });
  });
}

/** يراقب منطقة العرض: أي جدول يُرسم أو تُعاد تعبئته (بحث، فلترة) يُجهَّز تلقائياً دون أن تعرف الشاشات بذلك. */
function initResponsiveTables(view) {
  let queued = false;
  const run = () => { queued = false; view.querySelectorAll('table').forEach(enhance); };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
  new MutationObserver(schedule).observe(view, { childList: true, subtree: true });
  run();
}

const SHEET_WIDTH_PX = 794;

/** ورقة الفاتورة A4 عرضها 794px: على الهاتف تُصغَّر لتملأ عرض الشاشة (المتغير --sheet-scale يستعمله mobile.css). */
function initSheetFit() {
  const fit = () => {
    const available = document.documentElement.clientWidth - 24;
    document.documentElement.style.setProperty('--sheet-scale', String(Math.min(1, Math.max(0.3, available / SHEET_WIDTH_PX))));
  };
  addEventListener('resize', fit);
  addEventListener('orientationchange', fit);
  fit();
}

return {initResponsiveTables, initSheetFit};
})();
__m["shell/pwa"] = (() => {
// تسجيل عامل الخدمة (يعمل فقط على https أو localhost): يجعل التطبيق يُثبَّت على الهاتف ويفتح بشاشة كاملة.
function registerPwa() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}

return {registerPwa};
})();
__m["infrastructure/sync/cloudConfig"] = (() => {
// إعداد الاتصال بالخادم (Google Apps Script ← Google Sheets). يضعه المبرمج هنا فقط: لا توجد أي شاشة في النظام تعرضه أو تغيّره.
//  • CLOUD_URL: رابط تطبيق الويب (ينتهي بـ /exec). اتركه فارغاً لتشغيل النظام محلياً فقط (للتطوير والاختبار).
//  • ACCESS_KEY: يلزم فقط إن فعّلت REQUIRE_LOGIN = true في Code.gs ثم أردت دخولاً تلقائياً. اتركه فارغاً: الخادم الحالي مفتوح
//    (REQUIRE_LOGIN = false) فيفتح النظام مباشرة بلا أي نافذة. إن فُعّلت كلمة المرور وتُرك المفتاح فارغاً ظهر مربع كلمة المرور.
const DEPLOYMENT_ID = 'AKfycbx5DVlMPMmyJh2BKPuho6eIYHwiswMuEph02E8JjORO89nlObZrZ_fH6b4y9mXP4Uz08A';
const CLOUD_URL = `https://script.google.com/macros/s/${DEPLOYMENT_ID}/exec`;
const ACCESS_KEY = '';

const cloudEnabled = () => CLOUD_URL.length > 0;

return {CLOUD_URL, ACCESS_KEY, cloudEnabled};
})();
__m["infrastructure/sync/session"] = (() => {
// جلسة الدخول على هذا الجهاز (تنتهي بعد 30 يوماً أو بتغيير كلمة المرور). كلمة المرور نفسها لا تُحفظ في أي مكان.
const KEY = 'elwaziri.workshop.session';

function loadSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    return saved && saved.expires > Date.now() ? saved.session : null;
  } catch { return null; }
}

const saveSession = (reply) => {
  const value = JSON.stringify({ session: reply.session, expires: reply.expires });
  try { localStorage.setItem(KEY, value); } catch { /* بلا ذاكرة: يُطلب الدخول كل مرة */ }
};

const clearSession = () => {
  try { localStorage.removeItem(KEY); } catch { /* لا يهم */ }
};

return {loadSession, saveSession, clearSession};
})();
__m["infrastructure/sync/remoteClient"] = (() => {
// الاتصال بتطبيق ويب Apps Script. الطلب نصّي (text/plain) حتى لا يحتاج المتصفح طلب CORS تمهيدي، والرد JSON دائماً.
// أي فشل في الشبكة يُعاد مرتين تلقائياً؛ وطلبات الكتابة لها مفتاح فريد (opKey) فلا تتكرر العملية إن وصل الطلب الأول فعلاً.
const {CLOUD_URL} = __m["infrastructure/sync/cloudConfig"];
const {loadSession} = __m["infrastructure/sync/session"];

const TIMEOUT_MS = 60000;
const RETRIES = 2;
const BACKOFF_MS = 700;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class RemoteError extends Error {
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
async function callRemote(action, payload = {}) {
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

const login = (password) => attempt({ action: 'login', password });

/** هل الخادم مفتوح بلا كلمة مرور؟ (خادم قديم لا يعرف الإجراء: يُعتبر مغلقاً). */
async function serverIsOpen() {
  try { return (await attempt({ action: 'mode' })).open === true; } catch (error) {
    if (error.code === 'NETWORK') throw error;
    return false;
  }
}

return {RemoteError, callRemote, login, serverIsOpen};
})();
__m["infrastructure/sync/syncState"] = (() => {
// حالة التزامن على هذا الجهاز: آخر نسخة سُحبت من الشيت، ورقم نسخة كل سجل (لكشف تعديل جهاز آخر لنفس السجل)،
// وطابور التغييرات التي أُجريت بلا اتصال. قاعدة مستقلة عن بيانات النظام فلا تمسحها الاستعادة ولا السحب الكامل.
const DATABASE = 'elwaziri-workshop-sync';
let opening = null;

function open() {
  if (opening) return opening;
  opening = new Promise((resolve, reject) => {
    const req = indexedDB.open(DATABASE, 3);
    req.onupgradeneeded = () => {
      for (const name of Array.from(req.result.objectStoreNames)) req.result.deleteObjectStore(name);
      req.result.createObjectStore('revs', { keyPath: 'key' });
      req.result.createObjectStore('meta', { keyPath: 'key' });
      req.result.createObjectStore('queue', { keyPath: 'seq', autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { opening = null; reject(req.error); };
  });
  return opening;
}

const asPromise = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function run(mode, work) {
  const tx = (await open()).transaction(['revs', 'meta', 'queue'], mode);
  const done = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error('أُلغيت معاملة حالة المزامنة'));
  });
  const result = await work(tx);
  await done;
  return result;
}

const recordKey = (store, id) => `${store}|${id}`;

const getLastRev = () => run('readonly', async (tx) => (await asPromise(tx.objectStore('meta').get('lastRev')))?.value ?? null);

const setLastRev = (value) => run('readwrite', (tx) => { tx.objectStore('meta').put({ key: 'lastRev', value }); });

/** رقم نسخة كل مفتاح كما عرفه هذا الجهاز (0 = سجل جديد لم يُرفع بعد). */
const getRevs = (keys) => run('readonly', async (tx) => {
  const store = tx.objectStore('revs');
  const found = await Promise.all(keys.map((key) => asPromise(store.get(key))));
  return Object.fromEntries(keys.map((key, i) => [key, found[i]?.rev ?? 0]));
});

/** يحدّث الأرقام بعد سحب أو تأكيد كتابة: puts = { key: rev }، removed = [key]، replaceAll = مسح كل ما قبلها. */
const applyRevs = ({ puts = {}, removed = [], replaceAll = false }) => run('readwrite', (tx) => {
  const store = tx.objectStore('revs');
  if (replaceAll) store.clear();
  for (const [key, rev] of Object.entries(puts)) store.put({ key, rev });
  for (const key of removed) store.delete(key);
});

// ===== طابور العمل بلا إنترنت: كل عنصر = معاملة كاملة (ops) بمفتاح عملية فريد فلا تتكرر إن أُعيد إرسالها =====
const enqueue = (entry) => run('readwrite', (tx) => { tx.objectStore('queue').add(entry); });
/** حتى limit معاملة معلّقة بترتيبها (لإرسالها دفعة واحدة). */
const peekQueue = (limit = 1) => run('readonly', (tx) => asPromise(tx.objectStore('queue').getAll(null, limit)));
const dequeue = (seq) => run('readwrite', (tx) => { tx.objectStore('queue').delete(seq); });
const queueLength = () => run('readonly', (tx) => asPromise(tx.objectStore('queue').count()));

return {recordKey, getLastRev, setLastRev, getRevs, applyRevs, enqueue, peekQueue, dequeue, queueLength};
})();
__m["infrastructure/sync/cloudStore"] = (() => {
// محرك التخزين على Google Sheets: الشيت هو المرجع المشترك، وIndexedDB نسخة على كل جهاز تعمل بها الشاشات بلا إنترنت.
//  • القراءة: من النسخة المحلية فوراً. عند الفتح وكل 20 ثانية وعند العودة للتبويب تُسحب التغييرات فقط (قراءة تفاضلية).
//  • الكتابة (بإنترنت أو بدونه): تُحفظ فوراً على هذا الجهاز وتدخل طابوراً دائماً (يبقى بعد إغلاق الصفحة)، فيعود الحفظ للشاشة
//    في أجزاء من الثانية دون انتظار الشيت. ثم يُرسل الطابور في الخلفية (دفعة واحدة لما تراكم منه) بترتيبه.
//    إن كان جهاز آخر عدّل السجل نفسه في الأثناء تغلب آخر كتابة ويُنبَّه المستخدم.
//  • الكتابات المحلية لا تنتظر الشبكة أبداً: تمر في قفل محلي قصير، أما الإرسال والسحب فيمران في طابور شبكة منفصل.
//    ولا يُطبَّق سحب من الشيت على الجهاز ما دام فيه تغييرات لم تُرسل بعد (حتى لا تُمحى).
//  • على الخادم قفل واحد: لا تداخل بين جهازين ولا تلخبط في الأرقام والخزينة.
const {STORE_NAMES, KEYED} = __m["infrastructure/db/schema"];
const {openDB, finished} = __m["infrastructure/db/connection"];
const {count} = __m["infrastructure/db/store"];
const {readAllStores, writeAllStores} = __m["infrastructure/repositories/backupRepository"];
const {nowISO, uid} = __m["core/formatters"];
const {cloudEnabled, ACCESS_KEY} = __m["infrastructure/sync/cloudConfig"];
const {installCloudHooks} = __m["infrastructure/sync/changeFeed"];
const {callRemote, login, serverIsOpen, RemoteError} = __m["infrastructure/sync/remoteClient"];
const {loadSession, saveSession, clearSession} = __m["infrastructure/sync/session"];
const {getLastRev, setLastRev, getRevs, applyRevs, recordKey, enqueue, peekQueue, dequeue, queueLength} = __m["infrastructure/sync/syncState"];

const BOOT_PULL_TIMEOUT_MS = 2500;
const POLL_MS = 10000;
const FLUSH_DELAY_MS = 120;
const FLUSH_BATCH = 50;
const SNAPSHOT_BATCH = 150;

const state = { status: 'off', saving: false, error: '', lastSyncAt: null, pending: 0 };
const stateListeners = [];
const remoteListeners = [];
const noticeListeners = [];

const getCloudState = () => ({ ...state });
const onCloudState = (listener) => { stateListeners.push(listener); };
const onRemoteChange = (listener) => { remoteListeners.push(listener); };
const onCloudNotice = (listener) => { noticeListeners.push(listener); };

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
let askPassword = async () => { throw new Error('واجهة تسجيل الدخول غير جاهزة'); };
let loginDone = () => {};
let reauth = null;

/** كلمة المرور بلا سؤال المستخدم: المفتاح المضمّن في الإعداد، أو فارغة إن كان الخادم مفتوحاً، وإلا null (يُسأل المستخدم). */
async function silentPassword() {
  if (ACCESS_KEY) return ACCESS_KEY;
  return (await serverIsOpen()) ? '' : null;
}

async function promptLogin() {
  let message = '';
  let password = await silentPassword();
  for (;;) {
    if (password === null) password = await askPassword(message);
    try {
      saveSession(await login(password));
      loginDone();
      return;
    } catch (error) {
      if (error.code !== 'AUTH' && error.code !== 'LOCKED') throw error;
      message = error.message;
      password = null;
    }
  }
}

function reauthenticate() {
  reauth ||= promptLogin().finally(() => { reauth = null; });
  return reauth;
}

/** ينادي الخادم، وإن انتهت الجلسة يطلب الدخول من جديد ثم يكمل الطلب نفسه (بنفس مفتاح العملية فلا يتكرر). */
async function remote(action, payload) {
  try {
    return await callRemote(action, payload);
  } catch (error) {
    if (error.code !== 'SESSION') throw error;
    clearSession();
    await reauthenticate();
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
  return { status: 'error', error: error.message };
}

/** سحب التغييرات الجديدة من الشيت (يُنفَّذ بالتسلسل مع الكتابات). background: يُنبَّه الإطار إن وصلت بيانات جديدة. */
function refreshNow({ background = false } = {}) {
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
  if (error.code === 'NETWORK' || state.pending === 0 || error.message === lastReported) return;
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
const refreshPending = async () => setState({ pending: await queueLength() });

async function queueChanges(changes) {
  await enqueue({ opKey: uid(), ops: await toOps(changes), at: nowISO() });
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

/** يرسل المعاملات المتراكمة بترتيبها دفعة بعد دفعة. تعارض مع تعديل جهاز آخر: تُطبَّق كتابتنا (الأخيرة تغلب) ويُنبَّه المستخدم. */
async function flushQueue() {
  let overridden = 0;
  for (let entries = await peekQueue(FLUSH_BATCH); entries.length; entries = await peekQueue(FLUSH_BATCH)) {
    const ops = mergeEntries(entries);
    const opKey = entries.length === 1 ? entries[0].opKey : `${entries[0].opKey}+${entries.length}`;
    let reply;
    try {
      reply = await remote('push', { ops, opKey });
    } catch (error) {
      if (error.code !== 'CONFLICT') throw error;
      overridden += error.ids?.length || 1;
      reply = await remote('push', { ops, opKey: `${opKey}-force`, force: true });
    }
    await recordVersions(ops, reply);
    for (const entry of entries) await dequeue(entry.seq);
    await refreshPending();
  }
  if (!overridden) return;
  const text = `تم إرسال تعديلاتك، وتغلّبت على ${overridden} تعديل من جهاز آخر لنفس السجلات.`;
  noticeListeners.forEach((listener) => listener(text));
}

async function uploadSnapshot() {
  const stores = await readAllStores();
  let reply = await remote('reset', {});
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
 * عند فتح التطبيق: يسجّل الدخول إن لزم، ثم إما تحميل كامل (جهاز جديد: يلزم الاتصال) أو سحب تفاضلي سريع.
 * ui = { askPassword(message) -> Promise<string>, loginDone() }. يرمي خطأً إن تعذّر التحميل الأول (لا بيانات محلية بعد).
 */
async function startCloud(ui) {
  if (!cloudEnabled()) return { enabled: false };
  askPassword = ui.askPassword;
  loginDone = ui.loginDone || loginDone;
  installCloudHooks({ runExclusive: localLock, commit });
  setState({ status: 'online', pending: await queueLength() });
  if (!loadSession()) await reauthenticate();
  const cached = (await getLastRev()) !== null;
  if (!cached) {
    await exclusive(() => pullInternal({ initial: true }));
    setState({ status: 'online', lastSyncAt: nowISO() });
  } else {
    await Promise.race([refreshNow(), timeoutAfter(BOOT_PULL_TIMEOUT_MS)]);
  }
  startPolling();
  return { enabled: true, cached };
}

return {getCloudState, onCloudState, onRemoteChange, onCloudNotice, refreshNow, startCloud};
})();
__m["shell/cloudSync"] = (() => {
// واجهة التخزين على Google Sheets في الإطار العام: شاشة الدخول بكلمة المرور، شاشة التحميل الأول، مؤشر الاتصال والحفظ،
// تنبيه عدم الاتصال، وتحديث الشاشة الحالية تلقائياً عند وصول بيانات من جهاز آخر. لا توجد هنا أي إعدادات للمدير.
const {el} = __m["core/dom"];
const {startCloud, onCloudState, getCloudState, onRemoteChange, onCloudNotice, refreshNow,} = __m["infrastructure/sync/cloudStore"];
const {toast} = __m["ui/ui"];
const {cloudEnabled} = __m["infrastructure/sync/cloudConfig"];
const {navigate} = __m["shell/router"];

const SAVE_SHIELD_DELAY_MS = 250;
const EDITING_ROUTES = /^#\/(invoices\/(new|exceptional)|invoice\/edit|collect)/;
const CHIP_LABEL = { online: 'متصل', offline: 'بلا اتصال', error: 'تعذّرت المزامنة' };

function chipText(state) {
  if (state.status === 'online' && state.pending) return `جارٍ إرسال ${state.pending}…`;
  if (state.status === 'offline' && state.pending) return `بلا اتصال (${state.pending} بانتظار الإرسال)`;
  return CHIP_LABEL[state.status] || '';
}

const show = (node) => document.body.append(node);

function gateCard(...children) {
  return el('div', { className: 'gate' }, el('div', { className: 'gate-card' },
    el('img', { className: 'gate-logo', src: 'assets/logo.webp', alt: '', onerror: (e) => { e.target.style.display = 'none'; } }),
    el('h2', { textContent: 'معرض و ورشة أولاد الحاج حمادة نافع وزيري' }),
    ...children));
}

// ===== شاشة الدخول =====
let loginGate = null;

function askPassword(message) {
  return new Promise((resolve) => {
    const input = el('input', { type: 'password', placeholder: 'كلمة المرور', autocomplete: 'current-password', required: true });
    const problem = el('p', { className: 'err', textContent: message || '' });
    const submit = el('button', { className: 'btn', type: 'submit', textContent: 'دخول' });
    const form = el('form', { className: 'gate-form' }, input, problem, submit);
    form.onsubmit = (event) => {
      event.preventDefault();
      submit.disabled = true;
      submit.textContent = 'جارٍ التحقق…';
      resolve(input.value);
    };
    loginGate?.remove();
    loginGate = gateCard(el('p', { className: 'gate-sub', textContent: 'أدخل كلمة المرور للدخول إلى النظام' }), form);
    show(loginGate);
    input.focus();
  });
}

const loginDone = () => { loginGate?.remove(); loginGate = null; };

// ===== التحميل الأول وفشله =====
function showFatal(message) {
  return new Promise((resolve) => {
    const retry = el('button', { className: 'btn', type: 'button', textContent: 'إعادة المحاولة' });
    const gate = gateCard(el('p', { className: 'err', textContent: message }), retry);
    retry.onclick = () => { gate.remove(); resolve(); };
    show(gate);
  });
}

async function bootWithRetry() {
  for (;;) {
    const text = el('p', { className: 'gate-sub', textContent: 'جارٍ تحميل البيانات…' });
    const loading = gateCard(text, el('div', { className: 'spin' }));
    show(loading);
    try {
      await startCloud({ askPassword, loginDone });
      return;
    } catch (error) {
      await showFatal(`تعذّر تحميل البيانات: ${error.message}`);
    } finally {
      loading.remove();
    }
  }
}

// ===== المؤشرات =====
function mountChip() {
  const chip = el('button', { className: 'sync-chip', type: 'button', onclick: () => refreshNow({ background: true }) });
  document.querySelector('.top-actions')?.prepend(chip);
  return chip;
}

function mountSaving() {
  const shield = el('div', { className: 'save-shield', hidden: true }, el('div', { className: 'save-toast', textContent: 'جارٍ الحفظ…' }));
  show(shield);
  let timer = null;
  return (saving) => {
    clearTimeout(timer);
    if (saving) timer = setTimeout(() => { shield.hidden = false; }, SAVE_SHIELD_DELAY_MS); else shield.hidden = true;
  };
}

function offlineBanner(state) {
  const existing = document.querySelector('.offline-banner');
  if (state.status !== 'offline') return existing?.remove();
  const waiting = state.pending ? ` (${state.pending} تغيير بانتظار الإرسال)` : '';
  const text = `تعمل بدون اتصال: تُحفظ تغييراتك على هذا الجهاز وتُرسل تلقائياً فور عودة الإنترنت${waiting}.`;
  if (existing) { existing.firstChild.textContent = text; return undefined; }
  const banner = el('div', { className: 'banner no-print offline-banner' }, el('span', { textContent: text }),
    el('button', { textContent: 'إعادة المحاولة', onclick: () => refreshNow({ background: true }) }));
  document.querySelector('main')?.prepend(banner);
  return undefined;
}

function showUpdatesBanner() {
  if (document.querySelector('.sync-banner')) return;
  const banner = el('div', { className: 'banner no-print sync-banner' },
    el('span', { textContent: 'وصلت بيانات أحدث من جهاز آخر.' }),
    el('button', { textContent: 'تحديث الشاشة', onclick: () => { banner.remove(); navigate(); } }));
  document.querySelector('main')?.prepend(banner);
}

/** وصلت بيانات جديدة: تُحدَّث الشاشة فوراً، إلا إن كان المستخدم يكتب في نموذج فيُترك له قراره. */
function onRemoteData() {
  const active = document.activeElement;
  const typing = active?.closest?.('#view') && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
  if (EDITING_ROUTES.test(location.hash) || typing) showUpdatesBanner(); else navigate();
}

/** يُستدعى مرة عند فتح التطبيق وقبل أول عرض. بدون رابط Google Sheets في cloudConfig.js يعمل النظام محلياً فقط. */
async function startCloudSync() {
  if (!cloudEnabled()) return;
  const chip = mountChip();
  const setSaving = mountSaving();
  const paint = (state) => {
    chip.textContent = chipText(state);
    chip.dataset.status = state.status;
    chip.title = state.error || (state.lastSyncAt ? `آخر تحديث: ${new Date(state.lastSyncAt).toLocaleTimeString('en-GB')}` : '');
    setSaving(state.saving);
    offlineBanner(state);
  };
  onCloudState(paint);
  onRemoteChange(onRemoteData);
  onCloudNotice((text) => toast(text));
  await bootWithRetry();
  paint(getCloudState());
}

return {startCloudSync};
})();
__m["infrastructure/assets/buildInfo"] = (() => {
// مولَّد من build.py: رقم إصدار هذا البناء
const BUILD_ID = '7d8b3505f2b1';

return {BUILD_ID};
})();
__m["shell/autoUpdate"] = (() => {
// التحديث التلقائي: الصفحة المفتوحة تقارن رقم إصدارها بـ version.json على الخادم، فإذا نُشر تحديث تُعاد تحميلها وحدها
// دون أن يضغط أحد refresh. لا تُقاطع من يكتب فاتورة أو دفعة: إن كانت الشاشة فيها حقول إدخال أو نافذة مفتوحة تنتظر
// حتى ينتقل لشاشة أخرى (أو يعود للتطبيق)، وتظهر له شريط صغير يخبره.
const {BUILD_ID} = __m["infrastructure/assets/buildInfo"];
const {isModalOpen} = __m["ui/ui"];

const CHECK_MS = 60000;
let pending = false;
let bar = null;

async function latestVersion() {
  try {
    const response = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    return response.ok ? (await response.json()).v : null;
  } catch { return null; } // بلا إنترنت: لا شيء يتغير
}

/** هل الشاشة الحالية قد يكون فيها عمل غير محفوظ؟ (حقول إدخال أو نافذة مفتوحة). */
const isBusy = () => isModalOpen() || !!document.querySelector('#view input:not([type=search]), #view textarea, #view select');

function showBar() {
  if (bar) return;
  bar = Object.assign(document.createElement('div'), {
    className: 'update-bar no-print', textContent: 'يتوفر تحديث جديد للنظام — سيُطبَّق تلقائياً عند انتقالك لشاشة أخرى.',
  });
  document.body.append(bar);
}

function applyIfPossible({ force = false } = {}) {
  if (!pending) return;
  if (force || !isBusy()) location.reload();
  else showBar();
}

async function check() {
  if (pending) return applyIfPossible();
  const version = await latestVersion();
  if (!version || version === BUILD_ID) return;
  pending = true;
  navigator.serviceWorker?.getRegistration().then((reg) => reg?.update()).catch(() => {});
  applyIfPossible();
}

function startAutoUpdate() {
  if (!location.protocol.startsWith('http')) return;
  setTimeout(check, 4000);
  setInterval(check, CHECK_MS);
  addEventListener('online', check);
  addEventListener('focus', check);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  // الانتقال لشاشة أخرى = لحظة آمنة للتحديث
  addEventListener('hashchange', () => applyIfPossible({ force: true }));
}

return {startAutoUpdate};
})();
__m["app"] = (() => {
// نقطة بدء التطبيق: تجمع الميزات المسجّلة وتشغّل الإطار. لا منطق عمل هنا.
// لإضافة ميزة جديدة: أنشئ features/<name>/feature.js وسجّلها في shell/registry.js.
const {FEATURES} = __m["shell/registry"];
const {registerFeatures, buildNav, navigate} = __m["shell/router"];
const {initChrome} = __m["shell/chrome"];
const {initMobileNav} = __m["shell/mobileNav"];
const {initResponsiveTables, initSheetFit} = __m["shell/responsiveTables"];
const {registerPwa} = __m["shell/pwa"];
const {startCloudSync} = __m["shell/cloudSync"];
const {startAutoUpdate} = __m["shell/autoUpdate"];

async function main() {
  registerFeatures(FEATURES);
  initChrome();
  buildNav(document.getElementById('nav'));
  initMobileNav();
  initResponsiveTables(document.getElementById('view'));
  initSheetFit();
  registerPwa();
  startAutoUpdate();
  await startCloudSync();
  FEATURES.forEach((feature) => feature.onStart?.());
  addEventListener('hashchange', navigate);
  navigate();
}

main();

return {};
})();
})();