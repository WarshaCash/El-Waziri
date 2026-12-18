import { el } from '../../core/dom.js';
import { loadAll, custData, balText, openPalette, openCollect, isSettled } from '../quickAccess/quick.js';
import { icon } from '../../ui/ui.js';
import { openDeleteInvoice } from '../invoices/invoiceDelete.js';
import { navigate } from '../../shell/router.js';
import { carpentersPanel } from '../expenses/carpentersPanel.js';
import { invoiceTotals } from '../../domain/accounting.js';
import { formatEGP, formatDate, formatDateShort } from '../../core/formatters.js';
import { foldHead, bindFold } from '../../ui/fold.js';
import { emptyState } from '../../ui/emptyState.js';

/** جدول بسيط. opts: mini = شكل مدمج (بطاقة صغيرة على الهاتف)، cls = صنف لكل عمود، hrefs = رابط يفتحه الضغط على الصف. empty نص أو عقدة (حالة فارغة). */
const tbl = (heads, rows, empty, opts = {}) => {
  if (!rows.length) return empty instanceof Node ? empty : el('div', { className: 'empty', textContent: empty });
  const { mini = false, cls = [], hrefs = [] } = opts;
  const cell = (c, i) => { const td = c instanceof Node ? el('td', {}, c) : el('td', { textContent: String(c) }); if (cls[i]) td.className = cls[i]; return td; };
  const body = rows.map((r, n) => {
    const tr = el('tr', {}, ...r.map(cell));
    if (hrefs[n]) { tr.className = 'row-link'; tr.onclick = (e) => { if (!e.target.closest('a,button')) location.hash = hrefs[n]; }; }
    return tr;
  });
  return el('table', mini ? { className: 'tbl-mini no-rt' } : {}, el('thead', {}, el('tr', {}, ...heads.map(h => el('th', { textContent: h })))), el('tbody', {}, ...body));
};
const kpi = (t, n, cls = '') => el('div', { className: ('card kpi ' + cls).trim() }, el('span', { textContent: t }), el('b', { textContent: n }));
const link = (href, t, cls = '') => el('a', { className: cls, href, textContent: t });
const btn = (t, f, cls = 'btn sm') => el('button', { className: cls, type: 'button', textContent: t, onclick: f });
const hero = mode => el('button', { className: 'hero-search', type: 'button', onclick: () => openPalette(mode) }, icon('M21 21l-4.3-4.3M10.5 18a7.5 7.5 0 110-15 7.5 7.5 0 010 15z'), el('span', { textContent: 'ابحث عن عميل بالاسم أو رقم الهاتف…' }));
/** بطاقة قابلة للطي في الرئيسية: summary يظهر بجانب العنوان وهي مطويّة. */
function foldCard(title, key, summary, ...content) {
  const head = foldHead(title);
  const card = el('div', { className: 'card' }, head, ...content);
  bindFold(card, head, key).setSummary(summary);
  return card;
}
const chipFor = rem => el('span', { className: 'chip ' + (rem > 0 ? 'due' : 'ok'), textContent: rem > 0 ? `متبقي ${formatEGP(rem)}` : 'مسددة' });

/** أيقونات بلاطات الرئيسية (فاتورة جديدة، تحصيل دفعة، العملاء، المصروفات، الخزينة) تظهر كلها على الحاسوب والجوال. */
const TILE_ICONS = {
  invoice: 'M6 3h9l4 4v14H6zM14 3v5h5M12 11v6M9 14h6',
  collect: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM6 10v4M18 10v4',
  customers: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  expenses: 'M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 016 0v2',
  treasury: 'M3 9l1-5h16l1 5M5 9v11h14V9M10 14h4',
};

export async function renderDashboard(v) {
  const d = await loadAll(), rows = d.c.map(c => ({ c, ...custData(d, c) })), due = rows.filter(r => r.balance > 0).sort((a, b) => b.balance - a.balance);
  const paidTotal = d.p.filter(p => p.status === 'active').reduce((s, p) => s + p.amountPiastres, 0);
    const tile = (t, href, f, path, act = false) => el('a', { className: 'tile' + (act ? ' act' : ''), href: href || '#', onclick: f ? e => { e.preventDefault(); f(); } : null }, icon(path), el('b', { textContent: t }));
  const cname = Object.fromEntries(d.c.map(c => [c.id, c.name])), latest = [...d.i].sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate) || b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
  const dueTotal = due.reduce((s, r) => s + r.balance, 0), topDue = due.slice(0, 6);
  const debtsSummary = due.length ? `${due.length} عميل · ${formatEGP(dueTotal)}` : 'لا توجد مديونيات';
  const latestSummary = latest.length ? `${d.i.length} فاتورة · آخرها ${formatEGP(latest[0].netContractPiastres)}` : 'لا توجد فواتير';
  const noInvoices = emptyState({ title: 'لا توجد فواتير بعد', text: 'ابدأ بإنشاء أول فاتورة لعميلك.', action: 'أنشئ أول فاتورة', href: '#/invoices/new' });
  const noDebts = d.c.length ? 'لا توجد مديونيات — كل العملاء مسدَّدون.' : emptyState({ title: 'لا يوجد عملاء بعد', text: 'أضف عميلك الأول لتسجّل فواتيره ودفعاته.', action: 'أضف أول عميل', href: '#/customers' });
  v.append(
    el('div', { className: 'tiles' }, tile('فاتورة جديدة', '#/invoices/new', null, TILE_ICONS.invoice, true), tile('تحصيل دفعة', null, () => openPalette('collect'), TILE_ICONS.collect, true), tile('العملاء', '#/customers', null, TILE_ICONS.customers), tile('المصروفات', '#/expenses', null, TILE_ICONS.expenses), tile('الخزينة', '#/treasury', null, TILE_ICONS.treasury)),
    el('div', { className: 'grid kpis' }, kpi('إجمالي المستحق على العملاء', formatEGP(dueTotal), 'hero'), kpi('إجمالي المدفوع من العملاء', formatEGP(paidTotal)), kpi('العملاء', String(d.c.length)), kpi('الفواتير', String(d.i.length))),
    el('div', { className: 'cols2 with-cp' },
      foldCard('أعلى المديونيات', 'topDebts', debtsSummary, tbl(['العميل', 'المستحق', ''], topDue.map(r => [link(`#/customer?id=${r.c.id}`, r.c.name), formatEGP(r.balance), btn('تحصيل', () => openCollect(r.c.id), 'btn sm ghost')]), noDebts, { mini: true, cls: ['c-name', 'c-amt', 'c-act'], hrefs: topDue.map(r => `#/customer?id=${r.c.id}`) })),
      foldCard('آخر الفواتير', 'latestInvoices', latestSummary, tbl(['التاريخ', 'العميل', 'الإجمالي', ''], latest.map(i => [formatDateShort(i.invoiceDate), cname[i.customerId] || '—', formatEGP(i.netContractPiastres), link(`#/invoice?id=${i.id}`, 'فتح', 'btn sm ghost')]), noInvoices, { mini: true, cls: ['c-date', 'c-name', 'c-amt', 'c-act'], hrefs: latest.map(i => `#/invoice?id=${i.id}`) })),
      await carpentersPanel({ foldKey: 'carpentersHome' })));
}

/** ملف العميل: كل ما يخصه في صفحة واحدة. */
export async function renderProfile(v, params) {
  const d = await loadAll(), c = d.c.find(x => x.id === params.get('id')); if (!c) throw new Error('العميل غير موجود');
  const { inv, pay, balance } = custData(d, c), act = inv.filter(i => i.status === 'active'), pays = pay.filter(p => p.status === 'active');
  const net = act.reduce((s, i) => s + i.netContractPiastres, 0), paid = pays.reduce((s, p) => s + p.amountPiastres, 0);
  const sorted = [...inv].sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate));
  v.append(el('div', { className: 'card inv-bar' }, el('div', { className: 'inv-info' }, el('h2', { className: 'pname', textContent: c.name }), el('span', { className: 'pal-sub', textContent: c.phone || '' }), el('span', { className: 'chip ' + (balance > 0 ? 'due' : 'ok'), textContent: balText(balance) }), ...(isSettled(d, c) ? [link('#/archive', 'في الأرشيف', 'chip')] : [])),
      el('div', { className: 'actions' }, btn('تحصيل دفعة', () => openCollect(c.id), 'btn'), link(`#/invoices/new?customer=${c.id}`, 'فاتورة جديدة', 'btn'), link(`#/statement?id=${c.id}`, 'كشف الحساب', 'btn light'), link(`#/customers?edit=${c.id}`, 'تعديل البيانات', 'btn light'))),
    el('div', { className: 'grid' }, kpi('إجمالي التعاقدات', formatEGP(net)), kpi('إجمالي المدفوع', formatEGP(paid)), kpi('الرصيد', balance >= 0 ? formatEGP(balance) : `دائن ${formatEGP(-balance)}`), kpi('عدد الفواتير', String(inv.length))),
    el('div', { className: 'card' }, el('h3', { textContent: 'الفواتير' }), tbl(['التاريخ', 'الإجمالي', 'المدفوع', 'الحالة', ''], sorted.map(i => { const t = invoiceTotals(d.by[i.id] || [], pay.filter(p => p.invoiceId === i.id), i);
      return [formatDate(i.invoiceDate), formatEGP(t.net), formatEGP(t.paid), chipFor(t.remaining), el('div', { className: 'acts' }, link(`#/invoice?id=${i.id}`, 'فتح', 'btn sm'), link(`#/invoice/edit?id=${i.id}`, 'تعديل', 'btn sm light'), btn('حذف', () => openDeleteInvoice(i, c.name, t, navigate), 'btn sm danger'))]; }), 'لا توجد فواتير.')),
    el('div', { className: 'card' }, el('h3', { textContent: 'آخر الدفعات' }), tbl(['التاريخ', 'المبلغ', 'الطريقة', 'على'], [...pays].sort((a, b) => b.paidAt.localeCompare(a.paidAt)).slice(0, 10).map(p => [formatDate(p.paidAt), formatEGP(p.amountPiastres), p.method, p.invoiceId ? link(`#/invoice?id=${p.invoiceId}`, 'فاتورة') : 'حساب العميل']), 'لا توجد دفعات.')));
}

/** شاشة التحصيل: بحث ثم مربع التحصيل. الروابط القديمة ?customer= تفتح المربع مباشرة. */
export async function renderCollectPage(v, params) {
  const d = await loadAll(), due = d.c.map(c => ({ c, ...custData(d, c) })).filter(r => r.balance > 0).sort((a, b) => b.balance - a.balance);
  v.append(hero('collect'), el('div', { className: 'card' }, el('h3', { textContent: 'العملاء المستحق عليهم' }), tbl(['العميل', 'الهاتف', 'المستحق', ''], due.map(r => [link(`#/customer?id=${r.c.id}`, r.c.name), r.c.phone || '—', formatEGP(r.balance), btn('تحصيل', () => openCollect(r.c.id), 'btn sm ghost')]), 'لا توجد مديونيات.')));
  if (params.get('customer')) { history.replaceState(null, '', '#/collect'); openCollect(params.get('customer'), params.get('invoice')); }
}
