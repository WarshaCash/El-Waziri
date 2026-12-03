// مقاسات الورق وتعريفات الطابعات وإعداداتها الافتراضية. تُحفظ في مخزن الإعدادات (ضمن النسخ الاحتياطي).
import { getKV, setKV } from './db/store.js';
import { uid } from '../core/formatters.js';

export const BUILTIN_PAPERS = [
  { id: 'A4', name: 'A4', w: 210, h: 297 }, { id: 'A5', name: 'A5', w: 148, h: 210 }, { id: 'A6', name: 'A6', w: 105, h: 148 },
  { id: 'Letter', name: 'Letter', w: 215.9, h: 279.4 }, { id: 'Legal', name: 'Legal', w: 215.9, h: 355.6 },
  { id: 'T80', name: 'حراري 80mm (رول)', w: 80, h: 0, roll: true }, { id: 'T58', name: 'حراري 58mm (رول)', w: 58, h: 0, roll: true },
];
export const PRINTER_TYPES = [['laser', 'Laser Printer'], ['inkjet', 'Inkjet Printer'], ['dotmatrix', 'Dot Matrix Printer'], ['thermal80', 'Thermal Printer 80mm'], ['thermal58', 'Thermal Printer 58mm']];
export const FEEDS = [['sheet', 'ورق مفرد'], ['continuous', 'ورق متصل'], ['roll', 'رول حراري'], ['manual', 'تغذية يدوية']];
export const DOC_TYPES = [['quote', 'عرض سعر'], ['sales', 'فاتورة مبيعات'], ['contract', 'عقد اتفاق / تصنيع'], ['workorder', 'أمر شغل'], ['receipt', 'إيصال قبض'], ['delivery', 'إذن تسليم وتركيب']];
export const docTypeName = id => (DOC_TYPES.find(d => d[0] === id) || [0, id])[1];

export const newProfile = (o = {}) => ({ id: uid(), name: 'طابعة جديدة', type: 'laser', paperId: 'A4', orientation: 'portrait', feed: 'sheet', copies: 1, margins: { top: 0, right: 0, bottom: 0, left: 0 }, fontScale: 100, calib: {}, escpos: { cutter: false, drawer: false }, ...o });
const DEFAULT_PROFILES = () => [
  newProfile({ id: 'pr-laser', name: 'ليزر A4', type: 'laser' }),
  newProfile({ id: 'pr-inkjet', name: 'انكجت A4', type: 'inkjet' }),
  newProfile({ id: 'pr-dot', name: 'نقطية (دوت ماتريكس) A4', type: 'dotmatrix', feed: 'continuous' }),
  newProfile({ id: 'pr-t80', name: 'حرارية 80mm', type: 'thermal80', paperId: 'T80', feed: 'roll' }),
  newProfile({ id: 'pr-t58', name: 'حرارية 58mm', type: 'thermal58', paperId: 'T58', feed: 'roll' }),
];
export async function getPapers() { return [...BUILTIN_PAPERS, ...(await getKV('settings', 'printPapers', []))]; }
export const saveCustomPapers = list => setKV('settings', 'printPapers', list);
export async function getProfiles() { const l = await getKV('settings', 'printProfiles', null); if (l) return l; const d = DEFAULT_PROFILES(); await setKV('settings', 'printProfiles', d); return d; }
export const saveProfiles = list => setKV('settings', 'printProfiles', list);
/** { [docType]: { templateId, profileId } } */
export const getPrintDefaults = () => getKV('settings', 'printDefaults', {});
export const savePrintDefaults = d => setKV('settings', 'printDefaults', d);
/** أبعاد الورق بعد الاتجاه. الرول: الارتفاع 0 = تلقائي حسب المحتوى */
export function paperSize(paper, orientation = 'portrait') {
  const w = paper.w, h = paper.h; if (paper.roll || !h) return { w, h: 0, roll: true };
  return orientation === 'landscape' ? { w: Math.max(w, h), h: Math.min(w, h), roll: false } : { w: Math.min(w, h), h: Math.max(w, h), roll: false };
}
/** معايرة الطابعة لمقاس ورق محدد: إزاحة X/Y بالمليمتر + معامل قياس % (100 = بلا تغيير) */
export const getCalib = (profile, paperId) => ({ dx: 0, dy: 0, sx: 100, sy: 100, ...(profile?.calib?.[paperId] || {}) });
