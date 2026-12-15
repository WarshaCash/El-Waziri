import { getKV } from '../../infrastructure/db/store.js';

/** تصميم الترويسة والتذييل في الفاتورة وقالب الورق الفارغ (قابل للتعديل من الإعدادات). */
export const DEFAULT_DESIGN = {
  name: 'معرض و ورشة أولاد الحاج حمادة نافع وزيري',
  sub: 'للأثاث المنزلي',
  tag: 'جودة .. أناقة .. تصاميم عصرية',
  navy: '#0B2540',
  gold: '#D2A93E',
  logo: '', // فارغ = الشعار الافتراضي assets/logo.webp
  signLabel: 'إمضاء العميل',
  admin: 'محمد حمادة نافع',
  phone: '01114010151',
  icons: { call: true, whatsapp: true, cash: true, instapay: true },
  wm: { on: true, opacity: 10, size: 70 }, // العلامة المائية: تفعيل، شفافية %، حجم % من عرض منطقة الجدول
};

export const ICON_LABELS = [['call', 'اتصال'], ['whatsapp', 'واتساب'], ['cash', 'فودافون كاش'], ['instapay', 'إنستاباي']];
export const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v);

export async function getDesign() {
  const saved = await getKV('settings', 'sheetDesign', {});
  const design = { ...DEFAULT_DESIGN, ...saved };
  design.icons = { ...DEFAULT_DESIGN.icons, ...(saved.icons || {}) };
  design.wm = { ...DEFAULT_DESIGN.wm, ...(saved.wm || {}) };
  if (!isHex(design.navy)) design.navy = DEFAULT_DESIGN.navy;
  if (!isHex(design.gold)) design.gold = DEFAULT_DESIGN.gold;
  return design;
}
