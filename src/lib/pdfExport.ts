import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import { formatINR } from './invoiceMath.ts';
import type { BusinessProfile, InvoiceRecord } from '../types/billing.ts';

export async function exportInvoiceElementToPdf(
  element: HTMLElement,
  invoiceNumber: string
): Promise<void> {
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
  });

  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 6;
  const usableWidth = pageWidth - margin * 2;
  const imgHeight = (canvas.height * usableWidth) / canvas.width;

  let heightLeft = imgHeight;
  let position = margin;

  pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight, undefined, 'FAST');
  heightLeft -= pageHeight - margin * 2;

  while (heightLeft > 1) {
    position = heightLeft - imgHeight + margin;
    pdf.addPage();
    pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight, undefined, 'FAST');
    heightLeft -= pageHeight - margin * 2;
  }

  const safeFilename = (invoiceNumber || 'Invoice')
    .replace(/[^A-Za-z0-9_-]/g, '_')
    .slice(0, 60);

  pdf.save(`${safeFilename}.pdf`);
}

export function buildWhatsAppShareUrl(
  invoice: InvoiceRecord,
  profile: BusinessProfile | null
): string {
  const businessName = profile?.businessName || 'BillEasy Business';
  const total = Number(invoice.totalAmount) || 0;
  const paid = Number(invoice.paidAmount) || 0;
  const pending = Math.max(0, total - paid);

  const lines = [
    `*Invoice ${invoice.invoiceNumber}* from *${businessName}*`,
    `Customer: ${invoice.customerName}`,
    `Date: ${invoice.invoiceDate} | Due: ${invoice.dueDate}`,
    `Total Amount: ${formatINR(total)}`,
  ];

  if (paid > 0 && pending > 0) {
    lines.push(`Paid: ${formatINR(paid)}`);
    lines.push(`Balance Due: *${formatINR(pending)}*`);
  } else if (invoice.status === 'paid') {
    lines.push(`Status: Paid in full`);
  } else {
    lines.push(`Amount Due: *${formatINR(pending)}*`);
  }

  if (profile?.upiId && pending > 0) {
    lines.push(`Pay via UPI: ${profile.upiId}`);
  }

  lines.push('', 'Thank you for your business!');

  const text = encodeURIComponent(lines.join('\n'));
  const digits = (invoice.customerPhone || '').replace(/\D/g, '');
  const phoneParam =
    digits.length === 10
      ? `91${digits}`
      : digits.length >= 11
        ? digits
        : '';

  return phoneParam
    ? `https://wa.me/${phoneParam}?text=${text}`
    : `https://wa.me/?text=${text}`;
}
