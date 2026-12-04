import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Crown,
  FilePlus2,
  FileText,
  Home,
  Receipt,
  Settings,
  Users,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { InvoicesView } from './components/InvoicesView.tsx';
import { CustomersView } from './components/CustomersView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { InvoiceEditor } from './components/InvoiceEditor.tsx';
import { InvoicePreviewModal } from './components/InvoicePreviewModal.tsx';
import { PaymentModal } from './components/PaymentModal.tsx';
import { UpgradeModal } from './components/UpgradeModal.tsx';
import type {
  CustomerRecord,
  DashboardData,
  InvoiceRecord,
} from './types/billing.ts';

type TabId = 'home' | 'invoices' | 'customers' | 'reports' | 'settings';

const NAV_ITEMS: { id: TabId; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'invoices', label: 'Invoices', icon: Receipt },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function BillEasyShell() {
  const { user, profile, loading, apiFetch, refreshWorkspace } = useAuth();

  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(
    null
  );
  const [prefillCustomer, setPrefillCustomer] =
    useState<CustomerRecord | null>(null);

  const [previewInvoice, setPreviewInvoice] = useState<InvoiceRecord | null>(
    null
  );
  const [paymentInvoice, setPaymentInvoice] = useState<InvoiceRecord | null>(
    null
  );
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  const fetchAllData = useCallback(async () => {
    if (!user) return;
    setDataLoading(true);
    try {
      const [dashRes, invRes, custRes] = await Promise.all([
        apiFetch<DashboardData>('/api/dashboard'),
        apiFetch<{ invoices: InvoiceRecord[] }>('/api/invoices'),
        apiFetch<{ customers: CustomerRecord[] }>('/api/customers'),
      ]);
      setDashboard(dashRes);
      setInvoices(invRes.invoices);
      setCustomers(custRes.customers);
    } catch (err) {
      console.error('Data load failed:', err);
    } finally {
      setDataLoading(false);
    }
  }, [user, apiFetch]);

  useEffect(() => {
    if (user) {
      fetchAllData();
    } else {
      setDashboard(null);
      setInvoices([]);
      setCustomers([]);
    }
  }, [user, fetchAllData]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="h-10 w-10 rounded-xl bg-blue-900 text-white flex items-center justify-center mx-auto">
            <FileText className="h-5 w-5" />
          </div>
          <p className="text-sm text-slate-600 font-medium">
            Loading BillEasy workspace...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const openCreateInvoice = (customer?: CustomerRecord) => {
    setEditingInvoice(null);
    setPrefillCustomer(customer || null);
    setEditorOpen(true);
  };

  const openEditInvoice = (inv: InvoiceRecord) => {
    setPreviewInvoice(null);
    setPrefillCustomer(null);
    setEditingInvoice(inv);
    setEditorOpen(true);
  };

  const handleInvoiceSaved = async (saved: InvoiceRecord) => {
    setEditorOpen(false);
    setEditingInvoice(null);
    setPrefillCustomer(null);
    await Promise.all([fetchAllData(), refreshWorkspace()]);
    setPreviewInvoice(saved);
  };

  const handlePaymentUpdated = async () => {
    await fetchAllData();
    if (previewInvoice) {
      const updated = await apiFetch<{ invoice: InvoiceRecord }>(
        `/api/invoices/${previewInvoice.id}`
      );
      setPreviewInvoice(updated.invoice);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Left Navigation Rail */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 p-5 justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-1">
            <div className="h-9 w-9 rounded-xl bg-blue-900 text-white flex items-center justify-center shrink-0">
              <FileText className="h-4 w-4" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              BillEasy
            </span>
          </div>

          <button
            type="button"
            onClick={() => openCreateInvoice()}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>Create Invoice</span>
          </button>

          <nav className="space-y-1" aria-label="Primary Navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = !editorOpen && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setEditorOpen(false);
                    setActiveTab(item.id);
                  }}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-50 text-blue-900 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-slate-100">
          {!user.isPro && (
            <button
              type="button"
              onClick={() => setUpgradeOpen(true)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Crown className="h-3.5 w-3.5 text-amber-400" />
              <span>Upgrade to Pro · ₹99</span>
            </button>
          )}
          <div className="px-1 text-xs text-slate-500 truncate">
            {profile?.businessName || user.displayName || user.email}
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar (Compact <= 56px) */}
      <header className="no-print lg:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-blue-900 text-white flex items-center justify-center">
            <FileText className="h-4 w-4" />
          </div>
          <span className="font-display text-base font-bold text-slate-900">
            BillEasy
          </span>
        </div>

        <button
          type="button"
          onClick={() => openCreateInvoice()}
          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-blue-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          <span>New Bill</span>
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {editorOpen ? (
            <InvoiceEditor
              existingInvoice={editingInvoice}
              initialCustomer={prefillCustomer}
              customers={customers}
              onCancel={() => {
                setEditorOpen(false);
                setEditingInvoice(null);
                setPrefillCustomer(null);
              }}
              onSaved={handleInvoiceSaved}
              onUpgradeRequest={() => setUpgradeOpen(true)}
            />
          ) : activeTab === 'home' ? (
            <DashboardView
              data={dashboard}
              loading={dataLoading}
              onCreateInvoice={() => openCreateInvoice()}
              onPreviewInvoice={(inv) => setPreviewInvoice(inv)}
              onViewAllInvoices={() => setActiveTab('invoices')}
              onUpgradeClick={() => setUpgradeOpen(true)}
            />
          ) : activeTab === 'invoices' ? (
            <InvoicesView
              invoices={invoices}
              loading={dataLoading}
              onCreateInvoice={() => openCreateInvoice()}
              onPreviewInvoice={(inv) => setPreviewInvoice(inv)}
              onEditInvoice={openEditInvoice}
              onRecordPayment={(inv) => setPaymentInvoice(inv)}
              onRefresh={fetchAllData}
              onUpgradeClick={() => setUpgradeOpen(true)}
            />
          ) : activeTab === 'customers' ? (
            <CustomersView
              customers={customers}
              loading={dataLoading}
              onRefresh={fetchAllData}
              onCreateInvoiceForCustomer={(c) => openCreateInvoice(c)}
              onPreviewInvoice={(inv) => setPreviewInvoice(inv)}
            />
          ) : activeTab === 'reports' ? (
            <ReportsView
              data={dashboard}
              invoices={invoices}
              onUpgradeClick={() => setUpgradeOpen(true)}
            />
          ) : (
            <SettingsView onUpgradeClick={() => setUpgradeOpen(true)} />
          )}
        </div>
      </main>

      {/* Mobile Fixed 5-Tab Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = !editorOpen && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setEditorOpen(false);
                setActiveTab(item.id);
              }}
              className={`h-full flex flex-col items-center justify-center gap-1 cursor-pointer ${
                active ? 'text-blue-900 font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[11px] leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {previewInvoice && (
        <InvoicePreviewModal
          invoice={previewInvoice}
          profile={profile}
          isPro={user.isPro}
          onClose={() => setPreviewInvoice(null)}
          onEdit={openEditInvoice}
          onRecordPayment={(inv) => setPaymentInvoice(inv)}
          onUpgradeRequest={() => setUpgradeOpen(true)}
        />
      )}

      {paymentInvoice && (
        <PaymentModal
          invoice={paymentInvoice}
          onClose={() => setPaymentInvoice(null)}
          onUpdated={handlePaymentUpdated}
        />
      )}

      {upgradeOpen && (
        <UpgradeModal
          onClose={() => setUpgradeOpen(false)}
          onUpgraded={async () => {
            await refreshWorkspace();
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BillEasyShell />
    </AuthProvider>
  );
}
