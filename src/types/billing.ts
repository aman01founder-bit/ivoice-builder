import type { InvoiceLineItem } from '../db/schema.ts';

export type TemplateId = 'classic' | 'minimal' | 'modern' | 'business' | 'gst';

export interface UserAccount {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  authProvider: 'google' | 'email' | 'guest';
  plan: 'free' | 'pro_monthly' | 'pro_yearly';
  planExpiresAt: string | null;
  isPro: boolean;
}

export interface PlanQuota {
  monthlyInvoiceCount: number;
  monthlyLimit: number | null;
}

export interface BusinessProfile {
  id: number;
  userUid: string;
  businessName: string;
  ownerName: string;
  logoDataUrl: string;
  signatureDataUrl: string;
  address: string;
  state: string;
  phone: string;
  email: string;
  gstin: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  upiId: string;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  defaultTerms: string;
}

export interface CustomerRecord {
  id: number;
  userUid: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  gstin: string;
  notes: string;
  invoiceCount?: number;
  totalBilled?: number;
  pendingAmount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceRecord {
  id: number;
  userUid: string;
  customerId: number | null;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  templateId: TemplateId;
  accentColor: string;
  isGstInvoice: boolean;
  supplyType: 'intra' | 'inter';
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerAddress: string;
  customerGstin: string;
  itemsJson: InvoiceLineItem[];
  discountType: 'flat' | 'percent';
  discountValue: string;
  additionalCharges: string;
  additionalChargesLabel: string;
  subtotal: string;
  discountAmount: string;
  gstTotal: string;
  totalAmount: string;
  paidAmount: string;
  status: 'paid' | 'partial' | 'unpaid';
  notes: string;
  terms: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: number;
  invoiceId: number;
  amount: string;
  method: string;
  reference: string;
  paymentDate: string;
  notes: string;
  createdAt: string;
}

export interface MonthlyPoint {
  monthKey: string;
  label: string;
  billed: number;
  collected: number;
}

export interface DashboardData {
  totalInvoices: number;
  monthlyInvoiceCount: number;
  totalRevenue: number;
  paidAmount: number;
  pendingAmount: number;
  monthlySales: number;
  gstCollected: number;
  overdueCount: number;
  overdueAmount: number;
  monthlySeries: MonthlyPoint[];
  methodTotals: Record<string, number>;
  topCustomers: {
    name: string;
    invoices: number;
    billed: number;
    pending: number;
  }[];
  recentInvoices: InvoiceRecord[];
}
