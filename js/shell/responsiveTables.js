// على الهاتف تتحول الجداول إلى بطاقات: كل خلية تحمل عنوان عمودها (data-label) ويتولى CSS العرض.
// الجداول داخل ورقة الفاتورة والتصميم لا تُمسّ لأنها مطبوعة بمقاس A4.
const SKIP = '.sheet, .lh, .dz, .no-rt';

function labelsOf(table) {
  const labels = [];
  table.querySelectorAll('thead th').forEach((th) => {
    for (let i = 0; i < (th.colSpan || 1); i++) labels.push(th.textContent.trim());
  });
  return labels;
}

function enhance(table) {
  if (table.closest(SKIP)) return;
  const labels = labelsOf(table);
  if (!labels.length) return;
  table.classList.add('rt');
  table.querySelectorAll('tbody tr').forEach((row) => {
    [...row.children].forEach((cell, i) => {
      if (cell.dataset.label === undefined) cell.dataset.label = cell.colSpan > 1 ? '' : labels[i] || '';
    });
  });
}

/** يراقب منطقة العرض: أي جدول يُرسم أو تُعاد تعبئته (بحث، فلترة) يُجهَّز تلقائياً دون أن تعرف الشاشات بذلك. */
export function initResponsiveTables(view) {
  let queued = false;
  const run = () => { queued = false; view.querySelectorAll('table').forEach(enhance); };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
  new MutationObserver(schedule).observe(view, { childList: true, subtree: true });
  run();
}

const SHEET_WIDTH_PX = 794;

/** ورقة الفاتورة A4 عرضها 794px: على الهاتف تُصغَّر لتملأ عرض الشاشة (المتغير --sheet-scale يستعمله mobile.css). */
export function initSheetFit() {
  const fit = () => {
    const available = document.documentElement.clientWidth - 24;
    document.documentElement.style.setProperty('--sheet-scale', String(Math.min(1, Math.max(0.3, available / SHEET_WIDTH_PX))));
  };
  addEventListener('resize', fit);
  addEventListener('orientationchange', fit);
  fit();
}
