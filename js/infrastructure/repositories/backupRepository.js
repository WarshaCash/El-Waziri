// قراءة كل المخازن للنسخ الاحتياطي، والاستبدال الكامل عند الاستعادة.
import { STORE_NAMES } from '../db/schema.js';
import { openDB, request, finished } from '../db/connection.js';
import { runExclusive, commitChanges } from '../sync/changeFeed.js';

export async function readAllStores() {
  const db = await openDB();
  const tx = db.transaction(STORE_NAMES);
  const entries = await Promise.all(STORE_NAMES.map(async (name) => [name, await request(tx.objectStore(name).getAll())]));
  return Object.fromEntries(entries);
}

/** استبدال كامل داخل معاملة واحدة؛ أي فشل يُلغيها وتبقى البيانات القديمة. لا يمرّ بالشيت (يستعمله السحب منه). */
export async function writeAllStores(stores) {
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
export const replaceAllStores = (stores) => runExclusive(async () => {
  await writeAllStores(stores);
  await commitChanges([{ store: '*', op: 'snapshot' }]);
});
