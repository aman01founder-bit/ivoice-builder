import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface InvoiceLineItem {
  id: string;
  name: string;
  hsnSac?: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountPercent: number;
  gstRate: number;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  authProvider: text('auth_provider').notNull().default('google'),
  passwordHash: text('password_hash'),
  plan: text('plan').notNull().default('free'),
  planExpiresAt: timestamp('plan_expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const businessProfiles = pgTable('business_profiles', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  businessName: text('business_name').notNull().default(''),
  ownerName: text('owner_name').notNull().default(''),
  logoDataUrl: text('logo_data_url').notNull().default(''),
  signatureDataUrl: text('signature_data_url').notNull().default(''),
  address: text('address').notNull().default(''),
  state: text('state').notNull().default(''),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  gstin: text('gstin').notNull().default(''),
  bankName: text('bank_name').notNull().default(''),
  accountNumber: text('account_number').notNull().default(''),
  ifscCode: text('ifsc_code').notNull().default(''),
  upiId: text('upi_id').notNull().default(''),
  invoicePrefix: text('invoice_prefix').notNull().default('INV'),
  nextInvoiceNumber: integer('next_invoice_number').notNull().default(1),
  defaultTerms: text('default_terms')
    .notNull()
    .default('Payment is due within 15 days. Thank you for your business.'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  address: text('address').notNull().default(''),
  gstin: text('gstin').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  customerId: integer('customer_id').references(() => customers.id, {
    onDelete: 'set null',
  }),
  invoiceNumber: text('invoice_number').notNull(),
  invoiceDate: text('invoice_date').notNull(),
  dueDate: text('due_date').notNull(),
  templateId: text('template_id').notNull().default('classic'),
  accentColor: text('accent_color').notNull().default('#1E3A8A'),
  isGstInvoice: boolean('is_gst_invoice').notNull().default(true),
  supplyType: text('supply_type').notNull().default('intra'),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull().default(''),
  customerEmail: text('customer_email').notNull().default(''),
  customerAddress: text('customer_address').notNull().default('') ,
  customerGstin: text('customer_gstin').notNull().default(''),
  itemsJson: jsonb('items_json').$type<InvoiceLineItem[]>().notNull(),
  discountType: text('discount_type').notNull().default('flat'),
  discountValue: numeric('discount_value', { precision: 12, scale: 2 })
    .notNull()
    .default('0'),
  additionalCharges: numeric('additional_charges', { precision: 12, scale: 2 })
    .notNull()
    .default('0'),
  additionalChargesLabel: text('additional_charges_label')
    .notNull()
    .default('Additional Charges'),
  subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
  discountAmount: numeric('discount_amount', { precision: 12, scale: 2 })
    .notNull()
    .default('0'),
  gstTotal: numeric('gst_total', { precision: 12, scale: 2 })
    .notNull()
    .default('0'),
  totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
  paidAmount: numeric('paid_amount', { precision: 12, scale: 2 })
    .notNull()
    .default('0'),
  status: text('status').notNull().default('unpaid'),
  notes: text('notes').notNull().default(''),
  terms: text('terms').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  invoiceId: integer('invoice_id')
    .references(() => invoices.id, { onDelete: 'cascade' })
    .notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  method: text('method').notNull().default('UPI'),
  reference: text('reference').notNull().default(''),
  paymentDate: text('payment_date').notNull(),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subscriptions = pgTable('subscriptions', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  plan: text('plan').notNull(),
  amountInr: integer('amount_inr').notNull(),
  razorpayOrderId: text('razorpay_order_id').notNull().default(''),
  razorpayPaymentId: text('razorpay_payment_id').notNull().default(''),
  status: text('status').notNull().default('created'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  businessProfile: one(businessProfiles, {
    fields: [users.uid],
    references: [businessProfiles.userUid],
  }),
  customers: many(customers),
  invoices: many(invoices),
  payments: many(payments),
  subscriptions: many(subscriptions),
}));

export const customersRelations = relations(customers, ({ one, many }) => ({
  owner: one(users, {
    fields: [customers.userUid],
    references: [users.uid],
  }),
  invoices: many(invoices),
}));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  owner: one(users, {
    fields: [invoices.userUid],
    references: [users.uid],
  }),
  customer: one(customers, {
    fields: [invoices.customerId],
    references: [customers.id],
  }),
  payments: many(payments),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  owner: one(users, {
    fields: [payments.userUid],
    references: [users.uid],
  }),
  invoice: one(invoices, {
    fields: [payments.invoiceId],
    references: [invoices.id],
  }),
}));
