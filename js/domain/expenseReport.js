// تقرير مصروفات الشهر: ملف CSV (يفتح في Excel) وصفحة HTML جاهزة للطباعة A4. دوال نقية تُستعمل للطباعة والنسخ الاحتياطي معاً.
import { formatEGP, formatDate } from '../core/formatters.js';
import { monthBounds, monthLabel, summarizeExpenses, workshopName } from './expenses.js';

export const egp = (piastres) => (piastres / 100).toFixed(2);
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** CSV بترميز UTF-8 مع BOM ليقرأه Excel عربياً: الصفوف ثم إجمالي كل ورشة والإجمالي العام. */
export function expenseCsv(rows) {
  const sum = summarizeExpenses(rows);
  const table = [
    ['م', 'التاريخ', 'البند', 'خاص بـ', 'ملاحظات', 'المبلغ (جنيه)'],
    ...rows.map((e, i) => [i + 1, e.date, e.category, workshopName(e.workshop), e.notes || '', egp(e.amountPiastres)]),
    [],
    ...sum.byWorkshop.map((g) => ['', '', '', `إجمالي ${g.name}`, '', egp(g.total)]),
    ['', '', '', 'إجمالي المصروفات', '', egp(sum.total)],
  ];
  return '\ufeff' + table.map((r) => r.map(csvCell).join(',')).join('\r\n');
}

const STYLE = `
@page{size:A4 portrait;margin:0}
*{box-sizing:border-box}
body{margin:0;padding:0 12mm;font-family:"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif;color:#13263F;font-size:12px;line-height:1.5;
  -webkit-print-color-adjust:exact;print-color-adjust:exact}
.head{text-align:center;border-bottom:3px solid #D2A93E;padding-bottom:8px;margin-bottom:12px}
.head h1{margin:0;font-size:18px;color:#0B2A4A}.head h2{margin:6px 0 0;font-size:15px}.head p{margin:2px 0 0;color:#667489}
table{width:100%;border-collapse:collapse}
thead{display:table-header-group}tfoot{display:table-footer-group}.main tr{page-break-inside:avoid}
.frame{width:100%;border-collapse:collapse}.frame>thead>tr>td,.frame>tfoot>tr>td{height:12mm;padding:0;border:0}.frame>tbody>tr>td{padding:0;border:0;vertical-align:top}
th{background:#0B2A4A;color:#fff;padding:6px 8px;text-align:right}
td{padding:5px 8px;border-bottom:1px solid #E7DFCB;vertical-align:top}
.n{width:32px;text-align:center}.amt{text-align:left;white-space:nowrap;font-weight:700}
.empty{text-align:center;color:#667489;padding:18px}
.sum{width:55%;margin-top:16px;page-break-inside:avoid}
.sum td{border-bottom:1px solid #E7DFCB}.sum .tot td{border-top:2px solid #0B2A4A;border-bottom:0;font-size:14px;font-weight:700}
.foot{margin-top:14px;color:#667489;font-size:11px}`;

/** صفحة HTML مستقلة لكل شهر: من أول الشهر إلى آخر يوم فيه، وإجمالي كل ورشة والإجمالي العام. */
export function expenseReportHtml({ business, ym, rows, printedAt }) {
  const { from, to } = monthBounds(ym), sum = summarizeExpenses(rows);
  const body = rows.length
    ? rows.map((e, i) => `<tr><td class="n">${i + 1}</td><td>${formatDate(e.date)}</td><td>${esc(e.category)}</td>`
      + `<td>${esc(workshopName(e.workshop))}</td><td>${esc(e.notes)}</td>`
      + `<td class="amt">${formatEGP(e.amountPiastres)}</td></tr>`).join('')
    : '<tr><td colspan="6" class="empty">لا توجد مصروفات في هذا الشهر</td></tr>';
  const totals = sum.byWorkshop.map((g) => `<tr><td>إجمالي ${esc(g.name)}</td><td class="amt">${formatEGP(g.total)}</td></tr>`).join('');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>مصروفات ${esc(monthLabel(ym))}</title>`
    + `<style>${STYLE}</style></head><body>`
    + `<table class="frame"><thead><tr><td></td></tr></thead><tfoot><tr><td></td></tr></tfoot><tbody><tr><td class="main">`
    + `<div class="head"><h1>${esc(business)}</h1><h2>كشف مصروفات شهر ${esc(monthLabel(ym))}</h2>`
    + `<p>من ${formatDate(from)} إلى ${formatDate(to)}</p></div>`
    + `<table><thead><tr><th class="n">م</th><th>التاريخ</th><th>البند</th><th>خاص بـ</th><th>ملاحظات</th><th>المبلغ</th></tr></thead>`
    + `<tbody>${body}</tbody></table>`
    + `<table class="sum"><tbody>${totals}`
    + `<tr class="tot"><td>إجمالي المصروفات</td><td class="amt">${formatEGP(sum.total)}</td></tr></tbody></table>`
    + `<p class="foot">عدد المصروفات: ${sum.count} - طُبع بتاريخ ${formatDate(printedAt)}</p>`
    + `</td></tr></tbody></table></body></html>`;
}
