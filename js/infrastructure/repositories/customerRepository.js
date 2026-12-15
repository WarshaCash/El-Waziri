import { nowISO } from '../../core/formatters.js';
import { normalizePhone, phoneForUpdate } from '../../core/validators.js';
import { request } from '../db/connection.js';
import { inTransaction } from '../db/transaction.js';
import { stamp, audit } from '../db/records.js';

const requireName = (value) => {
  const name = String(value || '').trim();
  if (name.length < 2) throw new Error('اسم العميل مطلوب');
  return name;
};

export async function addCustomer(input) {
  const fields = { ...input, phone: normalizePhone(input.phone) };
  return inTransaction(['customers', 'auditLogs'], (tx) => {
    const customer = stamp({ openingBalancePiastres: 0, ...fields });
    tx.objectStore('customers').add(customer);
    audit(tx, 'إضافة عميل', 'customer', customer.id, { name: customer.name });
    return customer;
  });
}

export async function updateCustomer(id, input) {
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
