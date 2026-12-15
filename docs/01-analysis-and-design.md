# المرحلة 1 — تحليل المتطلبات وتصميم قاعدة البيانات وخريطة الشاشات
نظام معرض و ورشة أولاد الحاج حمادة نافع وزيري

المرجع: `SKILL.md` + `Prompt_نظام_إدارة_معرض_الأثاث.md` (قُرئا بالكامل). عند أي تعارض يُرجع لصاحب المشروع.

## 1) ملخص التحليل

**طبيعة النظام:** تطبيق Static Client-side يعمل محلياً: HTML5 + CSS3 + Vanilla JS (ES Modules) + IndexedDB. لا Backend ولا SQL ولا Node/Express ولا أطر عمل ولا Build ولا إنترنت.

**قيود ملزمة:**
- RTL عربي، A4 رأسي، ألوان مستخرجة من الشعار بطلب صاحب المشروع: كحلي `#0B2A4A` وذهبي `#D2A93E` وعاجي `#F8F4EA` وأبيض (استُبدلت القيم الأولى `#202D35`/`#D6B46A`/`#F5F1E8`)، أيقونات SVG مخصصة، `logo.webp` هو الصورة الوحيدة المسموحة.
- LocalStorage لتفضيلات الواجهة فقط (حالة Sidebar). كل بيانات المال في IndexedDB.
- المبالغ أعداد صحيحة بالقروش (100 قرش = 1 جنيه). المقاسات بالسنتيمتر فقط.
- حذف من الفاتورة المطبوعة: «للأثاث المنزلي والتفصيل حسب الطلب»، «فاتورة تعاقد وأمر تصنيع»، «نسخة العميل…»، `INV-00001`، «إجمالي المنتجات»، «الخصم»، «المبلغ بالحروف».
- نص شرط الأسعار يُخزَّن حرفياً في الإعدادات ويُعرض كما هو.
- الدفعات سجل حركات: مخفي بالكامل بلا دفعات، يُضاف صف لكل دفعة، لا تعديل ولا حذف، والإلغاء بقيد عكسي.

**قرارات تصميم:**
1. خدمة محاسبية واحدة (`domain/accounting.js`) هي المصدر الوحيد لكل المعادلات؛ لا حساب في الواجهات.
2. `إجمالي المدفوع` و`المتبقي` و`الرصيد الدائن` تُحسب دائماً من الدفعات الفعّالة ولا تُخزَّن كأرقام قابلة للتعديل.
3. منع تكرار الدفعة بمعرّف عملية `opId` فريد (فهرس unique) داخل معاملة IndexedDB + تعطيل الزر أثناء المعالجة.
4. كل كتابة مالية = معاملة `readwrite` واحدة تشمل الحركة + الخزينة + سجل التدقيق؛ الفشل يلغي الكل.
5. نصوص المستخدم تُعرض بـ `textContent` فقط.
6. `versionchange` يغلق الاتصال القديم بأمان؛ الترقية عبر migrations مرقمة.

## 2) نقاط غير محسومة (موثّقة ولن تُفترض)

| # | البند | الوضع المؤقت حتى القرار |
|---|-------|--------------------------|
| 1 | الأقساط (مطلوبة/قابلة للتفعيل) | المخزن `installments` موجود، والميزة معطّلة افتراضياً بمفتاح في الإعدادات |
| 2 | طرق الدفع | نقدي، تحويل، أخرى — قابلة للتهيئة من الإعدادات |
| 3 | الخزائن | خزينة افتراضية «الخزينة الرئيسية» قابلة للإضافة؛ التحويلات بين الخزائن مؤجلة لحين الاعتماد |
| 4 | أدوار المستخدمين المحلية | أسماء وأدوار واجهة فقط (عرض/إضافة/تعديل/إلغاء)، دون ادعاء حماية |
| 5 | إظهار رقم الفاتورة / موعد التسليم / التوقيعات / العنوان | مخفية، وخيارات تفعيل في إعدادات الطباعة |
| 6 | ملف `logo.webp` | غير مرفق؛ سيظهر مكان احتياطي واضح حتى تزويدي به |
| 7 | الضرائب والخصومات | غير مضافة (ممنوعة دون موافقة) |
| 8 | مقاسات مشتملات النوم (دولاب، سرير…) | حقول مقاس بالسم لكل مشتمل، اختيارية، دون حدود إلا أن تُحدَّد |
| 9 | التسويات والمرتجعات | تُنفَّذ كقيود موثقة فقط؛ قواعدها الدقيقة تحتاج اعتماداً |

## 3) تصميم قاعدة البيانات (IndexedDB — `elwaziri-workshop-db`)

كل سجل يحمل: `id` (UUID)، `createdAt`، `updatedAt` (ISO)، و`createdBy` حيث يلزم. المبالغ `*Piastres` أعداد صحيحة.

| المخزن | الحقول الأساسية | الفهارس |
|--------|------------------|---------|
| `customers` | name, phone, address?, openingBalancePiastres, openingBalanceDate, openingBalanceReason, notes | name, phone |
| `invoices` | customerId, invoiceDate, expectedDeliveryDate?, status (`draft`/`active`/`cancelled`), netContractPiastres, cancelReason?, cancelledAt? | customerId, invoiceDate, status |
| `invoiceItems` | invoiceId, lineNo, category, specs{}, sizeCm?, qty, unitPricePiastres, totalPiastres, notes | invoiceId |
| `payments` | opId, invoiceId (أو null = غير مخصصة), customerId, amountPiastres (>0), paidAt, method, treasuryId, receiptNo?, notes?, status (`active`/`reversed`), reversedAt?, reverseReason?, reversalOf? | opId (unique), invoiceId, customerId, paidAt |
| `installments` | invoiceId, dueDate, amountPiastres, status | invoiceId, dueDate |
| `treasuries` | name, openingBalancePiastres, isActive | — |
| `cashTransactions` | treasuryId, type (`receipt`/`expense`/`income`/`reversal`), refType, refId, amountPiastres، الإشارة بالنوع، date | treasuryId, date, refId |
| `expenses` | date, category, amountPiastres, treasuryId, notes, status, reverseReason? | date |
| `otherIncome` | date, source, amountPiastres, treasuryId, notes, status | date |
| `settlements` | customerId, invoiceId?, amountPiastres, direction, reason, date | customerId |
| `settings` | key/value: بيانات المعرض، شرط الأسعار، الاستايلات والخيارات، طرق الدفع، قالب الطباعة، فترة التذكير، مفاتيح الميزات | key |
| `auditLogs` | at, user, action, refType, refId, reason?, details | at, refType+refId |
| `printSnapshots` | invoiceId, printedAt, version, snapshot{بنود، دفعات، مجاميع وقت الطباعة} (لا يُعدَّل) | invoiceId, printedAt |
| `files` | key (مثل logo)، blob/mime، name | key |
| `metadata` | schemaVersion، appVersion، lastExportAt، counters (سندات القبض) | key |

**بنية `specs` حسب القسم:** نوم/أطفال: `{style, wardrobeType, includes:{wardrobe, bed{type}, dresser, commode{count}, bench, chair, hanger, chaise}}` (أطفال: سريران إلزاميان بنوع لكل سرير). مطبخ `{doors:1..100}`. ركنية `{sizeCm}`. مكتبة شاشة `120..250`. جزامة `50..150`. انتريه `{sofas:1..2, chairs:1..2, table:1}`. سفرة `{chairs:2..10}`. دنسوار `{sizeCm:200..500}`. نيش `{doors:1..4}`. استثنائي `{name, description, size, notes}` بعدة بنود.

**معادلات الخدمة المركزية:**
- `netContract = Σ items.totalPiastres` لبنود الفاتورة (بلا ضريبة/خصم).
- `paid = Σ payments(status=active, invoiceId)`.
- `remaining = max(netContract − paid, 0)`، و`credit = max(paid − netContract, 0)` يُعرض صراحةً.
- رصيد العميل = الافتتاحي + Σ الفواتير الفعّالة − Σ الدفعات الفعّالة ± التسويات.
- كشف الحساب مرتب زمنياً: مدين/دائن/رصيد بعد كل حركة.

**الحوكمة:** لا `delete` على مخازن المال؛ الإلغاء يغيّر `status` ويُنشئ قيداً عكسياً في `cashTransactions` مع سبب وسجل تدقيق. إعادة الطباعة تُنشئ `printSnapshot` جديداً ولا تلمس القديم.

## 4) تقسيم الشاشات (مسارات hash)

| القسم | الشاشات |
|-------|---------|
| الرئيسية `#/` | مؤشرات حقيقية من القاعدة أو حالة فارغة |
| الفواتير | جديدة `#/invoices/new` (اختيار قسم ← حقوله فقط ← معاينة ← حفظ)، الكل `#/invoices`، الاستثنائية `#/invoices/exceptional`، تحرير/عرض فاتورة وتسجيل دفعة وطباعة |
| العملاء | القائمة، إضافة/تعديل، ملف العميل وكشف حسابه |
| الحسابات | الملخص، المديونيات، الأقساط، سندات القبض، التسويات |
| الخزينة | الأرصدة، المقبوضات، المصروفات، الإيرادات |
| التقارير | مبيعات، تحصيلات، أرصدة عملاء، متأخرات، مصروفات، حركة خزينة، أرباح (فقط عند وجود تكاليف) — كلها بتصفية تاريخ/عميل/حالة |
| الإعدادات | بيانات المعرض، الأقسام والاستايلات، قوالب الطباعة (شرط الأسعار)، المستخدمون المحليون، **النسخ الاحتياطي والاستعادة**، التخزين |

Sidebar يمين، قابلة للطي مع Tooltip، قوائم فرعية، Drawer على الشاشات الضيقة، وحالتها في LocalStorage.

## 5) خطة المراحل وبوابات القبول

| # | المرحلة | بوابة القبول |
|---|---------|--------------|
| 1 | هذه الوثيقة | اعتمادها ✔ |
| 2 | الهيكل والألوان وRTL وأيقونات SVG | لا أخطاء Console، RTL سليم |
| 3 | Sidebar والتنقل | كل رابط يعمل، الطي والتذكّر |
| 4 | قاعدة البيانات والخدمات المحاسبية + اختبارات | اختبارات المعادلات والقروش والتكرار تنجح |
| 5 | العملاء | إضافة/تعديل/بحث فعلي |
| 6 | منشئ الفاتورة (10 أقسام + البند اليدوي) | حدود المقاسات والأعداد، إظهار الحقول المطلوبة فقط |
| 7 | قالب A4 والطباعة | PDF سليم، لا قص، لا عبارات محذوفة |
| 8 | سجل الدفعات وكشوف الحساب | كل بنود «اختبار الدفعات» |
| 9 | الخزينة والمصروفات والإيرادات والتقارير | تطابق الأرقام مع السجلات |
| 10 | النسخ الاحتياطي والاستعادة والتدقيق | استعادة ذرية، رفض الملف التالف، تذكير 7 أيام |
| 11 | اختبارات شاملة وتجهيز Static/PWA + README | قائمة التحقق §12 في SKILL.md بالكامل |

بعد كل مرحلة: ملفات منشأة، طريقة التشغيل والاختبار، وما لم يُنجز بعد.

## 6) تشغيل المشروع (سيُوثَّق في README)
فتح عبر خادم ملفات ثابت محلي (يخدم الملفات فقط) لدعم ES Modules وService Worker على `localhost`. فتح `file://` لا يدعم كل خصائص PWA. المتصفح المستهدف: Chrome/Edge الحديثان على Windows.
