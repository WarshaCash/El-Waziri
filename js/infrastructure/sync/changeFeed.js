// نقطة الربط الوحيدة بين طبقة قاعدة البيانات ومحرك Google Sheets، دون أن تعرف القاعدة شيئاً عن المحرك.
//  • runExclusive: تنفيذ أي كتابة بالتسلسل مع السحب من الشيت (حتى لا يتداخلا).
//  • commitChanges: بعد نجاح الكتابة محلياً تُؤكَّد على الشيت قبل أن يعود الحفظ للشاشة (وإلا يُتراجع عنها محلياً).
let hooks = null;

export const installCloudHooks = (installed) => { hooks = installed; };

/** يمرّر العمل عبر طابور الكتابة المشترك إن كان الشيت مفعّلاً، وإلا ينفّذه مباشرة. */
export const runExclusive = (task) => (hooks ? hooks.runExclusive(task) : task());

/** changes: [{ store, op: 'put' | 'delete' | 'snapshot', id, record, before }]. يرمي خطأً عربياً إن لم تُؤكَّد الكتابة. */
export async function commitChanges(changes) {
  if (hooks && changes.length) await hooks.commit(changes);
}
