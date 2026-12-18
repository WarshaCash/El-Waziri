import { confirmDialog, alertDialog } from '../../ui/dialog.js';
import { deleteInvoiceForever } from '../../infrastructure/repositories/purgeRepository.js';
import { formatEGP, formatDate } from '../../core/formatters.js';
import { toast } from '../../ui/ui.js';

/** حذف فاتورة نهائياً (مشترك بين قائمة الفواتير وملف العميل والرئيسية): رسالة تأكيد واحدة ثم يُمحى كل أثرها. */
export async function openDeleteInvoice(inv, customerName, t, onDone) {
  const paid = t.paid > 0 ? ` ودفعاتها (${formatEGP(t.paid)}) وقيودها في الخزينة` : '';
  const message = `حذف فاتورة «${customerName || '—'}» بتاريخ ${formatDate(inv.invoiceDate)} وإجماليها ${formatEGP(t.net)} نهائياً؟\n`
    + `ستُمحى مع بنودها${paid} وكل سجلاتها من النظام كأنها لم تكن، ولا يمكن التراجع.`;
  if (!(await confirmDialog({ title: 'حذف فاتورة', message, confirmText: 'حذف نهائياً', danger: true }))) return;
  try {
    await deleteInvoiceForever(inv.id);
    toast('تم حذف الفاتورة نهائياً');
    onDone?.();
  } catch (error) {
    await alertDialog({ title: 'تعذّر الحذف', message: error.message });
  }
}
