import { Download, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { formatINR } from '../lib/invoiceMath.ts';
import type { DashboardData, InvoiceRecord } from '../types/billing.ts';

interface ReportsViewProps {
  data: DashboardData | null;
  invoices: InvoiceRecord[];
  onUpgradeClick: () => void;
}

export function ReportsView({
  data,
  invoices,
  onUpgradeClick,
}: ReportsViewProps) {
  const { user } = useAuth();
  const isPro = Boolean(user?.isPro);

  const totalRev = data?.totalRevenue ?? 0;
  const paidAmt = data?.paidAmount ?? 0;
  const collectionRate =
    totalRev > 0 ? Math.round((paidAmt / totalRev) * 100) : 0;

  const handleExportCsv = () => {
    const header = [
      'Invoice Number',
      'Date',
      'Due Date',
      'Customer',
      'Customer GSTIN',
      'Type',
      'Subtotal',
      'Discount',
      'GST Total',
      'Total Amount',
      'Paid Amount',
      'Status',
    ];

    const escapeCsv = (val: unknown) => {
      const str = String(val ?? '');
      if (/[",\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = invoices.map((inv) =>
      [
        inv.invoiceNumber,
        inv.invoiceDate,
        inv.dueDate,
        inv.customerName,
        inv.customerGstin,
        inv.isGstInvoice ? 'GST' : 'Non-GST',
        inv.subtotal,
        inv.discountAmount,
        inv.gstTotal,
        inv.totalAmount,
        inv.paidAmount,
        inv.status,
      ]
        .map(escapeCsv)
        .join(',')
    );

    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `BillEasy_Invoices_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const methodEntries = Object.entries(data?.methodTotals || {});

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Sales & GST Reports
          </h1>
          <p className="text-sm text-slate-500">
            Monthly sales summary, GST collected, and payment collection metrics.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={invoices.length === 0}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
        >
          <Download className="h-4 w-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs text-slate-500">Monthly Sales</div>
          <div className="font-display text-2xl font-bold text-slate-900 font-mono-num mt-1.5">
            {formatINR(data?.monthlySales ?? 0)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs text-slate-500">Total GST Collected</div>
          <div className="font-display text-2xl font-bold text-blue-900 font-mono-num mt-1.5">
            {formatINR(data?.gstCollected ?? 0)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs text-slate-500">Collection Rate</div>
          <div className="font-display text-2xl font-bold text-emerald-700 font-mono-num mt-1.5">
            {collectionRate}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs text-slate-500">Overdue Receivables</div>
          <div className="font-display text-2xl font-bold text-red-700 font-mono-num mt-1.5">
            {formatINR(data?.overdueAmount ?? 0)}
          </div>
        </div>
      </div>

      {/* Top Customers & Payment Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-base font-bold text-slate-900 mb-4">
            Top Customers by Revenue
          </h2>
          {!data || data.topCustomers.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Customer revenue rankings will appear once you create invoices.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 text-left font-medium">Customer</th>
                    <th className="py-2 text-right font-medium">Invoices</th>
                    <th className="py-2 text-right font-medium">Billed</th>
                    <th className="py-2 text-right font-medium">Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.topCustomers.map((c) => (
                    <tr key={c.name}>
                      <td className="py-3 font-medium text-slate-900">
                        {c.name}
                      </td>
                      <td className="py-3 text-right font-mono-num text-slate-600">
                        {c.invoices}
                      </td>
                      <td className="py-3 text-right font-mono-num font-semibold text-slate-900">
                        {formatINR(c.billed)}
                      </td>
                      <td className="py-3 text-right font-mono-num text-amber-700">
                        {formatINR(c.pending)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Payments by Method
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Breakdown across UPI, Bank Transfer, Cash & Cards
            </p>
          </div>

          {methodEntries.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No recorded payments yet.
            </p>
          ) : (
            <div className="space-y-3">
              {methodEntries.map(([method, amt]) => (
                <div
                  key={method}
                  className="flex items-center justify-between text-sm py-2 border-b border-slate-100 last:border-none"
                >
                  <span className="font-medium text-slate-700">{method}</span>
                  <span className="font-mono-num font-bold text-slate-900">
                    {formatINR(amt)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {!isPro && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                <div className="font-semibold text-slate-900 inline-flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5 text-amber-600" />
                  <span>GSTR-1 Tax Summary</span>
                </div>
                <p className="mt-0.5">
                  Upgrade to Pro for automated GST filing breakdowns & unlimited history.
                </p>
              </div>
              <button
                type="button"
                onClick={onUpgradeClick}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Go Pro
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
