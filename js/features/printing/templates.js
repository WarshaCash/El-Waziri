// نموذج قالب الطباعة + القوالب الأصلية + التخزين. كل المواضع والأبعاد بالمليمتر (محفوظة كما هي بلا تحويل للبكسل).
import { getKV, setKV } from '../../infrastructure/db/store.js';
import { uid, nowISO } from '../../core/formatters.js';
import { DOC_TYPES } from '../../infrastructure/printerStore.js';

const DEFAULT_THEME = { navy: '#102C49', dark: '#091C32', gold: '#D6AA3C', goldDark: '#B78A25', goldLight: '#E9D9B0', white: '#FFFFFF', bgLight: '#F8F8F6', text: '#13263F', muted: '#6B7280' };
export const THEME_LABELS = { navy: 'الكحلي (الأساسي)', dark: 'الكحلي الداكن', gold: 'الذهبي', goldDark: 'الذهبي الداكن', goldLight: 'الذهبي الفاتح', white: 'الأبيض', bgLight: 'الخلفية الفاتحة', text: 'لون النص', muted: 'النص الخافت' };
export const FONTS = ['Tahoma', 'Segoe UI', 'Arial', 'Times New Roman', 'Courier New', 'Traditional Arabic', 'Simplified Arabic'];
export const TYPE_NAMES = { text: 'نص ثابت', field: 'حقل بيانات', logo: 'شعار المعرض', image: 'صورة', items: 'جدول الأصناف', payments: 'سجل الدفعات', totals: 'الإجماليات', terms: 'الشروط والأحكام', line: 'خط فاصل', rect: 'مستطيل / خلفية', qr: 'QR Code', signature: 'توقيع / ختم', pagenum: 'ترقيم الصفحات' };
const ITEM_COLS = [['no', 'م', 5], ['cat', 'الصنف', 14], ['spec', 'المواصفات والتفاصيل', 36], ['size', 'المقاسات', 17], ['qty', 'الكمية', 8], ['price', 'سعر الوحدة', 10], ['total', 'الإجمالي', 10]];
const PAY_COLS = [['date', 'التاريخ', 22], ['amount', 'المبلغ', 22], ['method', 'طريقة الدفع', 20], ['receipt', 'سند القبض', 16], ['notes', 'ملاحظات', 20]];
const BUILTIN_REV = 3; // يزيد عند تغيير التصميم الأصلي: القوالب الأصلية غير المعدَّلة تُرقّى تلقائياً
const BASE_STYLE = { pat: false, fs: 10, ff: 'Tahoma', bold: false, color: '@text', bg: '', align: 'right', dir: 'rtl', va: 'top', bw: 0, bc: '@gold', br: 0, pad: 0, lh: 1.35, opacity: 1 };
const TYPE_DEF = {
  text: { w: 60, h: 10, props: { text: 'نص', fit: false } }, field: { w: 80, h: 7, props: { field: 'customer.name', label: 'اسم العميل: ' } },
  logo: { w: 28, h: 28, props: { circle: true } }, image: { w: 30, h: 30, props: { src: '' } },
  items: {
    w: 190, h: 130, style: { fs: 9 },
    props: {
      cols: ITEM_COLS.map(([k, l, w]) => ({ k, l, w, v: true })),
      zebra: true, autoHidePrice: true, shrink: false, fill: false, sizeUnit: 'cm',
    },
  },
  payments: { w: 190, h: 22, grow: true, style: { fs: 9 }, props: { cols: PAY_COLS.map(([k, l, w]) => ({ k, l, w, v: k !== 'receipt' })), title: 'سجل الدفعات المسددة' } },
  totals: { w: 88, h: 24, style: { fs: 10 }, props: { rows: { net: true, paid: true, remaining: true, credit: true }, words: false } },
  terms: { w: 96, h: 24, style: { fs: 8 }, props: { title: 'شروط البيع والتسليم', sections: ['clause', 'payment', 'delivery', 'manufacturing', 'sizeChange', 'cancel', 'notes'], fit: true } },
  line: { w: 190, h: 0.7, style: { bg: '@gold' }, props: {} }, rect: { w: 40, h: 20, style: { bw: 0.3 }, props: {} },
  qr: { w: 22, h: 22, props: { text: '{biz.name} - {biz.phone}' } }, signature: { w: 44, h: 18, style: { fs: 9, align: 'center' }, props: { label: 'توقيع العميل', kind: 'line' } },
  pagenum: { w: 40, h: 6, style: { fs: 8, align: 'center', color: '@muted' }, props: { text: 'صفحة {page} من {pages}' } },
};
const ELEMENT_TYPES = Object.keys(TYPE_DEF);
export function newElement(type, over = {}) {
  const d = TYPE_DEF[type]; if (!d) throw new Error('نوع عنصر غير معروف: ' + type);
  const { style = {}, props = {}, ...rest } = over;
  return { id: uid(), type, name: TYPE_NAMES[type], x: 20, y: 20, w: d.w, h: d.h, z: 1, visible: true, page: 'all', flow: false, grow: !!d.grow, ...rest, style: { ...BASE_STYLE, ...(d.style || {}), ...style }, props: structuredClone({ ...d.props, ...props }) };
}

/* ---------- القوالب الأصلية ---------- */
const META = {
  quote: { title: 'عرض سعر', id: 'tpl-quote', sigs: ['موافقة العميل', 'اعتماد الإدارة'], totals: ['net'], payments: false, terms: true },
  sales: { title: 'فاتورة مبيعات', id: 'tpl-sales', sigs: ['توقيع العميل', 'توقيع مسؤول المبيعات', 'اعتماد الإدارة', 'ختم المعرض'], totals: ['net', 'paid', 'remaining'], payments: true, terms: true },
  contract: { title: 'عقد اتفاق وتصنيع', id: 'tpl-contract', sigs: ['توقيع العميل', 'اعتماد الإدارة', 'ختم المعرض'], totals: ['net', 'paid', 'remaining'], payments: true, terms: true, bigTerms: true },
  workorder: { title: 'أمر شغل', id: 'tpl-workorder', sigs: ['مسؤول الورشة', 'اعتماد الإدارة'], totals: [], payments: false, terms: false, noPrice: true },
  delivery: { title: 'إذن تسليم وتركيب', id: 'tpl-delivery', sigs: ['توقيع العميل (المستلم)', 'المندوب / فني التركيب', 'اعتماد الإدارة'], totals: [], payments: false, terms: false, noPrice: true, ack: 'أقرّ باستلام الأصناف الموضحة أعلاه بحالة جيدة وسليمة.' },
};
const hdr = (title) => [
  newElement('rect', { name: 'شريط الهيدر', x: 10, y: 6, w: 190, h: 36, style: { bg: '@navy', pat: true, br: 2 } }),
  newElement('logo', { name: 'الشعار', x: 14, y: 8.5, w: 31, h: 31 }),
  newElement('field', { name: 'اسم المعرض', x: 50, y: 9, w: 146, h: 11, props: { field: 'biz.name', label: '' }, style: { fs: 18, bold: true, color: '@white', align: 'center', va: 'middle' } }),
  newElement('line', { name: 'خط يمين', x: 148, y: 24.6, w: 36, h: 0.3, style: { bg: '@goldLight' } }),
  newElement('text', { name: 'للأثاث المنزلي', x: 100, y: 21.6, w: 46, h: 6, props: { text: 'للأثاث المنزلي' }, style: { fs: 11, bold: true, color: '@goldLight', align: 'center', va: 'middle' } }),
  newElement('line', { name: 'خط يسار', x: 62, y: 24.6, w: 36, h: 0.3, style: { bg: '@goldLight' } }),
  newElement('text', { name: 'شعار الجودة', x: 50, y: 29.5, w: 146, h: 6, props: { text: 'جودة .. أناقة .. تصاميم عصرية' }, style: { fs: 9.5, color: '@white', align: 'center', va: 'middle' } }),
  newElement('line', { name: 'خط ذهبي', x: 10, y: 42, w: 190, h: 0.7 }), newElement('line', { name: 'خط ذهبي رفيع', x: 10, y: 43.8, w: 190, h: 0.25, style: { bg: '@goldLight' } }),
  newElement('text', { name: 'عنوان المستند', x: 60, y: 46, w: 90, h: 7, props: { text: title }, style: { fs: 13, bold: true, color: '@navy', align: 'center', va: 'middle' } }),
  newElement('rect', { name: 'شريط البيانات', x: 10, y: 54, w: 190, h: 15, style: { bg: '@bgLight', bw: 0, br: 1.5 } }), newElement('line', { name: 'حد الشريط', x: 198.8, y: 54, w: 1.2, h: 15 }),
  newElement('field', { name: 'اسم العميل', x: 105, y: 55.2, w: 92, h: 6, props: { field: 'customer.name', label: 'اسم العميل: ' }, style: { fs: 10.5 } }),
  newElement('field', { name: 'هاتف العميل', x: 105, y: 62.2, w: 92, h: 6, props: { field: 'customer.phone', label: 'الهاتف: ' }, style: { fs: 10.5 } }),
  newElement('field', { name: 'التاريخ', x: 12, y: 55.2, w: 90, h: 6, props: { field: 'invoice.date', label: 'التاريخ: ' }, style: { fs: 10.5 } }),
  newElement('field', { name: 'رقم المستند', x: 12, y: 62.2, w: 90, h: 6, visible: false, props: { field: 'doc.no', label: 'رقم المستند: ' }, style: { fs: 10.5 } }),
].map(e => ({ ...e, page: ['اسم العميل', 'هاتف العميل', 'التاريخ', 'رقم المستند', 'شريط البيانات', 'حد الشريط', 'عنوان المستند'].includes(e.name) ? 'first' : 'all' }));
const ftr = () => [
  newElement('line', { name: 'خط التذييل', x: 10, y: 277, w: 190, h: 0.5, page: 'last' }),
  newElement('field', { name: 'هاتف التذييل', x: 112, y: 280, w: 88, h: 6, page: 'last', props: { field: 'biz.phone', label: 'للتواصل: ' }, style: { fs: 9, color: '@navy', bold: true } }),
  newElement('field', { name: 'عنوان التذييل', x: 30, y: 280, w: 80, h: 6, page: 'last', props: { field: 'biz.address', label: '' }, style: { fs: 8.5, color: '@muted', align: 'center' } }),
  newElement('field', { name: 'رسالة ختامية', x: 30, y: 286, w: 140, h: 6, page: 'last', props: { field: 'biz.footer', label: '' }, style: { fs: 8.5, color: '@goldDark', align: 'center' } }),
  newElement('qr', { name: 'QR Code', x: 10, y: 279, w: 15, h: 15, page: 'last', visible: false }),
  newElement('pagenum', { name: 'ترقيم الصفحات', x: 85, y: 291, w: 40, h: 5, page: 'all' }),
];
function standard(kind) {
  const m = META[kind], els = [...hdr(m.title)];
  const cols = TYPE_DEF.items.props.cols.map(c => ({ ...c, v: !(m.noPrice && (c.k === 'price' || c.k === 'total')) }));
  const big = m.bigTerms, th = big ? 94 : 124;
  els.push(newElement('items', {
    name: 'جدول الأصناف', x: 10, y: 74, w: 190, h: th, flow: false, props: { cols, shrink: false, fill: true },
  }));
  let y = 74 + th + 4;
  if (m.payments) { els.push(newElement('payments', { name: 'سجل الدفعات', x: 10, y, h: 22, flow: true, page: 'last' })); y += 26; }
  const rows = { net: m.totals.includes('net'), paid: m.totals.includes('paid'), remaining: m.totals.includes('remaining'), credit: m.totals.includes('remaining') };
  if (m.totals.length) els.push(newElement('totals', { name: 'الإجماليات', x: 10, y, w: 88, h: 8 * m.totals.length, flow: true, page: 'last', props: { rows } }));
  if (m.ack) els.push(newElement('text', { name: 'إقرار', x: 10, y, w: 190, h: 8, flow: true, page: 'last', props: { text: m.ack }, style: { fs: 10, bold: true, color: '@navy' } }));
  if (m.terms) els.push(newElement('terms', { name: 'الشروط والأحكام', x: m.totals.length ? 104 : 10, y, w: m.totals.length ? 96 : 190, h: big ? 52 : 24, flow: true, page: 'last' }));
  const sy = big ? 256 : 256, n = m.sigs.length, gap = 4, w = (190 - gap * (n - 1)) / n;
  m.sigs.forEach((label, i) => els.push(newElement('signature', { name: 'توقيع: ' + label, x: 10 + (n - 1 - i) * (w + gap), y: sy, w, h: 18, flow: true, page: 'last', props: { label, kind: label.includes('ختم') ? 'stamp' : 'line' } })));
  els.push(...ftr());
  return finish(kind, m.title, m.id, kind, { id: 'A4', w: 210, h: 297, orientation: 'portrait' }, els);
}
function receipt() {
  const els = hdr('إيصال قبض').filter(e => !['رقم المستند'].includes(e.name));
  els.forEach(e => { if (e.name === 'اسم العميل' || e.name === 'هاتف العميل' || e.name === 'التاريخ' || e.name === 'شريط البيانات' || e.name === 'حد الشريط') e.visible = false; });
  els.push(newElement('text', { name: 'نص الإيصال', x: 10, y: 57, w: 190, h: 40, props: { text: 'استلمنا من السيد / {customer.name}\nمبلغاً وقدره: {pay.amount}  ({pay.words})\nبتاريخ: {pay.date}      طريقة الدفع: {pay.method}\nعن فاتورة بإجمالي {money.net} — المتبقي بعد هذه الدفعة: {money.remaining}' }, style: { fs: 13, lh: 2, color: '@navy', bw: 0.3, bc: '@goldLight', pad: 3, br: 2, bg: '@bgLight' } }));
  els.push(newElement('signature', { name: 'توقيع المستلم', x: 150, y: 106, w: 50, h: 18, props: { label: 'توقيع المستلم', kind: 'line' } }), newElement('signature', { name: 'ختم المعرض', x: 90, y: 106, w: 50, h: 18, props: { label: 'ختم المعرض', kind: 'stamp' } }));
  els.push(newElement('line', { name: 'خط التذييل', x: 10, y: 130, w: 190, h: 0.5, page: 'last' }), newElement('field', { name: 'هاتف التذييل', x: 112, y: 133, w: 88, h: 6, page: 'last', props: { field: 'biz.phone', label: 'للتواصل: ' }, style: { fs: 9, color: '@navy', bold: true } }), newElement('field', { name: 'رسالة ختامية', x: 10, y: 133, w: 100, h: 6, page: 'last', props: { field: 'biz.footer', label: '' }, style: { fs: 8.5, color: '@goldDark', align: 'left' } }));
  return finish('receipt', 'إيصال قبض', 'tpl-receipt', 'receipt', { id: 'A5', w: 210, h: 148, orientation: 'landscape' }, els);
}
function roll(width) {
  const W = width, k = W === 80 ? 1 : 0.9, c = (name, f) => f;
  const els = [
    newElement('logo', { name: 'الشعار', x: (W - 18) / 2, y: 3, w: 18, h: 18 }),
    newElement('field', { name: 'اسم المعرض', x: 2, y: 22, w: W - 4, h: 8, props: { field: 'biz.name', label: '' }, style: { fs: 10 * k, bold: true, color: '@navy', align: 'center' } }),
    newElement('field', { name: 'هاتف المعرض', x: 2, y: 30, w: W - 4, h: 5, props: { field: 'biz.phone', label: '' }, style: { fs: 8, align: 'center' } }),
    newElement('line', { name: 'فاصل', x: 2, y: 36, w: W - 4, h: 0.3, style: { bg: '@text' } }),
    newElement('field', { name: 'اسم العميل', x: 2, y: 38, w: W - 4, h: 5, props: { field: 'customer.name', label: 'العميل: ' }, style: { fs: 8 } }),
    newElement('field', { name: 'التاريخ', x: 2, y: 43, w: W - 4, h: 5, props: { field: 'invoice.date', label: 'التاريخ: ' }, style: { fs: 8 } }),
    newElement('items', { name: 'الأصناف', x: 2, y: 50, w: W - 4, h: 60, flow: true, style: { fs: 7 }, props: { shrink: true, zebra: false, cols: [{ k: 'no', l: 'م', w: 6, v: false }, { k: 'cat', l: 'الصنف', w: 28, v: true }, { k: 'spec', l: 'التفاصيل', w: 40, v: true }, { k: 'size', l: 'المقاس', w: 14, v: false }, { k: 'qty', l: 'ك', w: 8, v: true }, { k: 'price', l: 'السعر', w: 12, v: false }, { k: 'total', l: 'الإجمالي', w: 24, v: true }] } }),
    newElement('totals', { name: 'الإجماليات', x: 2, y: 114, w: W - 4, h: 24, flow: true, style: { fs: 9 } }),
    newElement('field', { name: 'رسالة ختامية', x: 2, y: 140, w: W - 4, h: 5, flow: true, props: { field: 'biz.footer', label: '' }, style: { fs: 8, align: 'center' } }),
  ];
  return finish(`thermal${W}`, `فاتورة حرارية ${W}mm`, `tpl-thermal${W}`, 'sales', { id: W === 80 ? 'T80' : 'T58', w: W, h: 0, orientation: 'portrait', roll: true, ch: 200 }, els);
}
function finish(key, name, id, docType, paper, elements) {
  // rev/edited: انظر BUILTIN_REV
  elements.forEach((e, i) => { e.z = i + 1; });
  return { id, key, name, docType, builtin: true, rev: BUILTIN_REV, edited: false, v: 1, updatedAt: nowISO(), paper, theme: { ...DEFAULT_THEME }, bg: { has: false, visible: true, opacity: 0.45, printIt: false, x: 0, y: 0, w: paper.w, h: paper.h }, opts: { sizeUnit: 'cm', showEmpty: false }, calib: { dx: 0, dy: 0 }, elements };
}
export const builtinTemplates = () => [standard('quote'), standard('sales'), standard('contract'), standard('workorder'), receipt(), standard('delivery'), roll(80), roll(58)];

/* ---------- تحقق وتطبيع (للاستيراد والترقية) ---------- */
const num = (v, d, lo = -5000, hi = 5000) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
export function normalizeTemplate(t) {
  if (!t || typeof t !== 'object' || !Array.isArray(t.elements)) throw new Error('ملف القالب غير صالح');
  const p = t.paper || {}, paper = { id: String(p.id || 'custom'), w: num(p.w, 210, 20, 2000), h: p.roll ? 0 : num(p.h, 297, 20, 5000), orientation: p.orientation === 'landscape' ? 'landscape' : 'portrait', roll: !!p.roll, ch: num(p.ch, 200, 50, 2000) }; // ch: ارتفاع لوحة التصميم للرول
  const els = t.elements.filter(e => e && ELEMENT_TYPES.includes(e.type)).map((e, i) => {
    const base = newElement(e.type);
    return { ...base, id: String(e.id || base.id), name: String(e.name || base.name).slice(0, 60), x: num(e.x, 0), y: num(e.y, 0), w: Math.max(0.1, num(e.w, base.w, 0, 5000)), h: Math.max(0, num(e.h, base.h, 0, 5000)), z: num(e.z, i + 1), visible: e.visible !== false, page: ['all', 'first', 'last'].includes(e.page) ? e.page : 'all', flow: !!e.flow, grow: !!e.grow, style: { ...base.style, ...(e.style || {}) }, props: { ...base.props, ...(e.props || {}) } };
  });
  return { id: String(t.id || uid()), key: t.key || '', name: String(t.name || 'قالب').slice(0, 80), docType: DOC_TYPES.some(d => d[0] === t.docType) ? t.docType : 'sales', builtin: !!t.builtin, rev: num(t.rev, 1, 0, 1000), edited: !!t.edited, v: 1, updatedAt: t.updatedAt || nowISO(), paper, theme: { ...DEFAULT_THEME, ...(t.theme || {}) }, bg: { has: !!t.bg?.has, visible: t.bg?.visible !== false, opacity: num(t.bg?.opacity, 0.45, 0, 1), printIt: !!t.bg?.printIt, x: num(t.bg?.x, 0), y: num(t.bg?.y, 0), w: num(t.bg?.w, paper.w, 1, 5000), h: num(t.bg?.h, paper.h || 297, 1, 5000) }, opts: { sizeUnit: t.opts?.sizeUnit === 'm' ? 'm' : 'cm', showEmpty: !!t.opts?.showEmpty }, calib: { dx: num(t.calib?.dx, 0, -50, 50), dy: num(t.calib?.dy, 0, -50, 50) }, elements: els };
}

/* ---------- التخزين: القوالب منفصلة تماماً عن الفواتير والعملاء ---------- */
export async function getTemplates() {
  const saved = await getKV('settings', 'printTemplates', null), list = saved ? saved.map(normalizeTemplate) : [], fresh = builtinTemplates();
  let changed = false; list.forEach((t, i) => { const f = fresh.find(b => b.id === t.id); if (f && t.builtin && !t.edited && t.rev < BUILTIN_REV) { list[i] = f; changed = true; } });
  const have = new Set(list.map(t => t.id)), add = fresh.filter(b => !have.has(b.id));
  if (!saved || add.length || changed) { list.push(...add); await setKV('settings', 'printTemplates', list); }
  return list;
}
export async function getTemplate(id) { return (await getTemplates()).find(t => t.id === id) || null; }
export async function saveTemplate(t, markEdited = true) {
  const list = await getTemplates(), n = normalizeTemplate({ ...t, updatedAt: nowISO(), edited: t.builtin ? markEdited : false }), i = list.findIndex(x => x.id === n.id);
  if (i >= 0) list[i] = n; else list.push(n); await setKV('settings', 'printTemplates', list); return n;
}
export async function deleteTemplate(id) {
  const list = await getTemplates(), t = list.find(x => x.id === id); if (!t) return; if (t.builtin) throw new Error('القوالب الأصلية لا تُحذف (يمكن استعادتها أو نسخها)');
  await setKV('settings', 'printTemplates', list.filter(x => x.id !== id)); await setBg(id, null);
}
export async function duplicateTemplate(id, name) {
  const t = await getTemplate(id); if (!t) throw new Error('القالب غير موجود');
  const c = structuredClone(t); c.id = uid(); c.builtin = false; c.key = ''; c.name = name || `${t.name} (نسخة)`; c.elements.forEach(e => { e.id = uid(); });
  const saved = await saveTemplate(c); const bg = await getBg(id); if (bg) await setBg(saved.id, bg); return saved;
}
export async function restoreBuiltin(id) {
  const orig = builtinTemplates().find(b => b.id === id); if (!orig) throw new Error('ليس قالباً أصلياً'); await saveTemplate(orig, false); await setBg(id, null); return orig;
}
export const getBg = id => getKV('settings', 'printBg:' + id, null);
export const setBg = (id, dataUrl) => setKV('settings', 'printBg:' + id, dataUrl || null);
export async function exportTemplateJSON(id) { const t = await getTemplate(id); return JSON.stringify({ kind: 'print-template', version: 1, template: t, bgData: await getBg(id) }); }
export async function importTemplateJSON(text) {
  let o; try { o = JSON.parse(text); } catch { throw new Error('الملف ليس JSON صالحاً'); }
  if (o.kind !== 'print-template' || !o.template) throw new Error('هذا الملف ليس قالب طباعة');
  const t = normalizeTemplate(o.template); t.id = uid(); t.builtin = false; t.key = ''; t.name = t.name + ' (مستورد)'; t.elements.forEach(e => { e.id = uid(); });
  const saved = await saveTemplate(t); if (typeof o.bgData === 'string' && o.bgData.startsWith('data:image/')) await setBg(saved.id, o.bgData); return saved;
}
