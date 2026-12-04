import React, { useEffect, useState } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { formatINR, round2 } from '../lib/invoiceMath.ts';
import type { InvoiceRecord, PaymentRecord } from '../types/billing.ts';

interface PaymentModalProps {
  invoice: InvoiceRecord;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

const METHODS = ['UPI', 'Bank Transfer', 'Cash', 'Card', 'Cheque'];

export function PaymentModal({
  invoice,
  onClose,
  onUpdated,
}: PaymentModalProps) {
  const { apiFetch } = useAuth();
  const total = Number(invoice.totalAmount) || 0;
  const paid = Number(invoice.paidAmount) || 0;
  const remaining = round2(Math.max(0, total - paid));

  const [amount, setAmount] = useState(String(remaining));
  const [method, setMethod] = useState('UPI');
  const [reference, setReference] = useState('');
  const [paymentDate, setPaymentDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState('');
  const [history, setHistory] = useState<PaymentRecord[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<{ invoice: InvoiceRecord; payments: PaymentRecord[] }>(
      `/api/invoices/${invoice.id}`
    )
      .then((res) => {
        if (active) setHistory(res.payments || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiFetch, invoice.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const numAmt = Number(amount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      setError('Enter a valid payment amount greater than zero.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/api/invoices/${invoice.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: numAmt,
          method,
          reference,
          paymentDate,
          notes,
        }),
      });
      await onUpdated();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not record payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Record Payment
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {invoice.invoiceNumber} · {invoice.customerName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 my-4 bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
          <div>
            <div className="text-[11px] text-slate-500">Total</div>
            <div className="font-mono-num text-sm font-bold text-slate-900 mt-0.5">
              {formatINR(total)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Paid</div>
            <div className="font-mono-num text-sm font-bold text-emerald-700 mt-0.5">
              {formatINR(paid)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Pending</div>
            <div className="font-mono-num text-sm font-bold text-blue-900 mt-0.5">
              {formatINR(remaining)}
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        {remaining > 0 ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Amount Received (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={remaining}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Date
                </label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Method
                </label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  UTR / Reference (Optional)
                </label>
                <input
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="e.g. UPI Ref 4129..."
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Advance or installment note"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Save Payment'}
              </button>
            </div>
          </form>
        ) : (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-2.5 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>This invoice has been paid in full.</span>
          </div>
        )}

        {history.length > 0 && (
          <div className="mt-6 pt-4 border-t border-slate-200">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
              Payment History
            </h3>
            <div className="divide-y divide-slate-100">
              {history.map((p) => (
                <div
                  key={p.id}
                  className="py-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-medium text-slate-800">
                      {p.method}
                      {p.reference ? ` · ${p.reference}` : ''}
                    </div>
                    <div className="text-slate-500">{p.paymentDate}</div>
                  </div>
                  <div className="font-mono-num font-semibold text-emerald-700">
                    +{formatINR(p.amount)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
