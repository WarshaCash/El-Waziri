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

export const recordKey = (store, id) => `${store}|${id}`;

export const getLastRev = () => run('readonly', async (tx) => (await asPromise(tx.objectStore('meta').get('lastRev')))?.value ?? null);

export const setLastRev = (value) => run('readwrite', (tx) => { tx.objectStore('meta').put({ key: 'lastRev', value }); });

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
