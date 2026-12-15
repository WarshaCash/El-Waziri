// مخطط قاعدة البيانات: أسماء المخازن وفهارسها والترحيلات المرقمة. لا يعرف شيئاً عن الاتصال.
// اسم فريد للنظام: على github.io كل المستودعات تشترك في نفس الـ origin وبالتالي في نفس قواعد IndexedDB،
// فاسم عام مثل workshopDB قد يكون محجوزاً بإصدار أعلى من مشروع آخر ويُسقط النظام عند الفتح (VersionError).
export const DATABASE_NAME = 'elwaziri-workshop-db';
export const DATABASE_VERSION = 1;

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
export const KEYED = ['settings', 'files', 'metadata'];
export const STORE_NAMES = [...Object.keys(INDEXED_STORES), ...KEYED];

/** ترحيلات مرقمة: تضيف فقط ولا تمسح بيانات المستخدم. أضف رقماً جديداً عند أي تغيير في المخطط. */
export const migrations = {
  1(db) {
    for (const [name, indexes] of Object.entries(INDEXED_STORES)) {
      const store = db.createObjectStore(name, { keyPath: 'id' });
      indexes.forEach((index) => store.createIndex(index, index));
      if (name === 'payments') store.createIndex('opId', 'opId', { unique: true });
    }
    for (const name of KEYED) db.createObjectStore(name, { keyPath: 'key' });
  },
};
