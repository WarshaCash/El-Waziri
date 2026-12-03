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
export function journalTransaction(tx, ops) {
  return new Proxy(tx, {
    get: (target, prop) => (prop === 'objectStore'
      ? (name) => journalStore(target.objectStore(name), name, ops)
      : bindIfFunction(target, prop)),
  });
}

/** بعد اكتمال المعاملة: يحوّل طلبات القراءة السابقة إلى قيم (before = السجل قبل الكتابة، أو null إن كان جديداً). */
export function settleJournal(ops) {
  return ops.map(({ prior, ...op }) => (prior ? { ...op, before: prior.result ?? null } : op));
}
