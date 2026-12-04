import { useState } from 'react';
import { Check, Crown, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface UpgradeModalProps {
  onClose: () => void;
  onUpgraded: () => Promise<void>;
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as any).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function UpgradeModal({ onClose, onUpgraded }: UpgradeModalProps) {
  const { user, apiFetch } = useAuth();
  const [selectedPlan, setSelectedPlan] = useState<'pro_monthly' | 'pro_yearly'>(
    'pro_yearly'
  );
  const [processing, setProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCheckout = async () => {
    setError(null);
    setStatusMessage(null);
    setProcessing(true);

    try {
      const orderRes = await apiFetch<{
        configured: boolean;
        keyId: string;
        orderId: string;
        amount: number;
        currency: string;
        plan: 'pro_monthly' | 'pro_yearly';
      }>('/api/subscription/create-order', {
        method: 'POST',
        body: JSON.stringify({ plan: selectedPlan }),
      });

      const loaded = await loadRazorpayScript();
      if (!loaded || !(window as any).Razorpay) {
        setError('Could not load Razorpay Checkout. Check your network connection.');
        setProcessing(false);
        return;
      }

      const options = {
        key: orderRes.keyId,
        amount: orderRes.amount,
        currency: orderRes.currency,
        name: 'BillEasy – Invoice Maker',
        description:
          selectedPlan === 'pro_yearly'
            ? 'BillEasy Pro (Yearly)'
            : 'BillEasy Pro (Monthly)',
        order_id: orderRes.orderId,
        prefill: {
          name: user?.displayName || '',
          email: user?.email || '',
        },
        theme: { color: '#1E3A8A' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await apiFetch('/api/subscription/verify', {
              method: 'POST',
              body: JSON.stringify({
                ...response,
                plan: selectedPlan,
              }),
            });
            await onUpgraded();
            setStatusMessage('BillEasy Pro is now active on your account.');
          } catch (verifyErr: any) {
            setError(
              verifyErr?.message || 'Payment verification failed. Contact support.'
            );
          } finally {
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: () => setProcessing(false),
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (err: any) {
      setError(err?.message || 'Unable to start Razorpay checkout.');
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-900 text-white flex items-center justify-center shrink-0">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Upgrade to BillEasy Pro
              </h2>
              <p className="text-sm text-slate-500">
                Built for growing Indian businesses & frequent invoicing.
              </p>
            </div>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
          <button
            type="button"
            onClick={() => setSelectedPlan('pro_monthly')}
            className={`text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
              selectedPlan === 'pro_monthly'
                ? 'border-blue-900 bg-blue-50/40 ring-1 ring-blue-900'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-xs font-semibold text-slate-500">
              Monthly Plan
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="font-display text-2xl font-bold text-slate-900 font-mono-num">
                ₹99
              </span>
              <span className="text-xs text-slate-500">/ month</span>
            </div>
            <p className="text-xs text-slate-600 mt-1.5">
              Flexible monthly billing via UPI, Card, or Netbanking.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setSelectedPlan('pro_yearly')}
            className={`text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
              selectedPlan === 'pro_yearly'
                ? 'border-blue-900 bg-blue-50/40 ring-1 ring-blue-900'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-blue-900">Yearly Plan</span>
              <span className="font-semibold text-emerald-700">Save 41%</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="font-display text-2xl font-bold text-slate-900 font-mono-num">
                ₹699
              </span>
              <span className="text-xs text-slate-500">/ year</span>
            </div>
            <p className="text-xs text-slate-600 mt-1.5">
              Works out to ₹58/month. Full year of unlimited invoicing.
            </p>
          </button>
        </div>

        <div className="mt-6 border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 text-left font-semibold text-slate-700">
                  Feature
                </th>
                <th className="py-2.5 px-4 text-center font-semibold text-slate-600">
                  Free
                </th>
                <th className="py-2.5 px-4 text-center font-semibold text-blue-900">
                  Pro
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                ['Monthly Invoices', 'Up to 5 / month', 'Unlimited'],
                ['Invoice Templates', '2 Basic', 'All 5 (incl. GST Invoice)'],
                ['PDF Watermark', 'BillEasy footer', 'No watermark'],
                ['Ads', 'Banner on dashboard', 'Zero ads'],
                ['Branding & Cloud Sync', 'Basic', 'Full logo, signature & sync'],
              ].map(([feat, freeVal, proVal]) => (
                <tr key={feat}>
                  <td className="py-2.5 px-4 font-medium text-slate-800">
                    {feat}
                  </td>
                  <td className="py-2.5 px-4 text-center text-slate-500">
                    {freeVal}
                  </td>
                  <td className="py-2.5 px-4 text-center font-semibold text-slate-900">
                    <span className="inline-flex items-center gap-1">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      {proVal}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
            {error}
          </div>
        )}

        {statusMessage && (
          <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 font-medium">
            {statusMessage}
          </div>
        )}

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            Secured by Razorpay · Instant activation
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={processing || Boolean(user?.isPro)}
              onClick={handleCheckout}
              className="flex-1 sm:flex-none min-h-[44px] px-5 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {user?.isPro
                ? 'Pro Active'
                : processing
                  ? 'Opening Razorpay...'
                  : `Pay ${selectedPlan === 'pro_yearly' ? '₹699' : '₹99'} with Razorpay`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
