// قراءات عامة بسيطة على أي مخزن، وقيم الإعدادات «مفتاح ← قيمة».
import { nowISO } from '../../core/formatters.js';
import { openDB, request } from './connection.js';
import { inTransaction } from './transaction.js';

const readStore = async (name) => (await openDB()).transaction(name).objectStore(name);

export const getAll = async (store) => request((await readStore(store)).getAll());
export const count = async (store) => request((await readStore(store)).count());
export const get = async (store, id) => request((await readStore(store)).get(id));
export const getByIndex = async (store, index, key) => request((await readStore(store)).index(index).getAll(key));

export async function getKV(store, key, fallback) {
  const record = await get(store, key);
  return record ? record.value : fallback;
}

/** كتابة قيمة إعداد: تمر عبر inTransaction فتُسجَّل للمزامنة مثل أي كتابة أخرى. */
export const setKV = (store, key, value) => inTransaction([store], (tx) => {
  tx.objectStore(store).put({ key, value, updatedAt: nowISO() });
});
