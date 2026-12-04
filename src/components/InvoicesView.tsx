import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  FilePlus2,
  MessageCircle,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { formatINR, isInvoiceOverdue } from '../lib/invoiceMath.ts';
import { buildWhatsAppShareUrl } from '../lib/pdfExport.ts';
import { AdBanner } from './AdBanner.tsx';
import type { InvoiceRecord } from '../types/billing.ts';

interface InvoicesViewProps {
  invoices: InvoiceRecord[];
  loading: boolean;
  onCreateInvoice: () => void;
  onPreviewInvoice: (inv: InvoiceRecord) => void;
  onEditInvoice: (inv: InvoiceRecord) => void;
  onRecordPayment: (inv: InvoiceRecord) => void;
  onRefresh: () => Promise<void>;
  onUpgradeClick: () => void;
}

type StatusFilter = 'all' | 'paid' | 'partial' | 'unpaid' | 'overdue';

export function InvoicesView({
  invoices,
  loading,
  onCreateInvoice,
  onPreviewInvoice,
  onEditInvoice,
  onRecordPayment,
  onRefresh,
  onUpgradeClick,
}: InvoicesViewProps) {
  const { user, profile, apiFetch } = useAuth();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      const overdue = isInvoiceOverdue(inv.dueDate, inv.status);
      if (filter === 'paid' && inv.status !== 'paid') return false;
      if (filter === 'partial' && inv.status !== 'partial') return false;
      if (filter === 'unpaid' && inv.status === 'paid') return false;
      if (filter === 'overdue' && !overdue) return false;
      if (!q) return true;
      return (
        inv.customerName.toLowerCase().includes(q) ||
        inv.invoiceNumber.toLowerCase().includes(q)
      );
    });
  }, [invoices, search, filter]);

  const handleDuplicate = async (inv: InvoiceRecord) => {
    setActionError(null);
    setBusyId(inv.id);
    try {
      await apiFetch(`/api/invoices/${inv.id}/duplicate`, { method: 'POST' });
      await onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Could not duplicate invoice.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePaid = async (inv: InvoiceRecord) => {
    setActionError(null);
    setBusyId(inv.id);
    try {
      const target = inv.status === 'paid' ? 'unpaid' : 'paid';
      await apiFetch(`/api/invoices/${inv.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: target }),
      });
      await onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Could not update status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    setActionError(null);
    setBusyId(id);
    try {
      await apiFetch(`/api/invoices/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Could not delete invoice.');
    } finally {
      setBusyId(null);
    }
  };

  const handleWhatsApp = (inv: InvoiceRecord) => {
    const url = buildWhatsAppShareUrl(inv, profile);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Invoices
          </h1>
          <p className="text-sm text-slate-500">
            Manage, export PDFs, share via WhatsApp, and track payments.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateInvoice}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>New Invoice</span>
        </button>
      </div>

      {/* Search & Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer or invoice number..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
          {(
            [
              ['all', 'All'],
              ['paid', 'Paid'],
              ['partial', 'Partial'],
              ['unpaid', 'Unpaid'],
              ['overdue', 'Overdue'],
            ] as [StatusFilter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                filter === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-center justify-between gap-3 text-sm text-red-700">
          <span>{actionError}</span>
          {actionError.includes('Pro') && (
            <button
              type="button"
              onClick={onUpgradeClick}
              className="px-3 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-semibold cursor-pointer"
            >
              Upgrade
            </button>
          )}
        </div>
      )}

      {/* Invoice List */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">
            {invoices.length === 0
              ? 'You have not created any invoices yet.'
              : 'No invoices match your search or filter.'}
          </p>
          {invoices.length === 0 && (
            <button
              type="button"
              onClick={onCreateInvoice}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 cursor-pointer"
            >
              Create First Invoice
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="divide-y divide-slate-100">
            {filtered.map((inv) => {
              const total = Number(inv.totalAmount) || 0;
              const paid = Number(inv.paidAmount) || 0;
              const pending = Math.max(0, total - paid);
              const overdue = isInvoiceOverdue(inv.dueDate, inv.status);
              const isBusy = busyId === inv.id;

              const statusText = overdue
                ? 'Overdue'
                : inv.status === 'paid'
                  ? 'Paid'
                  : inv.status === 'partial'
                    ? 'Partial'
                    : 'Unpaid';
              const statusColor = overdue
                ? 'text-red-700'
                : inv.status === 'paid'
                  ? 'text-emerald-700'
                  : 'text-amber-700';

              return (
                <div
                  key={inv.id}
                  className="p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div
                    onClick={() => onPreviewInvoice(inv)}
                    className="min-w-0 cursor-pointer flex-1"
                  >
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-mono-num">
                      <span className="font-semibold text-slate-800">
                        {inv.invoiceNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Issued {inv.invoiceDate}</span>
                      <span aria-hidden="true">·</span>
                      <span>Due {inv.dueDate}</span>
                    </div>
                    <div className="text-base font-bold text-slate-900 mt-0.5 truncate">
                      {inv.customerName}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      <span className={`font-semibold ${statusColor}`}>
                        {statusText}
                      </span>
                      {pending > 0 && paid > 0 && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono-num">
                            Pending: {formatINR(pending)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
                    <div className="text-left lg:text-right mr-2">
                      <div className="text-base font-bold text-slate-900 font-mono-num">
                        {formatINR(total)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {inv.isGstInvoice ? 'GST Invoice' : 'Non-GST'}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onPreviewInvoice(inv)}
                        title="Preview & Download PDF"
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleWhatsApp(inv)}
                        title="Share via WhatsApp"
                        className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 bg-white text-emerald-700 hover:bg-emerald-50 flex items-center justify-center cursor-pointer"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </button>

                      {inv.status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => onRecordPayment(inv)}
                          title="Record Payment"
                          className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 bg-white text-blue-800 hover:bg-blue-50 flex items-center justify-center cursor-pointer"
                        >
                          <Wallet className="h-4 w-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleTogglePaid(inv)}
                        title={
                          inv.status === 'paid'
                            ? 'Mark as Unpaid'
                            : 'Mark as Paid'
                        }
                        className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                      >
                        {inv.status === 'paid' ? (
                          <RotateCcw className="h-4 w-4" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditInvoice(inv)}
                        title="Edit Invoice"
                        className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDuplicate(inv)}
                        title="Duplicate Invoice"
                        className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                      >
                        <Copy className="h-4 w-4" />
                      </button>

                      {confirmDeleteId === inv.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(inv.id)}
                            className="min-h-[40px] px-2.5 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 text-xs text-slate-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(inv.id)}
                          title="Delete Invoice"
                          className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 bg-white text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!user?.isPro && <AdBanner onUpgradeClick={onUpgradeClick} />}
    </div>
  );
}
