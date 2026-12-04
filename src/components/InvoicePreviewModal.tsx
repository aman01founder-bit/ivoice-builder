import { useRef, useState } from 'react';
import {
  Download,
  Lock,
  MessageCircle,
  Pencil,
  Printer,
  Wallet,
  X,
} from 'lucide-react';
import {
  InvoiceDocument,
  TEMPLATE_CATALOG,
} from './InvoiceTemplates.tsx';
import {
  buildWhatsAppShareUrl,
  exportInvoiceElementToPdf,
} from '../lib/pdfExport.ts';
import type {
  BusinessProfile,
  InvoiceRecord,
  TemplateId,
} from '../types/billing.ts';

interface InvoicePreviewModalProps {
  invoice: InvoiceRecord;
  profile: BusinessProfile | null;
  isPro: boolean;
  onClose: () => void;
  onEdit: (invoice: InvoiceRecord) => void;
  onRecordPayment: (invoice: InvoiceRecord) => void;
  onUpgradeRequest: () => void;
}

const ACCENT_SWATCHES = [
  '#1E3A8A',
  '#0F172A',
  '#0369A1',
  '#047857',
  '#B45309',
];

export function InvoicePreviewModal({
  invoice,
  profile,
  isPro,
  onClose,
  onEdit,
  onRecordPayment,
  onUpgradeRequest,
}: InvoicePreviewModalProps) {
  const [templateId, setTemplateId] = useState<TemplateId>(
    invoice.templateId || 'classic'
  );
  const [accentColor, setAccentColor] = useState(
    invoice.accentColor || '#1E3A8A'
  );
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const docRef = useRef<HTMLDivElement | null>(null);

  const handleDownloadPdf = async () => {
    if (!docRef.current) return;
    setExportError(null);
    setExporting(true);
    try {
      await exportInvoiceElementToPdf(docRef.current, invoice.invoiceNumber);
    } catch (err: any) {
      setExportError(err?.message || 'Could not generate PDF. Try Print instead.');
    } finally {
      setExporting(false);
    }
  };

  const handleWhatsAppShare = () => {
    const url = buildWhatsAppShareUrl(invoice, profile);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex flex-col">
      {/* Action Toolbar (excluded from print & PDF) */}
      <div className="no-print bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
              {invoice.invoiceNumber} · {invoice.customerName}
            </h2>
            <p className="text-xs text-slate-500">
              Preview & export · {isPro ? 'No watermark' : 'Free plan'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {invoice.status !== 'paid' && (
            <button
              type="button"
              onClick={() => onRecordPayment(invoice)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Wallet className="h-3.5 w-3.5 text-emerald-700" />
              <span>Record Payment</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onEdit(invoice)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Edit</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={exporting}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800 disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exporting ? 'Generating...' : 'Download PDF'}</span>
          </button>
        </div>
      </div>

      {/* Template & Color Customization Bar (Zero Ads in Preview!) */}
      <div className="no-print bg-slate-100 border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {TEMPLATE_CATALOG.map((tpl) => {
            const locked = tpl.proOnly && !isPro;
            const active = templateId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  if (locked) {
                    onUpgradeRequest();
                  } else {
                    setTemplateId(tpl.id);
                  }
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-900 text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span>{tpl.name}</span>
                {locked && <Lock className="h-3 w-3 text-amber-500" />}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Accent:</span>
          {ACCENT_SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              onClick={() => setAccentColor(swatch)}
              aria-label={`Set accent color ${swatch}`}
              className={`h-6 w-6 rounded-full border-2 cursor-pointer transition-transform ${
                accentColor === swatch
                  ? 'border-slate-900 scale-110'
                  : 'border-white'
              }`}
              style={{ backgroundColor: swatch }}
            />
          ))}
        </div>
      </div>

      {exportError && (
        <div className="no-print bg-red-50 border-b border-red-200 px-6 py-2 text-xs text-red-700">
          {exportError}
        </div>
      )}

      {/* Printable A4 Sheet Viewport */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-200/70 print-only-container">
        <div className="print-only-container shadow-sm">
          <InvoiceDocument
            ref={docRef}
            invoice={invoice}
            profile={profile}
            templateOverride={templateId}
            accentOverride={accentColor}
            isPro={isPro}
          />
        </div>
      </div>
    </div>
  );
}
