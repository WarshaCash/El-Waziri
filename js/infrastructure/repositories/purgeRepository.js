// الحذف النهائي: يمسح الفاتورة (أو العميل بكل فواتيره) مع كل ما يتبعها كأنها لم تكن: البنود والدفعات وقيود الخزينة والأقساط
// ولقطات الطباعة والتسويات وسجل التدقيق الخاص بها، في معاملة واحدة تذهب كلها إلى Google Sheets (فتُزال صفوفها من الجداول).
import { request } from '../db/connection.js';
import { inTransaction } from '../db/transaction.js';
import { carpenterKey } from '../../domain/carpenters.js';
import { merchantKey, merchantInvoiceKey } from '../../domain/merchants.js';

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

/** يحذف مصروفاً نهائياً مع قيد الخزينة (وأي قيد عكسي) وسجل التدقيق الخاص به كأنه لم يكن. */
export function deleteExpenseForever(id) {
  return inTransaction(['expenses', 'cashTransactions', 'auditLogs'], async (tx) => {
    const expense = await request(tx.objectStore('expenses').get(id));
    if (!expense) throw new Error('المصروف غير موجود');
    removeAll(tx, { expenses: [id], ...(await gatherTrail(tx, [id])) });
  });
}

/** يحذف نجاراً نهائياً مع سجل تصميماته وكل دفعاته (مصروفات وقيودها في الخزينة) كأنه لم يكن. */
export function deleteCarpenterForever(id) {
  return inTransaction(['settings', 'expenses', 'cashTransactions', 'auditLogs'], async (tx) => {
    const payments = (await request(tx.objectStore('expenses').getAll())).filter((e) => e.carpenterId === id);
    const trail = await gatherTrail(tx, payments.map((e) => e.id));
    removeAll(tx, { expenses: payments, ...trail });
    tx.objectStore('settings').delete(carpenterKey(id));
    return { payments: payments.length };
  });
}

/** يحذف تاجراً نهائياً مع كل فواتيره. */
export function deleteMerchantForever(id) {
  return inTransaction(['settings'], async (tx) => {
    const rows = await request(tx.objectStore('settings').getAll());
    const invoices = rows.filter((r) => String(r.key).startsWith(merchantInvoiceKey('')) && r.value?.merchantId === id);
    invoices.forEach((r) => tx.objectStore('settings').delete(r.key));
    tx.objectStore('settings').delete(merchantKey(id));
    return { invoices: invoices.length };
  });
}

/** يحذف فاتورة تاجر نهائياً. */
export function deleteMerchantInvoiceForever(id) {
  return inTransaction(['settings'], (tx) => { tx.objectStore('settings').delete(merchantInvoiceKey(id)); });
}
