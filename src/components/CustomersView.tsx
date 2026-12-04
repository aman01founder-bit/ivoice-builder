import React, { useMemo, useState } from 'react';
import {
  FilePlus2,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { formatINR } from '../lib/invoiceMath.ts';
import type { CustomerRecord, InvoiceRecord } from '../types/billing.ts';

interface CustomersViewProps {
  customers: CustomerRecord[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onCreateInvoiceForCustomer: (customer: CustomerRecord) => void;
  onPreviewInvoice: (invoice: InvoiceRecord) => void;
}

export function CustomersView({
  customers,
  loading,
  onRefresh,
  onCreateInvoiceForCustomer,
  onPreviewInvoice,
}: CustomersViewProps) {
  const { apiFetch } = useAuth();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<{
    customer: CustomerRecord;
    invoices: InvoiceRecord[];
  } | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.gstin.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setGstin('');
    setNotes('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (c: CustomerRecord) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone);
    setEmail(c.email);
    setAddress(c.address);
    setGstin(c.gstin);
    setNotes(c.notes);
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Customer name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body = JSON.stringify({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        gstin: gstin.trim().toUpperCase(),
        notes: notes.trim(),
      });
      if (editing) {
        await apiFetch(`/api/customers/${editing.id}`, { method: 'PUT', body });
      } else {
        await apiFetch('/api/customers', { method: 'POST', body });
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Could not save customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: CustomerRecord) => {
    try {
      await apiFetch(`/api/customers/${c.id}`, { method: 'DELETE' });
      if (selectedHistory?.customer.id === c.id) {
        setSelectedHistory(null);
      }
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Could not delete customer.');
    }
  };

  const openHistory = async (c: CustomerRecord) => {
    try {
      const res = await apiFetch<{
        customer: CustomerRecord;
        invoices: InvoiceRecord[];
      }>(`/api/customers/${c.id}`);
      setSelectedHistory(res);
    } catch (err: any) {
      setError(err?.message || 'Could not load customer history.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Customers
          </h1>
          <p className="text-sm text-slate-500">
            Save buyer details, GSTIN, and inspect per-customer billing history.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Add Customer</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4">
        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, or GSTIN..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-40 rounded-2xl border border-slate-200 bg-white animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">
            {customers.length === 0
              ? 'No customers saved yet. Add your first customer for quick 1-tap billing.'
              : 'No matching customers found.'}
          </p>
          {customers.length === 0 && (
            <button
              type="button"
              onClick={openAdd}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 cursor-pointer"
            >
              Add First Customer
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((c) => (
            <div
              key={c.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => openHistory(c)}
                    className="text-left group cursor-pointer min-w-0"
                  >
                    <h3 className="font-display text-base font-bold text-slate-900 group-hover:text-blue-900 truncate">
                      {c.name}
                    </h3>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {[c.phone, c.email].filter(Boolean).join(' · ') ||
                        'No contact info'}
                    </div>
                  </button>
                  <div className="h-9 w-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                    <User className="h-4 w-4" />
                  </div>
                </div>

                {c.gstin && (
                  <div className="mt-2 text-xs font-mono-num text-slate-700">
                    GSTIN: {c.gstin}
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-slate-400">Invoices</div>
                    <div className="font-mono-num font-bold text-slate-900 mt-0.5">
                      {c.invoiceCount ?? 0}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Billed</div>
                    <div className="font-mono-num font-bold text-slate-900 mt-0.5">
                      {formatINR(c.totalBilled ?? 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Pending</div>
                    <div className="font-mono-num font-bold text-amber-700 mt-0.5">
                      {formatINR(c.pendingAmount ?? 0)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => onCreateInvoiceForCustomer(c)}
                  className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold hover:bg-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  <span>New Bill</span>
                </button>
                <button
                  type="button"
                  onClick={() => openHistory(c)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  History
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(c)}
                  aria-label="Edit customer"
                  className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(c)}
                  aria-label="Delete customer"
                  className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editing ? 'Edit Customer' : 'Add Customer'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Customer / Business Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  GSTIN (Optional)
                </label>
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="27AABCU9603R1ZM"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono-num uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Billing Address
                </label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Invoice History Modal */}
      {selectedHistory && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl max-h-[88vh] overflow-y-auto p-6">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {selectedHistory.customer.name}
                </h2>
                <p className="text-xs text-slate-500">
                  {[
                    selectedHistory.customer.phone,
                    selectedHistory.customer.gstin
                      ? `GSTIN: ${selectedHistory.customer.gstin}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Invoice history'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHistory(null)}
                className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedHistory.invoices.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm text-slate-500">
                  No invoices billed to this customer yet.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const c = selectedHistory.customer;
                    setSelectedHistory(null);
                    onCreateInvoiceForCustomer(c);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                >
                  Create Invoice
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 mt-2">
                {selectedHistory.invoices.map((inv) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => {
                      setSelectedHistory(null);
                      onPreviewInvoice(inv);
                    }}
                    className="w-full py-3 px-2 -mx-2 rounded-xl hover:bg-slate-50 flex items-center justify-between text-left cursor-pointer"
                  >
                    <div>
                      <div className="font-mono-num text-sm font-bold text-slate-900">
                        {inv.invoiceNumber}
                      </div>
                      <div className="text-xs text-slate-500">
                        {inv.invoiceDate} · Due {inv.dueDate}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono-num text-sm font-bold text-slate-900">
                        {formatINR(inv.totalAmount)}
                      </div>
                      <div className="text-xs capitalize text-slate-500">
                        {inv.status}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
