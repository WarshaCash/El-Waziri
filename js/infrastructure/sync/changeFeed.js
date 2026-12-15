// نقطة الربط الوحيدة بين طبقة قاعدة البيانات ومحرك Google Sheets، دون أن تعرف القاعدة شيئاً عن المحرك.
//  • runExclusive: تنفيذ أي كتابة بالتسلسل مع السحب من الشيت (حتى لا يتداخلا).
//  • commitChanges: بعد نجاح الكتابة محلياً تُسجَّل في الطابور الدائم ويُرسَل للشيت في الخلفية (الحفظ لا ينتظر الشبكة).
let hooks = null;

export const installCloudHooks = (installed) => { hooks = installed; };

/** يمرّر العمل عبر طابور الكتابة المشترك إن كان الشيت مفعّلاً، وإلا ينفّذه مباشرة. */
export const runExclusive = (task) => (hooks ? hooks.runExclusive(task) : task());

/** changes: [{ store, op: 'put' | 'delete' | 'snapshot', id, record, before }]. */
export async function commitChanges(changes) {
  if (hooks && changes.length) await hooks.commit(changes);
}
