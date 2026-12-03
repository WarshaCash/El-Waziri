import { openDB, finished } from './connection.js';
import { journalTransaction, settleJournal } from '../sync/journal.js';
import { runExclusive, commitChanges } from '../sync/changeFeed.js';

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
 * مع Google Sheets: لا يعود الحفظ إلا بعد تأكيد الشيت له، وإن رفضه أو انقطع الاتصال يُتراجع عنه محلياً ويُرمى خطأ بالسبب.
 * work(tx) تعيد نتيجة العملية.
 */
export const inTransaction = (storeNames, work) => runExclusive(() => runWrite(storeNames, work));
