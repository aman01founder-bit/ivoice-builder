import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  Lock,
  Plus,
  Save,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  ALLOWED_GST_RATES,
  calculateInvoiceTotals,
  formatINR,
} from '../lib/invoiceMath.ts';
import {
  InvoiceDocument,
  TEMPLATE_CATALOG,
} from './InvoiceTemplates.tsx';
import type { InvoiceLineItem } from '../db/schema.ts';
import type {
  CustomerRecord,
  InvoiceRecord,
  TemplateId,
} from '../types/billing.ts';

interface InvoiceEditorProps {
  existingInvoice?: InvoiceRecord | null;
  initialCustomer?: CustomerRecord | null;
  customers: CustomerRecord[];
  onCancel: () => void;
  onSaved: (invoice: InvoiceRecord) => Promise<void>;
  onUpgradeRequest: () => void;
}

const UNITS = ['pcs', 'hrs', 'days', 'kg', 'box', 'service', 'month'];
const ACCENT_SWATCHES = ['#1E3A8A', '#0F172A', '#0369A1', '#047857', '#B45309'];

function makeNewItem(index: number): InvoiceLineItem {
  return {
    id: `item_${Date.now()}_${index}`,
    name: '',
    hsnSac: '',
    quantity: 1,
    unit: 'pcs',
    unitPrice: 0,
    discountPercent: 0,
    gstRate: 18,
  };
}

export function InvoiceEditor({
  existingInvoice,
  initialCustomer,
  customers,
  onCancel,
  onSaved,
  onUpgradeRequest,
}: InvoiceEditorProps) {
  const { user, profile, apiFetch } = useAuth();
  const isPro = Boolean(user?.isPro);
  const isEditing = Boolean(existingInvoice);

  const defaultInvoiceNumber = useMemo(() => {
    if (existingInvoice) return existingInvoice.invoiceNumber;
    const prefix = profile?.invoicePrefix || 'INV';
    const num = String(profile?.nextInvoiceNumber || 1).padStart(4, '0');
    return `${prefix}-${num}`;
  }, [existingInvoice, profile]);

  const today = new Date().toISOString().slice(0, 10);
  const defaultDue = new Date(Date.now() + 15 * 86400000)
    .toISOString()
    .slice(0, 10);

  const [invoiceNumber, setInvoiceNumber] = useState(defaultInvoiceNumber);
  const [invoiceDate, setInvoiceDate] = useState(
    existingInvoice?.invoiceDate || today
  );
  const [dueDate, setDueDate] = useState(
    existingInvoice?.dueDate || defaultDue
  );
  const [templateId, setTemplateId] = useState<TemplateId>(
    existingInvoice?.templateId || 'classic'
  );
  const [accentColor, setAccentColor] = useState(
    existingInvoice?.accentColor || '#1E3A8A'
  );
  const [isGstInvoice, setIsGstInvoice] = useState(
    existingInvoice ? existingInvoice.isGstInvoice : true
  );
  const [supplyType, setSupplyType] = useState<'intra' | 'inter'>(
    existingInvoice?.supplyType || 'intra'
  );

  const [customerId, setCustomerId] = useState<number | null>(
    existingInvoice?.customerId ?? initialCustomer?.id ?? null
  );
  const [customerName, setCustomerName] = useState(
    existingInvoice?.customerName || initialCustomer?.name || ''
  );
  const [customerPhone, setCustomerPhone] = useState(
    existingInvoice?.customerPhone || initialCustomer?.phone || ''
  );
  const [customerEmail, setCustomerEmail] = useState(
    existingInvoice?.customerEmail || initialCustomer?.email || ''
  );
  const [customerAddress, setCustomerAddress] = useState(
    existingInvoice?.customerAddress || initialCustomer?.address || ''
  );
  const [customerGstin, setCustomerGstin] = useState(
    existingInvoice?.customerGstin || initialCustomer?.gstin || ''
  );
  const [saveCustomerToDirectory, setSaveCustomerToDirectory] = useState(false);

  const [items, setItems] = useState<InvoiceLineItem[]>(
    existingInvoice?.itemsJson?.length
      ? existingInvoice.itemsJson
      : [makeNewItem(1)]
  );
  const [discountType, setDiscountType] = useState<'flat' | 'percent'>(
    existingInvoice?.discountType || 'flat'
  );
  const [discountValue, setDiscountValue] = useState(
    existingInvoice ? Number(existingInvoice.discountValue) : 0
  );
  const [additionalChargesLabel, setAdditionalChargesLabel] = useState(
    existingInvoice?.additionalChargesLabel || 'Shipping & Handling'
  );
  const [additionalCharges, setAdditionalCharges] = useState(
    existingInvoice ? Number(existingInvoice.additionalCharges) : 0
  );
  const [notes, setNotes] = useState(existingInvoice?.notes || '');
  const [terms, setTerms] = useState(
    existingInvoice?.terms ||
      profile?.defaultTerms ||
      'Payment is due within 15 days. Thank you for your business.'
  );

  const [showLivePreview, setShowLivePreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totals = useMemo(
    () =>
      calculateInvoiceTotals({
        items,
        isGstInvoice,
        supplyType,
        discountType,
        discountValue,
        additionalCharges,
      }),
    [
      items,
      isGstInvoice,
      supplyType,
      discountType,
      discountValue,
      additionalCharges,
    ]
  );

  const handleSelectCustomer = (rawId: string) => {
    if (!rawId) {
      setCustomerId(null);
      return;
    }
    const idNum = Number(rawId);
    const found = customers.find((c) => c.id === idNum);
    if (found) {
      setCustomerId(found.id);
      setCustomerName(found.name);
      setCustomerPhone(found.phone);
      setCustomerEmail(found.email);
      setCustomerAddress(found.address);
      setCustomerGstin(found.gstin);
      setSaveCustomerToDirectory(false);
    }
  };

  const updateItem = (index: number, patch: Partial<InvoiceLineItem>) => {
    setItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const addItem = () => {
    setItems((prev) => [...prev, makeNewItem(prev.length + 1)]);
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async (markAsPaid = false) => {
    setError(null);
    if (!invoiceNumber.trim()) {
      setError('Invoice number is required.');
      return;
    }
    if (!customerName.trim()) {
      setError('Customer name is required.');
      return;
    }
    const validItems = items.filter((it) => it.name.trim().length > 0);
    if (validItems.length === 0) {
      setError('Please enter at least one product or service name.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        customerId,
        saveCustomerToDirectory: !customerId && saveCustomerToDirectory,
        invoiceNumber: invoiceNumber.trim(),
        invoiceDate,
        dueDate,
        templateId,
        accentColor,
        isGstInvoice,
        supplyType,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim(),
        customerAddress: customerAddress.trim(),
        customerGstin: customerGstin.trim().toUpperCase(),
        items: validItems,
        discountType,
        discountValue,
        additionalCharges,
        additionalChargesLabel: additionalChargesLabel.trim(),
        notes: notes.trim(),
        terms: terms.trim(),
        markAsPaid,
      };

      const res = isEditing
        ? await apiFetch<{ invoice: InvoiceRecord }>(
            `/api/invoices/${existingInvoice!.id}`,
            {
              method: 'PUT',
              body: JSON.stringify(payload),
            }
          )
        : await apiFetch<{ invoice: InvoiceRecord }>('/api/invoices', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      await onSaved(res.invoice);
    } catch (err: any) {
      if (
        err?.code === 'PLAN_LIMIT_REACHED' ||
        err?.code === 'PRO_TEMPLATE_REQUIRED'
      ) {
        setError(err.message);
      } else {
        setError(err?.message || 'Could not save invoice.');
      }
    } finally {
      setSaving(false);
    }
  };

  const draftPreviewRecord: InvoiceRecord = {
    id: existingInvoice?.id || 0,
    userUid: user?.uid || '',
    customerId,
    invoiceNumber: invoiceNumber || 'INV-0001',
    invoiceDate,
    dueDate,
    templateId,
    accentColor,
    isGstInvoice,
    supplyType,
    customerName: customerName || 'Customer Name',
    customerPhone,
    customerEmail,
    customerAddress,
    customerGstin,
    itemsJson: items,
    discountType,
    discountValue: String(discountValue),
    additionalCharges: String(additionalCharges),
    additionalChargesLabel,
    subtotal: String(totals.subtotal),
    discountAmount: String(totals.discountAmount),
    gstTotal: String(totals.gstTotal),
    totalAmount: String(totals.totalAmount),
    paidAmount: existingInvoice?.paidAmount || '0',
    status: existingInvoice?.status || 'unpaid',
    notes,
    terms,
    createdAt: '',
    updatedAt: '',
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              {isEditing ? `Edit ${existingInvoice!.invoiceNumber}` : 'Create Invoice'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              {isGstInvoice
                ? 'GST Tax Invoice with automatic CGST/SGST/IGST calculation'
                : 'Simple Non-GST Bill'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLivePreview((prev) => !prev)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <Eye className="h-4 w-4" />
            <span>{showLivePreview ? 'Back to Editor' : 'Live Preview'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(false)}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Invoice'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-red-700"
        >
          <span>{error}</span>
          {(error.includes('Pro') || error.includes('limit')) && (
            <button
              type="button"
              onClick={onUpgradeRequest}
              className="px-3 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800 cursor-pointer"
            >
              Upgrade to Pro
            </button>
          )}
        </div>
      )}

      {showLivePreview ? (
        <div className="bg-slate-200/70 rounded-2xl p-4 sm:p-8 overflow-x-auto">
          <InvoiceDocument
            invoice={draftPreviewRecord}
            profile={profile}
            isPro={isPro}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Main Left Form */}
          <div className="xl:col-span-8 space-y-6">
            {/* Invoice Details & GST Settings */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Invoice Metadata
                </h2>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setIsGstInvoice(true)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isGstInvoice
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    GST Invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsGstInvoice(false)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      !isGstInvoice
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Non-GST
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Invoice Number
                  </label>
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Invoice Date
                  </label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {isGstInvoice && (
                <div className="pt-2 flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-medium text-slate-700">
                    GST Supply Type:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSupplyType('intra')}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg border font-medium cursor-pointer ${
                      supplyType === 'intra'
                        ? 'border-blue-900 bg-blue-50 text-blue-900'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Intra-State (CGST + SGST)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSupplyType('inter')}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg border font-medium cursor-pointer ${
                      supplyType === 'inter'
                        ? 'border-blue-900 bg-blue-50 text-blue-900'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Inter-State (IGST)
                  </button>
                </div>
              )}
            </section>

            {/* Customer Details */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Customer Details
                </h2>
                {customers.length > 0 && (
                  <select
                    value={customerId ?? ''}
                    onChange={(e) => handleSelectCustomer(e.target.value)}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">Select saved customer...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.phone ? `(${c.phone})` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Customer / Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Sharma Electronics"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Phone Number (for WhatsApp)
                  </label>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Customer Email
                  </label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="billing@client.in"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Customer GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    value={customerGstin}
                    onChange={(e) =>
                      setCustomerGstin(e.target.value.toUpperCase())
                    }
                    placeholder="e.g. 27AABCU9603R1ZM"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono-num uppercase focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Billing Address
                </label>
                <textarea
                  rows={2}
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="Street, City, State, PIN"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {!customerId && (
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveCustomerToDirectory}
                    onChange={(e) =>
                      setSaveCustomerToDirectory(e.target.checked)
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-900 focus:ring-blue-600"
                  />
                  <span>Save this customer to my directory for future invoices</span>
                </label>
              )}
            </section>

            {/* Line Items */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Products & Services
                </h2>
                <button
                  type="button"
                  onClick={addItem}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold hover:bg-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Item</span>
                </button>
              </div>

              <div className="space-y-4">
                {items.map((item, idx) => {
                  const calcItem = totals.items[idx];
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Product / Service Name *
                            </label>
                            <input
                              type="text"
                              value={item.name}
                              onChange={(e) =>
                                updateItem(idx, { name: e.target.value })
                              }
                              placeholder="e.g. Website Design or Cotton Saree"
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </div>
                          {isGstInvoice && (
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                HSN / SAC Code
                              </label>
                              <input
                                type="text"
                                value={item.hsnSac || ''}
                                onChange={(e) =>
                                  updateItem(idx, { hsnSac: e.target.value })
                                }
                                placeholder="e.g. 9983"
                                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                              />
                            </div>
                          )}
                        </div>

                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            aria-label="Remove item"
                            className="mt-5 min-h-[40px] min-w-[40px] rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Qty
                          </label>
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={item.quantity}
                            onChange={(e) =>
                              updateItem(idx, {
                                quantity: Math.max(0, Number(e.target.value)),
                              })
                            }
                            className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Unit
                          </label>
                          <select
                            value={item.unit}
                            onChange={(e) =>
                              updateItem(idx, { unit: e.target.value })
                            }
                            className="w-full min-h-[42px] px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                          >
                            {UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Price / Unit (₹)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unitPrice}
                            onChange={(e) =>
                              updateItem(idx, {
                                unitPrice: Math.max(0, Number(e.target.value)),
                              })
                            }
                            className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Discount (%)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            value={item.discountPercent}
                            onChange={(e) =>
                              updateItem(idx, {
                                discountPercent: Math.min(
                                  100,
                                  Math.max(0, Number(e.target.value))
                                ),
                              })
                            }
                            className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </div>

                        {isGstInvoice && (
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              GST %
                            </label>
                            <select
                              value={item.gstRate}
                              onChange={(e) =>
                                updateItem(idx, {
                                  gstRate: Number(e.target.value),
                                })
                              }
                              className="w-full min-h-[42px] px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                            >
                              {ALLOWED_GST_RATES.map((rate) => (
                                <option key={rate} value={rate}>
                                  {rate}%
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      <div className="flex justify-end text-xs text-slate-600">
                        Line Total:{' '}
                        <span className="ml-1.5 font-mono-num font-bold text-slate-900">
                          {formatINR(calcItem?.lineTotal || 0)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Notes & Terms */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                Notes & Terms
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Customer Note
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Delivery within 3 working days"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Terms & Conditions
                  </label>
                  <textarea
                    rows={3}
                    value={terms}
                    onChange={(e) => setTerms(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Right Summary & Template Column */}
          <div className="xl:col-span-4 space-y-6">
            {/* Template Picker */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                Template & Style
              </h2>
              <div className="grid grid-cols-1 gap-2">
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
                      className={`text-left px-3.5 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        active
                          ? 'border-blue-900 bg-blue-50/50 text-slate-900'
                          : 'border-slate-200 hover:border-slate-300 text-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold">{tpl.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {tpl.description}
                        </div>
                      </div>
                      {locked ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 shrink-0">
                          <Lock className="h-3 w-3" /> Pro
                        </span>
                      ) : active ? (
                        <CheckCircle2 className="h-4 w-4 text-blue-900 shrink-0" />
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">
                  Brand Accent
                </span>
                <div className="flex items-center gap-2">
                  {ACCENT_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setAccentColor(swatch)}
                      aria-label={`Color ${swatch}`}
                      className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                        accentColor === swatch
                          ? 'border-slate-900 scale-110'
                          : 'border-slate-200'
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  ))}
                </div>
              </div>
            </section>

            {/* Discount, Additional Charges & Final Calculation */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                Summary & Totals
              </h2>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Overall Discount
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={discountType}
                      onChange={(e) =>
                        setDiscountType(
                          e.target.value === 'percent' ? 'percent' : 'flat'
                        )
                      }
                      className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-medium"
                    >
                      <option value="flat">₹ Flat</option>
                      <option value="percent">% Percent</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={discountValue}
                      onChange={(e) =>
                        setDiscountValue(Math.max(0, Number(e.target.value)))
                      }
                      className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Additional Charges (e.g. Delivery)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={additionalChargesLabel}
                      onChange={(e) =>
                        setAdditionalChargesLabel(e.target.value)
                      }
                      placeholder="Label"
                      className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={additionalCharges}
                      onChange={(e) =>
                        setAdditionalCharges(
                          Math.max(0, Number(e.target.value))
                        )
                      }
                      className="w-28 min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono-num">
                    {formatINR(totals.subtotal)}
                  </span>
                </div>
                {totals.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="font-mono-num">
                      -{formatINR(totals.discountAmount)}
                    </span>
                  </div>
                )}
                {isGstInvoice && (
                  <>
                    {supplyType === 'inter' ? (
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
                    <span>{additionalChargesLabel || 'Charges'}</span>
                    <span className="font-mono-num">
                      {formatINR(totals.additionalCharges)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-3 border-t border-slate-200 text-base font-bold text-slate-900">
                  <span>Final Total</span>
                  <span className="font-mono-num text-blue-900">
                    {formatINR(totals.totalAmount)}
                  </span>
                </div>
              </div>

              <div className="pt-2 space-y-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave(false)}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving
                    ? 'Saving...'
                    : isEditing
                      ? 'Update Invoice'
                      : 'Save Invoice'}
                </button>
                {!isEditing && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave(true)}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm font-semibold hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
                  >
                    Save & Mark as Paid
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
