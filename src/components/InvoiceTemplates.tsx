import React from 'react';
import {
  calculateInvoiceTotals,
  formatINR,
  numberToIndianWords,
} from '../lib/invoiceMath.ts';
import type {
  BusinessProfile,
  InvoiceRecord,
  TemplateId,
} from '../types/billing.ts';

export const TEMPLATE_CATALOG: {
  id: TemplateId;
  name: string;
  description: string;
  proOnly: boolean;
}[] = [
  {
    id: 'classic',
    name: 'Classic',
    description: 'Clean structured layout for everyday Indian billing',
    proOnly: false,
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Airy Swiss typography with crisp hairline dividers',
    proOnly: false,
  },
  {
    id: 'modern',
    name: 'Modern',
    description: 'Bold navy header banner with UPI quick-pay highlight',
    proOnly: true,
  },
  {
    id: 'business',
    name: 'Business',
    description: 'Executive two-column corporate layout & tax summary',
    proOnly: true,
  },
  {
    id: 'gst',
    name: 'GST Invoice',
    description: 'Official Indian Tax Invoice with HSN, CGST/SGST & words',
    proOnly: true,
  },
];

interface InvoiceDocumentProps {
  invoice: InvoiceRecord;
  profile: BusinessProfile | null;
  templateOverride?: TemplateId;
  accentOverride?: string;
  isPro: boolean;
}

export const InvoiceDocument = React.forwardRef<
  HTMLDivElement,
  InvoiceDocumentProps
>(function InvoiceDocument(
  { invoice, profile, templateOverride, accentOverride, isPro },
  ref
) {
  const template = templateOverride || invoice.templateId || 'classic';
  const accent = accentOverride || invoice.accentColor || '#1E3A8A';

  const totals = calculateInvoiceTotals({
    items: invoice.itemsJson || [],
    isGstInvoice: invoice.isGstInvoice,
    supplyType: invoice.supplyType || 'intra',
    discountType: invoice.discountType || 'flat',
    discountValue: Number(invoice.discountValue) || 0,
    additionalCharges: Number(invoice.additionalCharges) || 0,
  });

  const paid = Number(invoice.paidAmount) || 0;
  const balanceDue = Math.max(0, totals.totalAmount - paid);

  const bizName = profile?.businessName || 'Your Business Name';
  const bizAddress = profile?.address || '';
  const bizState = profile?.state || '';
  const bizPhone = profile?.phone || '';
  const bizEmail = profile?.email || '';
  const bizGstin = profile?.gstin || '';
  const logoUrl = profile?.logoDataUrl || '';
  const sigUrl = profile?.signatureDataUrl || '';

  const showWatermark = !isPro;

  const docTitle = invoice.isGstInvoice ? 'TAX INVOICE' : 'INVOICE';

  const renderLogo = (sizeClass = 'h-14 max-w-[160px]') =>
    logoUrl ? (
      <img
        src={logoUrl}
        alt={`${bizName} logo`}
        className={`${sizeClass} object-contain`}
      />
    ) : null;

  const renderBankAndSignature = (compact = false) => (
    <div
      className={`grid grid-cols-2 gap-6 pt-5 border-t border-slate-200 ${
        compact ? 'text-xs' : 'text-[12px]'
      }`}
    >
      <div>
        {(profile?.bankName || profile?.accountNumber || profile?.upiId) && (
          <div className="space-y-1 text-slate-600">
            <div className="font-semibold text-slate-900 text-[12px]">
              Payment Details
            </div>
            {profile?.bankName && <div>Bank: {profile.bankName}</div>}
            {profile?.accountNumber && (
              <div className="font-mono-num">
                A/C No: {profile.accountNumber}
              </div>
            )}
            {profile?.ifscCode && (
              <div className="font-mono-num">IFSC: {profile.ifscCode}</div>
            )}
            {profile?.upiId && (
              <div className="font-semibold text-slate-800">
                UPI ID: {profile.upiId}
              </div>
            )}
          </div>
        )}

        {(invoice.notes || invoice.terms) && (
          <div className="mt-3 space-y-1.5 text-slate-500">
            {invoice.notes && (
              <div>
                <span className="font-medium text-slate-700">Notes: </span>
                {invoice.notes}
              </div>
            )}
            {invoice.terms && (
              <div>
                <span className="font-medium text-slate-700">Terms: </span>
                {invoice.terms}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col items-end justify-end text-right">
        {sigUrl && (
          <img
            src={sigUrl}
            alt="Authorized signature"
            className="h-14 max-w-[160px] object-contain mb-1.5"
          />
        )}
        <div className="w-44 border-t border-slate-300 pt-1.5">
          <div className="font-semibold text-slate-900">
            {profile?.ownerName || bizName}
          </div>
          <div className="text-[11px] text-slate-500">Authorized Signatory</div>
        </div>
      </div>
    </div>
  );

  const renderTotalsBlock = () => (
    <div className="w-full max-w-[290px] ml-auto space-y-1.5 text-[12px]">
      <div className="flex justify-between text-slate-600">
        <span>Subtotal</span>
        <span className="font-mono-num">{formatINR(totals.subtotal)}</span>
      </div>
      {totals.discountAmount > 0 && (
        <div className="flex justify-between text-emerald-700">
          <span>Discount</span>
          <span className="font-mono-num">
            -{formatINR(totals.discountAmount)}
          </span>
        </div>
      )}
      {invoice.isGstInvoice && totals.gstTotal > 0 && (
        <>
          {invoice.supplyType === 'inter' ? (
            <div className="flex justify-between text-slate-600">
              <span>IGST</span>
              <span className="font-mono-num">
                {formatINR(totals.igstTotal)}
              </span>
            </div>
          ) : (
            <>
              <div className="flex justify-between text-slate-600">
                <span>CGST</span>
                <span className="font-mono-num">
                  {formatINR(totals.cgstTotal)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>SGST</span>
                <span className="font-mono-num">
                  {formatINR(totals.sgstTotal)}
                </span>
              </div>
            </>
          )}
        </>
      )}
      {totals.additionalCharges > 0 && (
        <div className="flex justify-between text-slate-600">
          <span>{invoice.additionalChargesLabel || 'Additional Charges'}</span>
          <span className="font-mono-num">
            {formatINR(totals.additionalCharges)}
          </span>
        </div>
      )}
      <div
        className="flex justify-between pt-2 mt-1 border-t-2 text-sm font-bold text-slate-900"
        style={{ borderColor: accent }}
      >
        <span>Grand Total</span>
        <span className="font-mono-num">{formatINR(totals.totalAmount)}</span>
      </div>
      {paid > 0 && (
        <div className="flex justify-between text-emerald-700 font-medium">
          <span>Amount Paid</span>
          <span className="font-mono-num">-{formatINR(paid)}</span>
        </div>
      )}
      <div className="flex justify-between pt-1 text-[13px] font-bold text-slate-900">
        <span>Balance Due</span>
        <span className="font-mono-num" style={{ color: accent }}>
          {formatINR(balanceDue)}
        </span>
      </div>
    </div>
  );

  const renderStandardItemsTable = (headerBg: string, headerText: string) => (
    <table className="w-full border-collapse text-[12px]">
      <thead>
        <tr style={{ backgroundColor: headerBg, color: headerText }}>
          <th className="py-2.5 px-3 text-left font-semibold">#</th>
          <th className="py-2.5 px-3 text-left font-semibold">
            Item / Description
          </th>
          {invoice.isGstInvoice && template === 'gst' && (
            <th className="py-2.5 px-2 text-left font-semibold">HSN/SAC</th>
          )}
          <th className="py-2.5 px-2 text-right font-semibold">Qty</th>
          <th className="py-2.5 px-2 text-right font-semibold">Rate</th>
          {invoice.isGstInvoice && (
            <th className="py-2.5 px-2 text-right font-semibold">GST</th>
          )}
          <th className="py-2.5 px-3 text-right font-semibold">Amount</th>
        </tr>
      </thead>
      <tbody>
        {totals.items.map((item, idx) => (
          <tr
            key={item.id || idx}
            className="border-b border-slate-200 text-slate-800"
          >
            <td className="py-2.5 px-3 text-slate-500 font-mono-num">
              {idx + 1}
            </td>
            <td className="py-2.5 px-3">
              <div className="font-medium text-slate-900">{item.name}</div>
              {item.discountPercent > 0 && (
                <div className="text-[11px] text-slate-500">
                  Item discount: {item.discountPercent}%
                </div>
              )}
            </td>
            {invoice.isGstInvoice && template === 'gst' && (
              <td className="py-2.5 px-2 font-mono-num text-slate-600">
                {item.hsnSac || '-'}
              </td>
            )}
            <td className="py-2.5 px-2 text-right font-mono-num whitespace-nowrap">
              {item.quantity} {item.unit}
            </td>
            <td className="py-2.5 px-2 text-right font-mono-num whitespace-nowrap">
              {formatINR(item.unitPrice)}
            </td>
            {invoice.isGstInvoice && (
              <td className="py-2.5 px-2 text-right font-mono-num whitespace-nowrap text-slate-600">
                {item.gstRate}%
                <div className="text-[10px] text-slate-400">
                  {formatINR(item.gstAmount)}
                </div>
              </td>
            )}
            <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
              {formatINR(item.lineTotal)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const renderWatermarkFooter = () =>
    showWatermark ? (
      <div className="mt-6 pt-3 border-t border-dashed border-slate-200 text-center text-[11px] text-slate-400">
        Created with BillEasy
      </div>
    ) : null;

  // ---------------------------------------------------------------------------
  // Template 3: MODERN (Pro)
  // ---------------------------------------------------------------------------
  if (template === 'modern') {
    return (
      <div
        ref={ref}
        className="bg-white text-slate-900 w-full max-w-[794px] mx-auto border border-slate-200 overflow-hidden"
        style={{ fontFamily: 'DM Sans, sans-serif' }}
      >
        <div
          className="px-8 py-7 text-white flex justify-between items-start gap-6"
          style={{ backgroundColor: accent }}
        >
          <div className="flex items-start gap-4">
            {logoUrl && (
              <div className="bg-white p-1.5 rounded-lg shrink-0">
                <img
                  src={logoUrl}
                  alt={bizName}
                  className="h-12 w-12 object-contain"
                />
              </div>
            )}
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{bizName}</h1>
              {bizAddress && (
                <p className="text-xs text-white/85 mt-1 max-w-xs whitespace-pre-line">
                  {bizAddress}
                </p>
              )}
              <div className="text-xs text-white/85 mt-1">
                {[bizPhone, bizEmail, bizGstin ? `GSTIN: ${bizGstin}` : '']
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs tracking-widest uppercase text-white/80 font-semibold">
              {docTitle}
            </div>
            <div className="text-xl font-bold font-mono-num mt-1">
              {invoice.invoiceNumber}
            </div>
            <div className="text-xs text-white/85 mt-1 font-mono-num">
              Issued: {invoice.invoiceDate}
            </div>
            <div className="text-xs text-white/85 font-mono-num">
              Due: {invoice.dueDate}
            </div>
          </div>
        </div>

        <div className="p-8 space-y-6">
          <div className="grid grid-cols-2 gap-6 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Bill To
              </div>
              <div className="text-base font-bold text-slate-900 mt-1">
                {invoice.customerName}
              </div>
              {invoice.customerAddress && (
                <div className="text-xs text-slate-600 mt-0.5 whitespace-pre-line">
                  {invoice.customerAddress}
                </div>
              )}
              <div className="text-xs text-slate-600 mt-1">
                {[
                  invoice.customerPhone,
                  invoice.customerEmail,
                  invoice.customerGstin
                    ? `GSTIN: ${invoice.customerGstin}`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>

            <div className="text-right flex flex-col justify-center">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Balance Due
              </div>
              <div
                className="text-2xl font-bold font-mono-num mt-1"
                style={{ color: accent }}
              >
                {formatINR(balanceDue)}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Status:{' '}
                <span className="font-semibold text-slate-800 uppercase">
                  {invoice.status}
                </span>
              </div>
            </div>
          </div>

          {renderStandardItemsTable('#f1f5f9', '#0f172a')}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
            <div className="text-xs text-slate-600 pt-2">
              <div className="font-semibold text-slate-800">Amount in Words</div>
              <div className="mt-1 italic">
                {numberToIndianWords(totals.totalAmount)}
              </div>
            </div>
            {renderTotalsBlock()}
          </div>

          {renderBankAndSignature(true)}
          {renderWatermarkFooter()}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Template 2: MINIMAL (Free)
  // ---------------------------------------------------------------------------
  if (template === 'minimal') {
    return (
      <div
        ref={ref}
        className="bg-white text-slate-900 w-full max-w-[794px] mx-auto border border-slate-200 p-9 space-y-7"
        style={{ fontFamily: 'DM Sans, sans-serif' }}
      >
        <div className="flex justify-between items-start gap-6 pb-6 border-b border-slate-200">
          <div>
            {renderLogo('h-11 max-w-[140px] mb-3')}
            <h1 className="text-xl font-bold text-slate-900">{bizName}</h1>
            <div className="text-xs text-slate-500 mt-1 space-y-0.5">
              {bizAddress && <div className="whitespace-pre-line">{bizAddress}</div>}
              <div>
                {[bizPhone, bizEmail].filter(Boolean).join(' · ')}
              </div>
              {bizGstin && (
                <div className="font-mono-num text-slate-700">
                  GSTIN: {bizGstin}
                </div>
              )}
            </div>
          </div>

          <div className="text-right">
            <div
              className="text-2xl font-bold tracking-tight"
              style={{ color: accent }}
            >
              {docTitle}
            </div>
            <div className="mt-2 space-y-1 text-xs text-slate-600 font-mono-num">
              <div>No: {invoice.invoiceNumber}</div>
              <div>Date: {invoice.invoiceDate}</div>
              <div>Due: {invoice.dueDate}</div>
            </div>
          </div>
        </div>

        <div className="flex justify-between items-start gap-6">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Billed To
            </div>
            <div className="text-sm font-bold text-slate-900 mt-1">
              {invoice.customerName}
            </div>
            {invoice.customerAddress && (
              <div className="text-xs text-slate-600 mt-0.5 whitespace-pre-line">
                {invoice.customerAddress}
              </div>
            )}
            <div className="text-xs text-slate-500 mt-1">
              {[
                invoice.customerPhone,
                invoice.customerEmail,
                invoice.customerGstin ? `GSTIN: ${invoice.customerGstin}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
        </div>

        {renderStandardItemsTable('#ffffff', '#475569')}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
          <div className="text-xs text-slate-500 pt-2">
            <div className="font-medium text-slate-700">Total in Words</div>
            <div className="mt-1">{numberToIndianWords(totals.totalAmount)}</div>
          </div>
          {renderTotalsBlock()}
        </div>

        {renderBankAndSignature(true)}
        {renderWatermarkFooter()}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Template 4: BUSINESS (Pro)
  // ---------------------------------------------------------------------------
  if (template === 'business') {
    return (
      <div
        ref={ref}
        className="bg-white text-slate-900 w-full max-w-[794px] mx-auto border border-slate-300"
        style={{ fontFamily: 'DM Sans, sans-serif' }}
      >
        <div
          className="h-2.5 w-full"
          style={{ backgroundColor: accent }}
        />
        <div className="p-8 space-y-6">
          <div className="flex justify-between items-start gap-6">
            <div className="flex items-start gap-4">
              {renderLogo('h-14 w-14')}
              <div>
                <h1 className="text-2xl font-bold text-slate-900">{bizName}</h1>
                {profile?.ownerName && (
                  <div className="text-xs text-slate-500">
                    Proprietor: {profile.ownerName}
                  </div>
                )}
                {bizAddress && (
                  <div className="text-xs text-slate-600 mt-1 whitespace-pre-line max-w-xs">
                    {bizAddress}
                  </div>
                )}
                <div className="text-xs text-slate-600 mt-1">
                  {[bizPhone, bizEmail].filter(Boolean).join(' · ')}
                </div>
                {bizGstin && (
                  <div className="text-xs font-semibold text-slate-800 mt-1 font-mono-num">
                    GSTIN: {bizGstin}
                  </div>
                )}
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg p-3.5 min-w-[200px] bg-slate-50">
              <div
                className="text-sm font-bold tracking-wider uppercase"
                style={{ color: accent }}
              >
                {docTitle}
              </div>
              <div className="mt-2 space-y-1 text-xs">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Invoice #</span>
                  <span className="font-mono-num font-semibold">
                    {invoice.invoiceNumber}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Date</span>
                  <span className="font-mono-num">{invoice.invoiceDate}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Due Date</span>
                  <span className="font-mono-num">{invoice.dueDate}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6 py-4 border-y border-slate-200">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Bill To
              </div>
              <div className="text-sm font-bold text-slate-900 mt-1">
                {invoice.customerName}
              </div>
              {invoice.customerAddress && (
                <div className="text-xs text-slate-600 mt-0.5 whitespace-pre-line">
                  {invoice.customerAddress}
                </div>
              )}
              {invoice.customerPhone && (
                <div className="text-xs text-slate-600 mt-0.5">
                  Phone: {invoice.customerPhone}
                </div>
              )}
              {invoice.customerGstin && (
                <div className="text-xs font-mono-num font-medium text-slate-800 mt-0.5">
                  GSTIN: {invoice.customerGstin}
                </div>
              )}
            </div>
            <div className="text-right">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Supply Details
              </div>
              <div className="text-xs text-slate-700 mt-1">
                {invoice.isGstInvoice
                  ? invoice.supplyType === 'inter'
                    ? 'Inter-State Supply (IGST)'
                    : 'Intra-State Supply (CGST + SGST)'
                  : 'Regular Supply (Non-GST)'}
              </div>
              {bizState && (
                <div className="text-xs text-slate-600 mt-0.5">
                  Place of Origin: {bizState}
                </div>
              )}
            </div>
          </div>

          {renderStandardItemsTable(accent, '#ffffff')}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
              <div className="font-semibold text-slate-800">
                Invoice Total in Words
              </div>
              <div className="text-slate-600 mt-1">
                {numberToIndianWords(totals.totalAmount)}
              </div>
            </div>
            {renderTotalsBlock()}
          </div>

          {renderBankAndSignature(false)}
          {renderWatermarkFooter()}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Template 5: GST INVOICE (Pro - Official Indian Tax Format)
  // ---------------------------------------------------------------------------
  if (template === 'gst') {
    return (
      <div
        ref={ref}
        className="bg-white text-slate-900 w-full max-w-[794px] mx-auto border-2 border-slate-800 p-6 space-y-4"
        style={{ fontFamily: 'DM Sans, sans-serif' }}
      >
        <div
          className="text-center pb-2 border-b-2 border-slate-800 font-bold tracking-widest text-sm uppercase"
          style={{ color: accent }}
        >
          {invoice.isGstInvoice ? 'TAX INVOICE' : 'BILL OF SUPPLY'}
        </div>

        <div className="grid grid-cols-2 border border-slate-300">
          <div className="p-3.5 border-r border-slate-300 space-y-1">
            <div className="flex items-start gap-3">
              {renderLogo('h-12 w-12')}
              <div>
                <div className="text-base font-bold text-slate-900">
                  {bizName}
                </div>
                {bizAddress && (
                  <div className="text-xs text-slate-600 whitespace-pre-line">
                    {bizAddress}
                  </div>
                )}
              </div>
            </div>
            <div className="text-xs text-slate-700 pt-1">
              {bizState && <div>State: {bizState}</div>}
              {bizPhone && <div>Phone: {bizPhone}</div>}
              {bizEmail && <div>Email: {bizEmail}</div>}
              <div className="font-mono-num font-bold text-slate-900">
                GSTIN: {bizGstin || 'Unregistered'}
              </div>
            </div>
          </div>

          <div className="p-3.5 text-xs space-y-1.5">
            <div className="flex justify-between border-b border-slate-200 pb-1">
              <span className="text-slate-500">Invoice Number:</span>
              <span className="font-mono-num font-bold">
                {invoice.invoiceNumber}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-200 pb-1">
              <span className="text-slate-500">Invoice Date:</span>
              <span className="font-mono-num">{invoice.invoiceDate}</span>
            </div>
            <div className="flex justify-between border-b border-slate-200 pb-1">
              <span className="text-slate-500">Due Date:</span>
              <span className="font-mono-num">{invoice.dueDate}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Tax Type:</span>
              <span className="font-medium">
                {invoice.supplyType === 'inter' ? 'IGST' : 'CGST + SGST'}
              </span>
            </div>
          </div>
        </div>

        <div className="border border-slate-300 p-3.5 text-xs">
          <div className="font-bold uppercase tracking-wider text-slate-500 text-[11px]">
            Details of Receiver (Billed To)
          </div>
          <div className="text-sm font-bold text-slate-900 mt-1">
            {invoice.customerName}
          </div>
          {invoice.customerAddress && (
            <div className="text-slate-600 mt-0.5 whitespace-pre-line">
              {invoice.customerAddress}
            </div>
          )}
          <div className="flex flex-wrap gap-x-6 gap-y-1 mt-1 text-slate-700">
            {invoice.customerPhone && <span>Ph: {invoice.customerPhone}</span>}
            {invoice.customerEmail && <span>Email: {invoice.customerEmail}</span>}
            <span className="font-mono-num font-semibold">
              GSTIN: {invoice.customerGstin || 'Consumer / Unregistered'}
            </span>
          </div>
        </div>

        <div className="border border-slate-300">
          {renderStandardItemsTable('#f1f5f9', '#0f172a')}
        </div>

        <div className="grid grid-cols-2 gap-4 items-start">
          <div className="border border-slate-300 p-3 text-xs space-y-2">
            <div>
              <div className="font-bold text-slate-800">
                Total Invoice Value (In Words)
              </div>
              <div className="text-slate-700 mt-0.5">
                {numberToIndianWords(totals.totalAmount)}
              </div>
            </div>
            {invoice.isGstInvoice && totals.gstTotal > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-0.5 font-mono-num">
                <div className="flex justify-between">
                  <span>Taxable Value:</span>
                  <span>{formatINR(totals.taxableTotal)}</span>
                </div>
                {invoice.supplyType === 'inter' ? (
                  <div className="flex justify-between">
                    <span>IGST Total:</span>
                    <span>{formatINR(totals.igstTotal)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span>CGST Total:</span>
                      <span>{formatINR(totals.cgstTotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>SGST Total:</span>
                      <span>{formatINR(totals.sgstTotal)}</span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="border border-slate-300 p-3">
            {renderTotalsBlock()}
          </div>
        </div>

        {renderBankAndSignature(true)}
        {renderWatermarkFooter()}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Template 1: CLASSIC (Free - Default)
  // ---------------------------------------------------------------------------
  return (
    <div
      ref={ref}
      className="bg-white text-slate-900 w-full max-w-[794px] mx-auto border border-slate-200 p-8 space-y-6"
      style={{ fontFamily: 'DM Sans, sans-serif' }}
    >
      <div
        className="flex justify-between items-start gap-6 pb-5 border-b-2"
        style={{ borderColor: accent }}
      >
        <div className="flex items-start gap-4">
          {renderLogo('h-14 w-14')}
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{bizName}</h1>
            {bizAddress && (
              <p className="text-xs text-slate-600 mt-1 whitespace-pre-line max-w-xs">
                {bizAddress}
              </p>
            )}
            <div className="text-xs text-slate-600 mt-1">
              {[bizPhone, bizEmail].filter(Boolean).join(' · ')}
            </div>
            {bizGstin && (
              <div className="text-xs font-mono-num font-semibold text-slate-800 mt-1">
                GSTIN: {bizGstin}
              </div>
            )}
          </div>
        </div>

        <div className="text-right">
          <div
            className="text-2xl font-extrabold tracking-tight"
            style={{ color: accent }}
          >
            {docTitle}
          </div>
          <div className="mt-2 space-y-1 text-xs text-slate-600">
            <div>
              Invoice #: <span className="font-mono-num font-bold text-slate-900">{invoice.invoiceNumber}</span>
            </div>
            <div>
              Date: <span className="font-mono-num text-slate-900">{invoice.invoiceDate}</span>
            </div>
            <div>
              Due Date: <span className="font-mono-num text-slate-900">{invoice.dueDate}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Bill To
          </div>
          <div className="text-base font-bold text-slate-900 mt-1">
            {invoice.customerName}
          </div>
          {invoice.customerAddress && (
            <div className="text-xs text-slate-600 mt-0.5 whitespace-pre-line">
              {invoice.customerAddress}
            </div>
          )}
          <div className="text-xs text-slate-600 mt-1">
            {[invoice.customerPhone, invoice.customerEmail]
              .filter(Boolean)
              .join(' · ')}
          </div>
          {invoice.customerGstin && (
            <div className="text-xs font-mono-num font-medium text-slate-800 mt-0.5">
              GSTIN: {invoice.customerGstin}
            </div>
          )}
        </div>
      </div>

      {renderStandardItemsTable(accent, '#ffffff')}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
        <div className="text-xs text-slate-600 pt-2">
          <div className="font-semibold text-slate-800">Amount in Words</div>
          <div className="mt-1">{numberToIndianWords(totals.totalAmount)}</div>
        </div>
        {renderTotalsBlock()}
      </div>

      {renderBankAndSignature(false)}
      {renderWatermarkFooter()}
    </div>
  );
});
