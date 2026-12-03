// الحذف النهائي: يمسح الفاتورة (أو العميل بكل فواتيره) مع كل ما يتبعها كأنها لم تكن: البنود والدفعات وقيود الخزينة والأقساط
// ولقطات الطباعة والتسويات وسجل التدقيق الخاص بها، في معاملة واحدة تذهب كلها إلى Google Sheets (فتُزال صفوفها من الجداول).
import { request } from '../db/connection.js';
import { inTransaction } from '../db/transaction.js';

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
export function deleteInvoiceForever(id) {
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
export function deleteCustomerForever(id) {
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
