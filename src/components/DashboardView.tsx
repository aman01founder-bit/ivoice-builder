import { useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  FilePlus2,
  FileText,
  IndianRupee,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  formatINR,
  formatINRCompact,
  isInvoiceOverdue,
} from '../lib/invoiceMath.ts';
import { AdBanner } from './AdBanner.tsx';
import type { DashboardData, InvoiceRecord } from '../types/billing.ts';

interface DashboardViewProps {
  data: DashboardData | null;
  loading: boolean;
  onCreateInvoice: () => void;
  onPreviewInvoice: (inv: InvoiceRecord) => void;
  onViewAllInvoices: () => void;
  onUpgradeClick: () => void;
}

export function DashboardView({
  data,
  loading,
  onCreateInvoice,
  onPreviewInvoice,
  onViewAllInvoices,
  onUpgradeClick,
}: DashboardViewProps) {
  const { user, profile, quota } = useAuth();
  const [hoveredBar, setHoveredBar] = useState<number | null>(null);

  const greetingName =
    profile?.ownerName ||
    profile?.businessName ||
    user?.displayName ||
    'Business Owner';

  const series = data?.monthlySeries || [];
  const maxVal = Math.max(
    1,
    ...series.map((s) => Math.max(s.billed, s.collected))
  );

  return (
    <div className="space-y-6">
      {/* Hero / Action Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500">
            {profile?.businessName || 'BillEasy Workspace'}
            {!user?.isPro && quota.monthlyLimit !== null && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-mono-num">
                  {quota.monthlyInvoiceCount}/{quota.monthlyLimit} free invoices this month
                </span>
              </>
            )}
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
            Namaste, {greetingName}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track your sales, pending dues, and GST collections in real time.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateInvoice}
          className="min-h-[48px] px-5 py-2.5 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>Create Invoice</span>
        </button>
      </div>

      {/* KPI Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-slate-200 bg-white animate-pulse p-5"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Total Invoices</span>
              <FileText className="h-4 w-4 text-slate-400" />
            </div>
            <div className="font-display text-2xl font-bold text-slate-900 font-mono-num mt-2">
              {data?.totalInvoices ?? 0}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {data?.monthlyInvoiceCount ?? 0} created this month
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Total Revenue</span>
              <TrendingUp className="h-4 w-4 text-blue-700" />
            </div>
            <div className="font-display text-2xl font-bold text-slate-900 font-mono-num mt-2">
              {formatINRCompact(data?.totalRevenue ?? 0)}
            </div>
            <div className="text-xs text-slate-500 mt-1 font-mono-num">
              This month: {formatINR(data?.monthlySales ?? 0)}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Paid Amount</span>
              <IndianRupee className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="font-display text-2xl font-bold text-emerald-700 font-mono-num mt-2">
              {formatINRCompact(data?.paidAmount ?? 0)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Collected across invoices
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Pending Amount</span>
              <AlertCircle className="h-4 w-4 text-amber-600" />
            </div>
            <div className="font-display text-2xl font-bold text-amber-700 font-mono-num mt-2">
              {formatINRCompact(data?.pendingAmount ?? 0)}
            </div>
            <div className="text-xs text-slate-500 mt-1 font-mono-num">
              {(data?.overdueCount ?? 0) > 0
                ? `${data?.overdueCount} overdue (${formatINR(data?.overdueAmount ?? 0)})`
                : 'No overdue bills'}
            </div>
          </div>
        </div>
      )}

      {/* Monthly Revenue Chart & Recent Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Monthly Revenue
              </h2>
              <p className="text-xs text-slate-500">
                Billed vs collected over the last 6 months
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-blue-900" />
                Billed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
                Collected
              </span>
            </div>
          </div>

          <div className="relative h-56 flex items-end justify-between gap-3 pt-6 border-b border-slate-200 pb-2">
            {series.map((point, idx) => {
              const billedH = Math.max(4, Math.round((point.billed / maxVal) * 165));
              const paidH = Math.max(
                point.collected > 0 ? 4 : 0,
                Math.round((point.collected / maxVal) * 165)
              );
              return (
                <div
                  key={point.monthKey}
                  onMouseEnter={() => setHoveredBar(idx)}
                  onMouseLeave={() => setHoveredBar(null)}
                  className="flex-1 flex flex-col items-center gap-2 relative group"
                >
                  {hoveredBar === idx && (
                    <div className="absolute -top-12 z-10 bg-slate-900 text-white text-[11px] rounded-lg px-2.5 py-1.5 whitespace-nowrap shadow-md font-mono-num">
                      <div>Billed: {formatINR(point.billed)}</div>
                      <div>Paid: {formatINR(point.collected)}</div>
                    </div>
                  )}
                  <div className="w-full flex items-end justify-center gap-1.5 h-44">
                    <div
                      className="w-4 sm:w-6 rounded-t-md bg-blue-900 transition-all"
                      style={{ height: `${billedH}px` }}
                    />
                    <div
                      className="w-4 sm:w-6 rounded-t-md bg-emerald-600 transition-all"
                      style={{ height: `${paidH}px` }}
                    />
                  </div>
                  <span className="text-[11px] text-slate-500 font-medium whitespace-nowrap">
                    {point.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent Invoices */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Recent Invoices
            </h2>
            <button
              type="button"
              onClick={onViewAllInvoices}
              className="text-xs font-semibold text-blue-900 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>View all</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {!data || data.recentInvoices.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-500">
                No invoices created yet. Create your first GST or non-GST bill in seconds.
              </p>
              <button
                type="button"
                onClick={onCreateInvoice}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                Create First Invoice
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentInvoices.map((inv) => {
                const overdue = isInvoiceOverdue(inv.dueDate, inv.status);
                const statusLabel = overdue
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
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => onPreviewInvoice(inv)}
                    className="w-full py-3 text-left hover:bg-slate-50 rounded-xl px-2 -mx-2 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {inv.customerName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono-num">
                        {inv.invoiceNumber} · {inv.invoiceDate}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-slate-900 font-mono-num">
                        {formatINR(inv.totalAmount)}
                      </div>
                      <div className={`text-xs font-semibold ${statusColor}`}>
                        {statusLabel}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Free Plan AdMob Placement (strictly outside invoice previews & PDFs) */}
      {!user?.isPro && <AdBanner onUpgradeClick={onUpgradeClick} />}
    </div>
  );
}
