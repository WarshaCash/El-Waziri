# معمارية النظام وقواعد الكود النظيف

الهدف: نظام يكبر (أقسام جديدة، شاشات جديدة، قوالب طباعة، كيانات بيانات جديدة) دون أن يتحول إلى كود متشابك.
القيود الأصلية باقية: HTML + CSS + JavaScript عادي + IndexedDB، بلا خادم ولا أطر عمل، ويعمل بفتح `index.html` مباشرة.

## 1) الخريطة

```
js/
├── app.js                       نقطة البدء فقط (≈15 سطراً): تسجّل الميزات وتشغّل الإطار
├── shell/                       الإطار العام
│   ├── registry.js              سجل الميزات  ← الملف الوحيد الذي يُعدَّل عند إضافة ميزة
│   ├── router.js                التوجيه + بناء القائمة الجانبية من أوصاف الميزات
│   ├── chrome.js                طي القائمة والبحث السريع    backupReminder.js  تنبيه النسخ
├── features/                    كل مجلد = ميزة كاملة بشاشاتها، ويحوي feature.js (وصفها)
│   ├── invoices/  (editor/ = وحدات شاشة الفاتورة: العميل، البند، الجدول، التحقق)
│   ├── customers/  finance/  catalog/  printing/  archive/  settings/ (sections/)  quickAccess/
├── ui/                          عناصر واجهة مشتركة بلا منطق عمل
├── infrastructure/              التعامل مع العالم الخارجي
│   ├── db/                      schema.js (المخطط والترحيلات) · connection.js · transaction.js · records.js · store.js
│   ├── repositories/            مستودع لكل مجال: customer · invoice · ledger · backup
│   └── backup.js  pdf.js  printerStore.js  catalogStore.js
├── domain/                      قواعد العمل النقية: المحاسبة، الأقسام وأنواعها وقواعد التحقق، التخطيط
└── core/                        أدوات صغيرة عامة: dom، تنسيقات، تحقق نصوص، zip، qr، تفقيط
```

## 2) الطبقات (الاعتماد في اتجاه واحد فقط)

| الطبقة | يحق لها الاستيراد من |
|--------|----------------------|
| `core` | `core` فقط |
| `domain` | `core`, `domain` — **نقية: لا `document` ولا `indexedDB`** |
| `infrastructure` | `core`, `domain`, `infrastructure` |
| `ui` | `core`, `ui` |
| `features` | كل ما سبق + `shell/router.js` للتنقل (والميزات لا تستورد من بعضها إلا بارتباط مسجَّل عمداً) |
| `shell` / `app.js` | الكل |

القاعدة تُفحص آلياً: `node tests/architecture.mjs` (يفشل عند أي استيراد معكوس أو دائري أو ارتباط جديد بين ميزتين،
أو عند زيادة الأسطر الطويلة عن خط الأساس — انظر §6).

## 3) كيف تُضاف الأشياء

### أ) قسم جديد من نوع موجود (مثلاً «مكتب» بعدد الأدراج)
لا كود إطلاقاً: من شاشة **الأقسام والاستايلات** أضف قسماً بنوع «عدد» أو «مقاس» أو «نص ثابت» أو «مشتملات».
نوع «عدد» فيه خيار **إدخال العدد بالكتابة** (حقل يُكتب فيه الرقم بدل أزرار الاختيار)، وهو الافتراضي لعدد كراسي السفرة.

### ب) نوع قسم جديد كلياً (مثلاً «ركنة L أو U»)
1. **قاعدة التحقق ووصفه** `domain/catalog/kinds/cornerShapeKind.js` — النوع يصف نفسه فلا تُعدَّل أي جداول في الواجهة:
   ```js
   export const cornerShapeKind = {
     id: 'cornerShape',
     label: 'ركنة (L أو U)',                       // اسمه في شاشة الأقسام
     summary: (def) => 'شكل الركنة: L أو U',        // سطر «القواعد» في قائمة الأقسام
     createOrder: 6,                                // اختياري: يجعله قابلاً للإنشاء من شاشة الأقسام
     normalize(def, raw) {
       if (!['L', 'U'].includes(raw.shape)) throw new Error('اختر شكل الركنة');
       return { specs: { shape: raw.shape }, description: `ركنة ${raw.shape}`, sizeText: '' };
     },
   };
   ```
   وسجّله بسطر واحد في `domain/catalog/kinds/index.js`.
2. **حقول الإدخال في الفاتورة** `features/invoices/itemFields/cornerShapeFields.js` بصيغة `(def, scope) → read()`
   (انظر `entreeFields.js` مثالاً في 12 سطراً)، وسجّلها بسطر في `itemFields/index.js`.
3. **إعدادات النوع في نموذج الأقسام** (فقط إن كان له إعدادات): عنصر في `features/catalog/kindFormSections.js`
   `{ kinds, build(cur) → { node, sync?, apply(def, kind) } }`.
4. **اختبار** في `tests/tests.js`.

### ج) ميزة/شاشة جديدة (مثلاً «المخزون»)
1. `features/inventory/inventoryScreen.js` يصدّر `renderInventory(view, params)`.
2. `features/inventory/feature.js` يصف الميزة (لا يُعدَّل `router.js` ولا `app.js`):
   ```js
   export const inventoryFeature = {
     id: 'inventory',
     routes: [{ path: '/inventory', title: 'المخزون', render: renderInventory }],        // navPath اختياري لتمييز عنصر القائمة
     nav: [{ id: 'inventory', order: 55, label: 'المخزون', path: '/inventory', icon: '<مسار svg>', sub: [] }],
     navSub: [{ parent: 'settings', label: 'إعدادات المخزون', path: '/inventory/settings', order: 50 }],  // اختياري
     onStart: () => { /* اختياري: يُستدعى مرة عند فتح التطبيق */ },
   };
   ```
3. سطر في `shell/registry.js`. القواعد المالية تذهب إلى `domain/`، والحفظ إلى `infrastructure/`، والواجهة في الميزة.

### د) قسم جديد في شاشة الإعدادات
ملف في `features/settings/sections/` يصدّر `(ctx) → عقدة | مصفوفة عقد` (`ctx = { notice, session }`)،
وسطر في مصفوفة `SECTIONS` داخل `settings.js`. استعمل `settingsCard()` للشكل الموحد، و`notice` للرسائل.

### هـ) كيان بيانات جديد (مثلاً «الموردون»)
1. أضف المخزن وفهارسه في `infrastructure/db/schema.js` **وأضف ترحيلاً بنسخة جديدة** (`migrations[2]`) ورفع `DATABASE_VERSION`
   — الترحيلات تضيف فقط ولا تمسح بيانات المستخدم. المخزن يدخل تلقائياً في النسخ الاحتياطي والاستعادة (`STORE_NAMES`).
2. مستودع جديد `infrastructure/repositories/supplierRepository.js`. كل عملية كتابة تمر عبر `inTransaction(stores, work)`:
   تضمن الذرّية (كل شيء أو لا شيء) وإلغاء المعاملة عند أي خطأ. استعمل `stamp()` و`audit()` من `db/records.js`.
3. اختبار تكامل في `tests/repositories.test.js` (يعمل على قاعدة مؤقتة تُحذف بعد الانتهاء ولا تمس بيانات المستخدم).

## 4) قواعد الكتابة
- كل ملف له مسؤولية واحدة، واسمه يصفها. الدالة الواحدة تُقرأ في شاشة واحدة (≈30 سطراً)؛ أكبر من ذلك تُقسَّم.
- الأسطر ≤ 140 حرفاً. **ممنوع تعليق `//` في نهاية سطر فيه كود** (كان سبب خطأ حقيقي: ابتلع التعليق تعريف `holder`).
- أسماء الدوال والمتغيرات بالإنجليزية واضحة (لا `v` و`f` و`nc`)؛ نصوص المستخدم والتعليقات التي تشرح «لماذا» بالعربية.
- لا منطق عمل داخل الواجهة؛ لا حساب مالي إلا في `domain/accounting.js`؛ لا `indexedDB` خارج `infrastructure/db`.
- الشاشة الكبيرة تُبنى من وحدات صغيرة بعقود واضحة (انظر `invoices/editor/` و`catalog/` و`settings/sections/`) لا من closure واحد ضخم.
- نصوص المستخدم تُعرض بـ `textContent` فقط.
- المجمّع `build.py` يفهم: `import { a, b } from '...'` و`export const|function|class` و`export { a, b }` فقط
  (لا default ولا import ديناميكي ولا `as` ولا `export ... from`).

## 5) الاختبارات (شغّلها قبل كل تسليم)
```
python3 build.py                 # يولّد js/bundle.js
node tests/architecture.mjs      # الطبقات والدوائر وسقف الأسطر الطويلة (بلا أي حزم)
node tests/e2e.mjs               # متصفح حقيقي: الشاشات والتدفقات + اختبارات الوحدات والتكامل (يحتاج playwright)
```
أو `npm test` (انظر `package.json`). إن كان playwright مثبّتاً في مكان غير افتراضي: `PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs`.

| الملف | ماذا يغطي |
|-------|-----------|
| `tests/tests.js` | وحدات نقية: المحاسبة، التحقق، الأقسام، التخطيط، الطباعة، PDF، ZIP، QR |
| `tests/repositories.test.js` | تكامل طبقة البيانات على IndexedDB حقيقية: الدفعات، القيود العكسية، تعديل/حذف الفاتورة، حذف العميل، النسخ والاستعادة |
| `tests/e2e.mjs` | تدفقات المستخدم: القائمة، الإعدادات (نسخ/استعادة/هوامش)، الفاتورة (عميل/بنود/عربون/تعديل/استثنائية)، الأقسام |
| `tests/architecture.mjs` | قواعد الطبقات، الدوائر، نقاء `domain`، سقف الأسطر الطويلة |

اختبارات الوحدات والتكامل تعمل أيضاً بفتح `tests/tests.html` عبر `start.bat`.

## 6) سقف الدين الفني (Ratchet)
`tests/line-length-baseline.json` يسجّل لكل ملف قديم عدد أسطره الأطول من 140 حرفاً. القاعدة: **لا يزيد أبداً، والملف الجديد يبدأ بصفر.**
حين تنظّف ملفاً شغّل `node tests/architecture.mjs --update-baseline` ليُثبَّت التحسن فلا يرجع.

## 7) ديون فنية معروفة (مرتبة بالأولوية)
- ملفات ما زالت بأسطر طويلة جداً وتحتاج تقسيماً إلى وحدات صغيرة: `printing/designer.js` (≈120 سطراً طويلاً)، `printing/templates.js`،
  `printing/renderDoc.js`، `printing/printView.js`، `printing/printing.js`، `printing/printerAdmin.js`، `printing/templateAdmin.js`،
  ثم `finance/finance.js` و`finance/desk.js` و`quickAccess/quick.js` و`infrastructure/backup.js` و`invoices/sheet.js` و`archive/archive.js`.
  **قبل تقسيم أي منها أضف له اختبار تدفق في `e2e.mjs`** (مصمم القوالب بلا اختبار واجهة حالياً)، ثم قسّمه بنفس أسلوب `settings/sections/`.
- ارتباطات الميزات القائمة (مسجلة في `tests/architecture.mjs`): `invoices ↔ archive`، و`quickAccess` يُستعمل من عدة ميزات؛
  الحل المستقبلي نقل المشترك (ورقة الفاتورة `sheet.js` وفتح لوحة التحصيل) إلى طبقة أدنى.

## 8) التخزين على Google Sheets (المصدر الوحيد)
`infrastructure/sync/`: `journal.js` يلتقط كتابات `inTransaction` (وبالتالي `setKV`) مع الصورة السابقة لكل سجل،
`changeFeed.js` نقطة الربط الوحيدة مع قاعدة البيانات (طابور كتابة + تأكيد)، `cloudStore.js` يؤكّد الكتابة على الشيت أو يتراجع عنها
ويسحب التغييرات تفاضلياً، `syncState.js` يحفظ رقم نسخة كل سجل، `remoteClient.js` + `session.js` الاتصال والجلسة،
`cloudConfig.js` رابط الشيت (يضعه المبرمج). الشاشات والمستودعات لا تعرف بها. واجهة الدخول والمؤشرات في `shell/cloudSync.js`.
الهاتف: `shell/mobileNav.js` (التنقل السفلي)، `shell/responsiveTables.js` (جداول ← بطاقات وتصغير ورقة A4)، `css/mobile.css`.
التفاصيل والنشر: `docs/04-github-pages-and-google-sheets.md`.
