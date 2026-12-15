// حسابات النجارين: ما صمّمه كل نجار (بالعدد والأجر) وإجمالي حسابه والمدفوع له والمتبقي. دوال نقية.
// سجل النجار يُحفظ في الإعدادات بمفتاح carpenter:<id>، ودفعاته مصروفات عادية تحمل carpenterId (فتظهر في الخزينة وكشف المصروفات).

/** أنواع العفش التي يُحسب للنجار عدد ما صمّمه منها. */
export const CARPENTER_PIECES = ['نوم', 'أطفال', 'مطبخ', 'ركنية', 'مكتبة شاشة', 'جزامة', 'انتريه', 'سفرة', 'دنسوار', 'نيش'];

import { ROOM_INCLUDES, KID_INCLUDES } from './catalog/roomParts.js';

/** بنود كل عفش التي يصمّمها النجار (مثل مشتملات الغرفة في الفاتورة). المدير يضيف بنوداً أخرى من الشاشة وتُحفظ له. */
const WHOLE = 'قطعة كاملة';
export const DEFAULT_PARTS = {
  'نوم': [...ROOM_INCLUDES.map(([, name]) => name), 'غرفة كاملة'],
  'أطفال': [...KID_INCLUDES.map(([, name]) => name), 'غرفة كاملة'],
  'مطبخ': ['ضلفة', 'وحدة أرضية', 'وحدة علوية', 'مطبخ كامل'],
  'انتريه': ['كنبة', 'كرسي', 'ترابيزة', 'انتريه كامل'],
  'سفرة': ['ترابيزة', 'كرسي', 'نيش', 'سفرة كاملة'],
};
/** بنود عفش: الافتراضية ثم ما أضافه المدير (custom = { 'نوم': ['...'] }). */
export const partsFor = (piece, custom = {}) => [...new Set([...(DEFAULT_PARTS[piece] || [WHOLE]), ...(custom[piece] || [])])];
export const CARPENTER_PARTS_KEY = 'carpenterParts';

const KEY_PREFIX = 'carpenter:';
export const carpenterKey = (id) => KEY_PREFIX + id;

/** النجارون من صفوف مخزن الإعدادات، مرتبون بالاسم. */
export const carpentersFrom = (settingsRows) => settingsRows
  .filter((row) => String(row.key).startsWith(KEY_PREFIX) && row.value)
  .map((row) => ({ ...row.value, work: row.value.work || [] }))
  .sort((a, b) => a.name.localeCompare(b.name, 'ar'));

const normName = (s) => String(s || '').trim().replace(/\s+/g, ' ');

/** اسم نجار جديد: مطلوب وغير مكرر. */
export function validateCarpenterName(name, existing) {
  const clean = normName(name);
  if (clean.length < 2) throw new Error('اكتب اسم النجار');
  if (clean.length > 60) throw new Error('اسم النجار طويل جداً');
  if (existing.some((c) => normName(c.name) === clean)) throw new Error('يوجد نجار بنفس الاسم');
  return clean;
}

/** تسجيل تصميم: النوع من القائمة، العدد صحيح موجب، وأجر القطعة بالقروش أكبر من صفر. */
export function validateWork({ date, piece, part, count, unitPiastres, notes }) {
  const partName = String(part || '').trim().replace(/\s+/g, ' ');
  const n = Number(count);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new Error('التاريخ مطلوب');
  if (!CARPENTER_PIECES.includes(piece)) throw new Error('اختر نوع العفش');
  if (!partName) throw new Error('اختر البند الذي صمّمه النجار أو اكتبه');
  if (partName.length > 40) throw new Error('اسم البند طويل جداً');
  if (String(count ?? '').trim() === '' || !Number.isInteger(n) || n < 1) throw new Error('العدد يجب أن يكون عدداً صحيحاً من 1 فأكثر');
  if (!Number.isInteger(unitPiastres) || unitPiastres <= 0) throw new Error('أجر القطعة يجب أن يكون أكبر من صفر');
  return { date, piece, part: partName, count: n, unitPiastres, notes: String(notes || '').trim() };
}

export const workTotal = (w) => w.count * w.unitPiastres;
const sum = (list) => list.reduce((s, x) => s + x, 0);

/** دفعات النجار الفعّالة (المصروفات غير الملغاة المرتبطة به) بترتيب التاريخ. */
export const carpenterPayments = (carpenter, expenses) => expenses
  .filter((e) => e.status === 'active' && e.carpenterId === carpenter.id)
  .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

/** حساب النجار: ما صمّمه لكل نوع، الإجمالي، المدفوع، المتبقي (لا يقل عن صفر)، وما دُفع زيادة إن وُجد. */
export function carpenterAccount(carpenter, expenses) {
  const work = carpenter.work || [];
  const byPiece = CARPENTER_PIECES.map((piece) => {
    const rows = work.filter((w) => w.piece === piece);
    const parts = [...new Set(rows.map((w) => w.part || ''))].map((part) => ({
      part, count: sum(rows.filter((w) => (w.part || '') === part).map((w) => w.count)),
    }));
    return { piece, count: sum(rows.map((w) => w.count)), total: sum(rows.map(workTotal)), parts };
  }).filter((g) => g.count > 0);
  const total = sum(work.map(workTotal));
  const paid = sum(carpenterPayments(carpenter, expenses).map((e) => e.amountPiastres));
  return { byPiece, total, paid, remaining: Math.max(total - paid, 0), overpaid: Math.max(paid - total, 0) };
}

/** آخر أجر استُعمل لهذا البند (أو لهذا العفش إن لم يُسجَّل البند) عند هذا النجار، أو null. */
export function lastRate(carpenter, piece, part) {
  const same = (carpenter.work || []).filter((w) => w.piece === piece);
  const rows = same.some((w) => w.part === part) ? same.filter((w) => w.part === part) : same;
  return rows.length ? rows[rows.length - 1].unitPiastres : null;
}

/** عنوان تصميم للعرض: «نوم — دولاب» (أو العفش فقط للسجلات القديمة بلا بند). */
export const workTitle = (w) => (w.part ? `${w.piece} — ${w.part}` : w.piece);
