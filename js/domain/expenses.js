// المصروفات: الورشة المصروف عليها، التحقق من المدخلات، والتجميع الشهري. دوال نقية (بلا واجهة ولا قاعدة بيانات).
const DEFAULT_BUSINESS_NAME = 'معرض و ورشة أولاد الحاج حمادة نافع وزيري';

/** جهات الصرف: كل مصروف جديد يخصّ ورشة واحدة منهما. */
export const WORKSHOPS = [
  { id: 'carpentry', name: 'ورشة النجارة' },
  { id: 'paint', name: 'ورشة الدهانات' },
];
const UNASSIGNED = 'غير محدد'; // مصروفات سُجّلت قبل إضافة خانة الورشة
const MONTH_NAMES = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export const workshopName = (id) => WORKSHOPS.find((w) => w.id === id)?.name || UNASSIGNED;
export const businessNameFrom = (printBiz) => String(printBiz?.name || '').trim() || DEFAULT_BUSINESS_NAME;

export const isMonth = (ym) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(ym));
/** الشهر YYYY-MM من تاريخ YYYY-MM-DD. */
export const monthOf = (date) => String(date || '').slice(0, 7);

function parts(ym) {
  if (!isMonth(ym)) throw new Error('شهر غير صالح');
  const [year, month] = ym.split('-').map(Number);
  return { year, month };
}
/** نوفمبر 2026 */
export const monthLabel = (ym) => { const { year, month } = parts(ym); return `${MONTH_NAMES[month - 1]} ${year}`; };
export const monthName = (ym) => MONTH_NAMES[parts(ym).month - 1];
/** من أول الشهر إلى آخر يوم فيه (28 أو 29 أو 30 أو 31). */
export function monthBounds(ym) {
  const { year, month } = parts(ym);
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(days).padStart(2, '0')}`, days };
}
/** الشهر السابق (-1) أو التالي (+1). */
export function shiftMonth(ym, by) {
  const { year, month } = parts(ym);
  const d = new Date(Date.UTC(year, month - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function isRealDate(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return false;
  const [y, mo, d] = [+m[1], +m[2], +m[3]], date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** يتحقق من مصروف جديد ويعيده منظَّفاً؛ يرمي رسالة عربية مفهومة عند أي نقص. */
export function validateExpense(input) {
  const date = String(input?.date || '').trim(), category = String(input?.category || '').trim();
  const workshop = String(input?.workshop || ''), amount = input?.amountPiastres;
  if (!isRealDate(date)) throw new Error('التاريخ مطلوب وبصيغة صحيحة');
  if (!category) throw new Error('البند مطلوب');
  if (category.length > 100) throw new Error('اسم البند طويل جداً');
  if (!WORKSHOPS.some((w) => w.id === workshop)) throw new Error('حدد الورشة: النجارة أو الدهانات');
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('المبلغ يجب أن يكون أكبر من صفر');
  return { date, category, workshop, amountPiastres: amount, notes: String(input?.notes || '').trim() };
}

const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
/** المصروفات الفعّالة لشهر واحد مرتبة بالتاريخ (الملغاة بقيد عكسي لا تُحسب). */
export const monthExpenses = (expenses, ym) => expenses.filter((e) => e.status === 'active' && monthOf(e.date) === ym).sort(byDate);

/** إجمالي وعدد لكل ورشة؛ «غير محدد» يظهر فقط إن وُجدت مصروفات قديمة بلا ورشة. */
export function summarizeExpenses(list) {
  const groups = WORKSHOPS.map((w) => ({ id: w.id, name: w.name, count: 0, total: 0 }));
  const other = { id: '', name: UNASSIGNED, count: 0, total: 0 };
  for (const e of list) {
    const group = groups.find((g) => g.id === e.workshop) || other;
    group.count += 1;
    group.total += e.amountPiastres;
  }
  if (other.count) groups.push(other);
  return { count: list.length, total: groups.reduce((sum, g) => sum + g.total, 0), byWorkshop: groups };
}

/** الشهور التي فيها مصروفات فعّالة، الأحدث أولاً، مع ملخص كل شهر. */
export function expenseMonths(expenses) {
  const months = [...new Set(expenses.filter((e) => e.status === 'active').map((e) => monthOf(e.date)).filter(isMonth))];
  return months.sort().reverse().map((ym) => ({ ym, ...summarizeExpenses(monthExpenses(expenses, ym)) }));
}
