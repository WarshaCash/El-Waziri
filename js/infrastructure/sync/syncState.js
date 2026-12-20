// حالة التزامن على هذا الجهاز: آخر نسخة سُحبت من الشيت، ورقم نسخة كل سجل (لكشف تعديل جهاز آخر لنفس السجل)،
// وطابور التغييرات التي أُجريت بلا اتصال، وقائمة «المرفوضات» (تغييرات رفضها الخادم لأن الصلاحيات لا تسمح بها: تُحفظ ولا تُحذف تلقائياً).
// قاعدة مستقلة عن بيانات النظام فلا تمسحها الاستعادة ولا السحب الكامل. الترقية لا تمسح الطابور أبداً.
const DATABASE = 'elwaziri-workshop-sync';
let opening = null;

function open() {
  if (opening) return opening;
  opening = new Promise((resolve, reject) => {
    const req = indexedDB.open(DATABASE, 4);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      if (event.oldVersion > 0 && event.oldVersion < 3) {   // صيغ قديمة جداً غير متوافقة فقط
        for (const name of Array.from(db.objectStoreNames)) db.deleteObjectStore(name);
      }
      const need = (name, options) => { if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, options); };
      need('revs', { keyPath: 'key' });
      need('meta', { keyPath: 'key' });
      need('queue', { keyPath: 'seq', autoIncrement: true });
      need('rejected', { keyPath: 'id', autoIncrement: true });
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
  const tx = (await open()).transaction(['revs', 'meta', 'queue', 'rejected'], mode);
  const done = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error('أُلغيت معاملة حالة المزامنة'));
  });
  const result = await work(tx);
  await done;
  return result;
}

export const recordKey = (store, id) => `${store}|${id}`;

export const getMeta = (key) => run('readonly', async (tx) => (await asPromise(tx.objectStore('meta').get(key)))?.value ?? null);
export const setMeta = (key, value) => run('readwrite', (tx) => { tx.objectStore('meta').put({ key, value }); });

export const getLastRev = () => getMeta('lastRev');

export const setLastRev = (value) => setMeta('lastRev', value);

/** رقم نسخة كل مفتاح كما عرفه هذا الجهاز (0 = سجل جديد لم يُرفع بعد). */
export const getRevs = (keys) => run('readonly', async (tx) => {
  const store = tx.objectStore('revs');
  const found = await Promise.all(keys.map((key) => asPromise(store.get(key))));
  return Object.fromEntries(keys.map((key, i) => [key, found[i]?.rev ?? 0]));
});

/** يحدّث الأرقام بعد سحب أو تأكيد كتابة: puts = { key: rev }، removed = [key]، replaceAll = مسح كل ما قبلها. */
export const applyRevs = ({ puts = {}, removed = [], replaceAll = false }) => run('readwrite', (tx) => {
  const store = tx.objectStore('revs');
  if (replaceAll) store.clear();
  for (const [key, rev] of Object.entries(puts)) store.put({ key, rev });
  for (const key of removed) store.delete(key);
});

// ===== طابور العمل بلا إنترنت: كل عنصر = معاملة كاملة (ops) بمفتاح عملية فريد فلا تتكرر إن أُعيد إرسالها =====
export const enqueue = (entry) => run('readwrite', (tx) => { tx.objectStore('queue').add(entry); });
/** حتى limit معاملة معلّقة بترتيبها (لإرسالها دفعة واحدة). */
export const peekQueue = (limit = 1) => run('readonly', (tx) => asPromise(tx.objectStore('queue').getAll(null, limit)));
export const dequeue = (seq) => run('readwrite', (tx) => { tx.objectStore('queue').delete(seq); });
export const queueLength = () => run('readonly', (tx) => asPromise(tx.objectStore('queue').count()));

// ===== المرفوضات: تُنقل إليها المعاملة كاملة (لا تُحذف) عندما يرفضها الخادم بسبب الصلاحيات =====
export const listRejected = () => run('readonly', (tx) => asPromise(tx.objectStore('rejected').getAll()));
export const rejectedLength = () => run('readonly', (tx) => asPromise(tx.objectStore('rejected').count()));

/** ينقل معاملات من الطابور إلى المرفوضات في معاملة واحدة (إما الاثنان معاً أو لا شيء). */
export const quarantine = (entries, reason) => run('readwrite', (tx) => {
  for (const { seq, ...entry } of entries) {
    tx.objectStore('rejected').add({ ...entry, reason, rejectedAt: new Date().toISOString() });
    tx.objectStore('queue').delete(seq);
  }
});

export const discardRejected = (id) => run('readwrite', (tx) => { tx.objectStore('rejected').delete(id); });

/** إعادة معاملة مرفوضة إلى آخر الطابور (مثلاً بعد أن منحه المالك صلاحية). */
export const requeueRejected = (id) => run('readwrite', async (tx) => {
  const entry = await asPromise(tx.objectStore('rejected').get(id));
  if (!entry) return;
  const { id: _id, reason, rejectedAt, ...rest } = entry;
  tx.objectStore('queue').add(rest);
  tx.objectStore('rejected').delete(id);
});
