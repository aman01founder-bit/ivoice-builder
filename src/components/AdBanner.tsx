import { Sparkles, ArrowRight } from 'lucide-react';

interface AdBannerProps {
  onUpgradeClick: () => void;
}

export function AdBanner({ onUpgradeClick }: AdBannerProps) {
  const admobClientId = import.meta.env.VITE_ADMOB_CLIENT_ID;

  return (
    <aside
      aria-label="Sponsored Banner"
      className="no-print rounded-2xl border border-slate-200 bg-white px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="h-9 w-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
          <Sparkles className="h-4 w-4 text-blue-700" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Sponsored</span>
            <span aria-hidden="true">·</span>
            <span>{admobClientId ? 'Google AdMob' : 'BillEasy Free Plan'}</span>
          </div>
          <p className="text-sm font-medium text-slate-800 truncate">
            Remove ads, unlock all 5 GST templates & create unlimited invoices with Pro at ₹99/mo.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onUpgradeClick}
        className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <span>Upgrade to Pro</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </aside>
  );
}
