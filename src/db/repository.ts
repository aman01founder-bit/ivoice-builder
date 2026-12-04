import crypto from 'crypto';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  businessProfiles,
  customers,
  invoices,
  payments,
  subscriptions,
  users,
  type InvoiceLineItem,
} from './schema.ts';
import {
  calculateInvoiceTotals,
  isInvoiceOverdue,
  round2,
} from '../lib/invoiceMath.ts';

export const FREE_MONTHLY_INVOICE_LIMIT = 5;
export const FREE_TEMPLATES = ['classic', 'minimal'] as const;
export const ALL_TEMPLATES = [
  'classic',
  'minimal',
  'modern',
  'business',
  'gst',
] as const;

export type TemplateId = (typeof ALL_TEMPLATES)[number];

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function isUserPro(user: {
  plan: string;
  planExpiresAt: Date | null;
}): boolean {
  if (user.plan !== 'pro_monthly' && user.plan !== 'pro_yearly') {
    return false;
  }
  if (!user.planExpiresAt) return true;
  return new Date(user.planExpiresAt).getTime() > Date.now();
}

export async function findUserByUid(uid: string) {
  try {
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        displayName: users.displayName,
        authProvider: users.authProvider,
        plan: users.plan,
        planExpiresAt: users.planExpiresAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('findUserByUid failed:', error);
    throw new Error('Failed to load user account.', { cause: error });
  }
}

export async function upsertGoogleUser(
  uid: string,
  email: string,
  displayName: string
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email: email.toLowerCase(),
        displayName: displayName || email.split('@')[0],
        authProvider: 'google',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email.toLowerCase(),
          displayName: displayName || undefined,
        },
      })
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        displayName: users.displayName,
        authProvider: users.authProvider,
        plan: users.plan,
        planExpiresAt: users.planExpiresAt,
        createdAt: users.createdAt,
      });
    return result[0];
  } catch (error) {
    console.error('upsertGoogleUser failed:', error);
    throw new Error('Failed to synchronize Google account.', { cause: error });
  }
}

export async function registerEmailUser(
  email: string,
  password: string,
  displayName: string
) {
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(eq(users.email, normalizedEmail), eq(users.authProvider, 'email'))
      )
      .limit(1);

    if (existing.length > 0) {
      throw new Error('EMAIL_EXISTS');
    }

    const uid = `email_${crypto.randomUUID()}`;
    const passwordHash = hashPassword(password);
    const result = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        displayName: displayName.trim() || normalizedEmail.split('@')[0],
        authProvider: 'email',
        passwordHash,
        plan: 'free',
      })
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        displayName: users.displayName,
        authProvider: users.authProvider,
        plan: users.plan,
        planExpiresAt: users.planExpiresAt,
        createdAt: users.createdAt,
      });

    return result[0];
  } catch (error: any) {
    if (error?.message === 'EMAIL_EXISTS') {
      throw error;
    }
    console.error('registerEmailUser failed:', error);
    throw new Error('Failed to create account.', { cause: error });
  }
}

export async function loginEmailUser(email: string, password: string) {
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const rows = await db
      .select()
      .from(users)
      .where(
        and(eq(users.email, normalizedEmail), eq(users.authProvider, 'email'))
      )
      .limit(1);

    const user = rows[0];
    if (!user || !user.passwordHash) {
      return null;
    }
    if (!verifyPassword(password, user.passwordHash)) {
      return null;
    }

    return {
      id: user.id,
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      authProvider: user.authProvider,
      plan: user.plan,
      planExpiresAt: user.planExpiresAt,
      createdAt: user.createdAt,
    };
  } catch (error) {
    console.error('loginEmailUser failed:', error);
    throw new Error('Failed to sign in.', { cause: error });
  }
}

export async function createGuestUser() {
  try {
    const uid = `guest_${crypto.randomUUID()}`;
    const result = await db
      .insert(users)
      .values({
        uid,
        email: `${uid}@guest.billeasy.local`,
        displayName: 'Guest Business',
        authProvider: 'guest',
        plan: 'free',
      })
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        displayName: users.displayName,
        authProvider: users.authProvider,
        plan: users.plan,
        planExpiresAt: users.planExpiresAt,
        createdAt: users.createdAt,
      });
    return result[0];
  } catch (error) {
    console.error('createGuestUser failed:', error);
    throw new Error('Failed to start guest workspace.', { cause: error });
  }
}

export async function getOrCreateBusinessProfile(userUid: string) {
  try {
    const existing = await db
      .select()
      .from(businessProfiles)
      .where(eq(businessProfiles.userUid, userUid))
      .limit(1);

    if (existing[0]) {
      return existing[0];
    }

    const inserted = await db
      .insert(businessProfiles)
      .values({
        userUid,
        invoicePrefix: 'INV',
        nextInvoiceNumber: 1,
      })
      .onConflictDoNothing({ target: businessProfiles.userUid })
      .returning();

    if (inserted[0]) {
      return inserted[0];
    }

    const retry = await db
      .select()
      .from(businessProfiles)
      .where(eq(businessProfiles.userUid, userUid))
      .limit(1);
    return retry[0];
  } catch (error) {
    console.error('getOrCreateBusinessProfile failed:', error);
    throw new Error('Failed to load business profile.', { cause: error });
  }
}

export async function upsertBusinessProfile(
  userUid: string,
  input: {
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
) {
  try {
    const result = await db
      .insert(businessProfiles)
      .values({
        userUid,
        ...input,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: businessProfiles.userUid,
        set: {
          ...input,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('upsertBusinessProfile failed:', error);
    throw new Error('Failed to save business profile.', { cause: error });
  }
}

export async function listCustomers(userUid: string) {
  try {
    const customerRows = await db
      .select()
      .from(customers)
      .where(eq(customers.userUid, userUid))
      .orderBy(desc(customers.updatedAt));

    const invoiceRows = await db
      .select({
        id: invoices.id,
        customerId: invoices.customerId,
        totalAmount: invoices.totalAmount,
        paidAmount: invoices.paidAmount,
        status: invoices.status,
      })
      .from(invoices)
      .where(eq(invoices.userUid, userUid));

    return customerRows.map((c) => {
      const linked = invoiceRows.filter((inv) => inv.customerId === c.id);
      const totalBilled = linked.reduce(
        (acc, inv) => round2(acc + Number(inv.totalAmount)),
        0
      );
      const totalPaid = linked.reduce(
        (acc, inv) => round2(acc + Number(inv.paidAmount)),
        0
      );
      return {
        ...c,
        invoiceCount: linked.length,
        totalBilled,
        pendingAmount: round2(Math.max(0, totalBilled - totalPaid)),
      };
    });
  } catch (error) {
    console.error('listCustomers failed:', error);
    throw new Error('Failed to fetch customers.', { cause: error });
  }
}

export async function getCustomerWithInvoices(
  userUid: string,
  customerId: number
) {
  try {
    const rows = await db
      .select()
      .from(customers)
      .where(and(eq(customers.id, customerId), eq(customers.userUid, userUid)))
      .limit(1);

    if (!rows[0]) return null;

    const customerInvoices = await db
      .select()
      .from(invoices)
      .where(
        and(eq(invoices.userUid, userUid), eq(invoices.customerId, customerId))
      )
      .orderBy(desc(invoices.invoiceDate), desc(invoices.id));

    return {
      customer: rows[0],
      invoices: customerInvoices,
    };
  } catch (error) {
    console.error('getCustomerWithInvoices failed:', error);
    throw new Error('Failed to load customer details.', { cause: error });
  }
}

export async function createCustomer(
  userUid: string,
  data: {
    name: string;
    phone: string;
    email: string;
    address: string;
    gstin: string;
    notes: string;
  }
) {
  try {
    const result = await db
      .insert(customers)
      .values({
        userUid,
        ...data,
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('createCustomer failed:', error);
    throw new Error('Failed to create customer.', { cause: error });
  }
}

export async function updateCustomer(
  userUid: string,
  customerId: number,
  data: {
    name: string;
    phone: string;
    email: string;
    address: string;
    gstin: string;
    notes: string;
  }
) {
  try {
    const result = await db
      .update(customers)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(and(eq(customers.id, customerId), eq(customers.userUid, userUid)))
      .returning();
    return result[0] ?? null;
  } catch (error) {
    console.error('updateCustomer failed:', error);
    throw new Error('Failed to update customer.', { cause: error });
  }
}

export async function deleteCustomer(userUid: string, customerId: number) {
  try {
    const result = await db
      .delete(customers)
      .where(and(eq(customers.id, customerId), eq(customers.userUid, userUid)))
      .returning({ id: customers.id });
    return result.length > 0;
  } catch (error) {
    console.error('deleteCustomer failed:', error);
    throw new Error('Failed to delete customer.', { cause: error });
  }
}

export async function getMonthlyInvoiceCount(userUid: string): Promise<number> {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  try {
    const rows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(invoices)
      .where(
        and(eq(invoices.userUid, userUid), gte(invoices.createdAt, monthStart))
      );
    return Number(rows[0]?.count ?? 0);
  } catch (error) {
    console.error('getMonthlyInvoiceCount failed:', error);
    throw new Error('Failed to check monthly invoice quota.', { cause: error });
  }
}

export async function listInvoices(userUid: string) {
  try {
    return await db
      .select()
      .from(invoices)
      .where(eq(invoices.userUid, userUid))
      .orderBy(desc(invoices.invoiceDate), desc(invoices.id));
  } catch (error) {
    console.error('listInvoices failed:', error);
    throw new Error('Failed to fetch invoices.', { cause: error });
  }
}

export async function getInvoiceWithPayments(
  userUid: string,
  invoiceId: number
) {
  try {
    const rows = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.userUid, userUid)))
      .limit(1);

    if (!rows[0]) return null;

    const paymentRows = await db
      .select()
      .from(payments)
      .where(
        and(eq(payments.invoiceId, invoiceId), eq(payments.userUid, userUid))
      )
      .orderBy(desc(payments.paymentDate), desc(payments.id));

    return {
      invoice: rows[0],
      payments: paymentRows,
    };
  } catch (error) {
    console.error('getInvoiceWithPayments failed:', error);
    throw new Error('Failed to fetch invoice details.', { cause: error });
  }
}

export interface SaveInvoiceInput {
  customerId?: number | null;
  saveCustomerToDirectory?: boolean;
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
  items: InvoiceLineItem[];
  discountType: 'flat' | 'percent';
  discountValue: number;
  additionalCharges: number;
  additionalChargesLabel: string;
  notes: string;
  terms: string;
  markAsPaid?: boolean;
}

export async function createInvoice(userUid: string, input: SaveInvoiceInput) {
  const user = await findUserByUid(userUid);
  if (!user) throw new Error('Account not found.');

  const pro = isUserPro(user);
  if (!pro) {
    const monthlyCount = await getMonthlyInvoiceCount(userUid);
    if (monthlyCount >= FREE_MONTHLY_INVOICE_LIMIT) {
      const err: any = new Error(
        `Free plan allows up to ${FREE_MONTHLY_INVOICE_LIMIT} invoices per month. Upgrade to Pro for unlimited invoices.`
      );
      err.code = 'PLAN_LIMIT_REACHED';
      throw err;
    }
    if (!FREE_TEMPLATES.includes(input.templateId as any)) {
      const err: any = new Error(
        'Selected template requires BillEasy Pro. Switch to Classic or Minimal, or upgrade to Pro.'
      );
      err.code = 'PRO_TEMPLATE_REQUIRED';
      throw err;
    }
  }

  const totals = calculateInvoiceTotals({
    items: input.items,
    isGstInvoice: input.isGstInvoice,
    supplyType: input.supplyType,
    discountType: input.discountType,
    discountValue: input.discountValue,
    additionalCharges: input.additionalCharges,
  });

  try {
    let resolvedCustomerId = input.customerId ?? null;

    if (resolvedCustomerId) {
      const validCustomer = await db
        .select({ id: customers.id })
        .from(customers)
        .where(
          and(
            eq(customers.id, resolvedCustomerId),
            eq(customers.userUid, userUid)
          )
        )
        .limit(1);
      if (!validCustomer[0]) {
        resolvedCustomerId = null;
      }
    } else if (input.saveCustomerToDirectory && input.customerName.trim()) {
      const createdCustomer = await createCustomer(userUid, {
        name: input.customerName.trim(),
        phone: input.customerPhone.trim(),
        email: input.customerEmail.trim(),
        address: input.customerAddress.trim(),
        gstin: input.customerGstin.trim().toUpperCase(),
        notes: '',
      });
      resolvedCustomerId = createdCustomer.id;
    }

    const paidAmount = input.markAsPaid ? totals.totalAmount : 0;
    const status = input.markAsPaid && totals.totalAmount > 0 ? 'paid' : 'unpaid';

    const inserted = await db
      .insert(invoices)
      .values({
        userUid,
        customerId: resolvedCustomerId,
        invoiceNumber: input.invoiceNumber.trim(),
        invoiceDate: input.invoiceDate,
        dueDate: input.dueDate,
        templateId: input.templateId,
        accentColor: input.accentColor || '#1E3A8A',
        isGstInvoice: input.isGstInvoice,
        supplyType: input.supplyType,
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone.trim(),
        customerEmail: input.customerEmail.trim(),
        customerAddress: input.customerAddress.trim(),
        customerGstin: input.customerGstin.trim().toUpperCase(),
        itemsJson: input.items,
        discountType: input.discountType,
        discountValue: String(round2(input.discountValue)),
        additionalCharges: String(totals.additionalCharges),
        additionalChargesLabel:
          input.additionalChargesLabel.trim() || 'Additional Charges',
        subtotal: String(totals.subtotal),
        discountAmount: String(totals.discountAmount),
        gstTotal: String(totals.gstTotal),
        totalAmount: String(totals.totalAmount),
        paidAmount: String(paidAmount),
        status,
        notes: input.notes.trim(),
        terms: input.terms.trim(),
      })
      .returning();

    const createdInvoice = inserted[0];

    if (input.markAsPaid && totals.totalAmount > 0) {
      await db.insert(payments).values({
        userUid,
        invoiceId: createdInvoice.id,
        amount: String(totals.totalAmount),
        method: 'UPI',
        reference: 'Paid on creation',
        paymentDate: input.invoiceDate,
        notes: 'Marked as paid',
      });
    }

    // Advance next invoice number on profile cleanly
    const profile = await getOrCreateBusinessProfile(userUid);
    await db
      .update(businessProfiles)
      .set({
        nextInvoiceNumber: profile.nextInvoiceNumber + 1,
        updatedAt: new Date(),
      })
      .where(eq(businessProfiles.userUid, userUid));

    return createdInvoice;
  } catch (error: any) {
    if (error?.code === 'PLAN_LIMIT_REACHED' || error?.code === 'PRO_TEMPLATE_REQUIRED') {
      throw error;
    }
    console.error('createInvoice failed:', error);
    throw new Error('Failed to create invoice.', { cause: error });
  }
}

export async function updateInvoice(
  userUid: string,
  invoiceId: number,
  input: SaveInvoiceInput
) {
  const user = await findUserByUid(userUid);
  if (!user) throw new Error('Account not found.');

  const pro = isUserPro(user);
  if (!pro && !FREE_TEMPLATES.includes(input.templateId as any)) {
    const err: any = new Error(
      'Selected template requires BillEasy Pro. Switch to Classic or Minimal, or upgrade to Pro.'
    );
    err.code = 'PRO_TEMPLATE_REQUIRED';
    throw err;
  }

  const existing = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.userUid, userUid)))
    .limit(1);

  if (!existing[0]) return null;

  const totals = calculateInvoiceTotals({
    items: input.items,
    isGstInvoice: input.isGstInvoice,
    supplyType: input.supplyType,
    discountType: input.discountType,
    discountValue: input.discountValue,
    additionalCharges: input.additionalCharges,
  });

  const currentPaid = Number(existing[0].paidAmount) || 0;
  let newStatus = 'unpaid';
  if (totals.totalAmount <= 0 || currentPaid >= totals.totalAmount) {
    newStatus = currentPaid > 0 || totals.totalAmount === 0 ? 'paid' : 'unpaid';
  } else if (currentPaid > 0) {
    newStatus = 'partial';
  }

  try {
    let resolvedCustomerId = input.customerId ?? existing[0].customerId;
    if (resolvedCustomerId) {
      const validCustomer = await db
        .select({ id: customers.id })
        .from(customers)
        .where(
          and(
            eq(customers.id, resolvedCustomerId),
            eq(customers.userUid, userUid)
          )
        )
        .limit(1);
      if (!validCustomer[0]) resolvedCustomerId = null;
    }

    const updated = await db
      .update(invoices)
      .set({
        customerId: resolvedCustomerId,
        invoiceNumber: input.invoiceNumber.trim(),
        invoiceDate: input.invoiceDate,
        dueDate: input.dueDate,
        templateId: input.templateId,
        accentColor: input.accentColor || '#1E3A8A',
        isGstInvoice: input.isGstInvoice,
        supplyType: input.supplyType,
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone.trim(),
        customerEmail: input.customerEmail.trim(),
        customerAddress: input.customerAddress.trim(),
        customerGstin: input.customerGstin.trim().toUpperCase(),
        itemsJson: input.items,
        discountType: input.discountType,
        discountValue: String(round2(input.discountValue)),
        additionalCharges: String(totals.additionalCharges),
        additionalChargesLabel:
          input.additionalChargesLabel.trim() || 'Additional Charges',
        subtotal: String(totals.subtotal),
        discountAmount: String(totals.discountAmount),
        gstTotal: String(totals.gstTotal),
        totalAmount: String(totals.totalAmount),
        status: newStatus,
        notes: input.notes.trim(),
        terms: input.terms.trim(),
        updatedAt: new Date(),
      })
      .where(and(eq(invoices.id, invoiceId), eq(invoices.userUid, userUid)))
      .returning();

    return updated[0] ?? null;
  } catch (error) {
    console.error('updateInvoice failed:', error);
    throw new Error('Failed to update invoice.', { cause: error });
  }
}

export async function duplicateInvoice(userUid: string, invoiceId: number) {
  const existingRows = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.userUid, userUid)))
    .limit(1);

  const src = existingRows[0];
  if (!src) return null;

  const profile = await getOrCreateBusinessProfile(userUid);
  const nextNum = String(profile.nextInvoiceNumber).padStart(4, '0');
  const newInvoiceNumber = `${profile.invoicePrefix || 'INV'}-${nextNum}`;
  const today = new Date().toISOString().slice(0, 10);
  const due = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);

  return createInvoice(userUid, {
    customerId: src.customerId,
    invoiceNumber: newInvoiceNumber,
    invoiceDate: today,
    dueDate: due,
    templateId: (src.templateId as TemplateId) || 'classic',
    accentColor: src.accentColor,
    isGstInvoice: src.isGstInvoice,
    supplyType: (src.supplyType as 'intra' | 'inter') || 'intra',
    customerName: src.customerName,
    customerPhone: src.customerPhone,
    customerEmail: src.customerEmail,
    customerAddress: src.customerAddress,
    customerGstin: src.customerGstin,
    items: src.itemsJson,
    discountType: (src.discountType as 'flat' | 'percent') || 'flat',
    discountValue: Number(src.discountValue) || 0,
    additionalCharges: Number(src.additionalCharges) || 0,
    additionalChargesLabel: src.additionalChargesLabel,
    notes: src.notes,
    terms: src.terms,
    markAsPaid: false,
  });
}

export async function deleteInvoice(userUid: string, invoiceId: number) {
  try {
    const result = await db
      .delete(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.userUid, userUid)))
      .returning({ id: invoices.id });
    return result.length > 0;
  } catch (error) {
    console.error('deleteInvoice failed:', error);
    throw new Error('Failed to delete invoice.', { cause: error });
  }
}

export async function recordPayment(
  userUid: string,
  invoiceId: number,
  input: {
    amount: number;
    method: string;
    reference: string;
    paymentDate: string;
    notes: string;
  }
) {
  try {
    const invRows = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.userUid, userUid)))
      .limit(1);

    const inv = invRows[0];
    if (!inv) return null;

    const total = Number(inv.totalAmount) || 0;
    const currentPaid = Number(inv.paidAmount) || 0;
    const remaining = round2(Math.max(0, total - currentPaid));
    const paymentAmt = round2(Math.min(remaining, Math.max(0.01, input.amount)));

    if (remaining <= 0) {
      throw new Error('ALREADY_PAID');
    }

    await db.insert(payments).values({
      userUid,
      invoiceId,
      amount: String(paymentAmt),
      method: input.method || 'UPI',
      reference: input.reference.trim(),
      paymentDate: input.paymentDate || new Date().toISOString().slice(0, 10),
      notes: input.notes.trim(),
    });

    const newPaid = round2(currentPaid + paymentAmt);
    const newStatus =
      newPaid >= total ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';

    const updated = await db
      .update(invoices)
      .set({
        paidAmount: String(newPaid),
        status: newStatus,
        updatedAt: new Date(),
      })
      .where(and(eq(invoices.id, invoiceId), eq(invoices.userUid, userUid)))
      .returning();

    return updated[0];
  } catch (error: any) {
    if (error?.message === 'ALREADY_PAID') {
      throw error;
    }
    console.error('recordPayment failed:', error);
    throw new Error('Failed to record payment.', { cause: error });
  }
}

export async function markInvoiceStatus(
  userUid: string,
  invoiceId: number,
  target: 'paid' | 'unpaid'
) {
  try {
    const invRows = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.userUid, userUid)))
      .limit(1);

    const inv = invRows[0];
    if (!inv) return null;

    if (target === 'unpaid') {
      await db
        .delete(payments)
        .where(
          and(eq(payments.invoiceId, invoiceId), eq(payments.userUid, userUid))
        );

      const updated = await db
        .update(invoices)
        .set({
          paidAmount: '0',
          status: 'unpaid',
          updatedAt: new Date(),
        })
        .where(and(eq(invoices.id, invoiceId), eq(invoices.userUid, userUid)))
        .returning();
      return updated[0];
    }

    const total = Number(inv.totalAmount) || 0;
    const currentPaid = Number(inv.paidAmount) || 0;
    const remaining = round2(Math.max(0, total - currentPaid));

    if (remaining > 0) {
      await db.insert(payments).values({
        userUid,
        invoiceId,
        amount: String(remaining),
        method: 'UPI',
        reference: 'Marked paid in full',
        paymentDate: new Date().toISOString().slice(0, 10),
        notes: '',
      });
    }

    const updated = await db
      .update(invoices)
      .set({
        paidAmount: String(total),
        status: 'paid',
        updatedAt: new Date(),
      })
      .where(and(eq(invoices.id, invoiceId), eq(invoices.userUid, userUid)))
      .returning();

    return updated[0];
  } catch (error) {
    console.error('markInvoiceStatus failed:', error);
    throw new Error('Failed to update invoice payment status.', {
      cause: error,
    });
  }
}

export async function getDashboardAndReports(userUid: string) {
  try {
    const allInvoices = await listInvoices(userUid);
    const allPayments = await db
      .select()
      .from(payments)
      .where(eq(payments.userUid, userUid))
      .orderBy(desc(payments.paymentDate));
    const monthlyCount = await getMonthlyInvoiceCount(userUid);

    const todayStr = new Date().toISOString().slice(0, 10);
    const currentMonthKey = todayStr.slice(0, 7);

    let totalRevenue = 0;
    let paidAmount = 0;
    let pendingAmount = 0;
    let gstCollected = 0;
    let monthlySales = 0;
    let overdueCount = 0;
    let overdueAmount = 0;

    for (const inv of allInvoices) {
      const total = Number(inv.totalAmount) || 0;
      const paid = Number(inv.paidAmount) || 0;
      const gst = Number(inv.gstTotal) || 0;
      const pending = round2(Math.max(0, total - paid));

      totalRevenue = round2(totalRevenue + total);
      paidAmount = round2(paidAmount + paid);
      pendingAmount = round2(pendingAmount + pending);
      gstCollected = round2(gstCollected + gst);

      if (inv.invoiceDate.startsWith(currentMonthKey)) {
        monthlySales = round2(monthlySales + total);
      }
      if (isInvoiceOverdue(inv.dueDate, inv.status, todayStr)) {
        overdueCount += 1;
        overdueAmount = round2(overdueAmount + pending);
      }
    }

    // Build last 6 months revenue chart series
    const monthlySeries: {
      monthKey: string;
      label: string;
      billed: number;
      collected: number;
    }[] = [];

    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = d.toISOString().slice(0, 7);
      const label = d.toLocaleDateString('en-IN', {
        month: 'short',
        year: '2-digit',
        timeZone: 'UTC',
      });
      monthlySeries.push({ monthKey: key, label, billed: 0, collected: 0 });
    }

    for (const inv of allInvoices) {
      const key = inv.invoiceDate.slice(0, 7);
      const bucket = monthlySeries.find((m) => m.monthKey === key);
      if (bucket) {
        bucket.billed = round2(bucket.billed + (Number(inv.totalAmount) || 0));
        bucket.collected = round2(
          bucket.collected + (Number(inv.paidAmount) || 0)
        );
      }
    }

    // Payment methods breakdown
    const methodTotals: Record<string, number> = {};
    for (const p of allPayments) {
      const m = p.method || 'UPI';
      methodTotals[m] = round2((methodTotals[m] || 0) + (Number(p.amount) || 0));
    }

    // Top customers by billed volume
    const customerMap: Record<
      string,
      { name: string; invoices: number; billed: number; pending: number }
    > = {};
    for (const inv of allInvoices) {
      const key = inv.customerName.trim().toLowerCase() || 'walk-in';
      if (!customerMap[key]) {
        customerMap[key] = {
          name: inv.customerName || 'Walk-in Customer',
          invoices: 0,
          billed: 0,
          pending: 0,
        };
      }
      const total = Number(inv.totalAmount) || 0;
      const paid = Number(inv.paidAmount) || 0;
      customerMap[key].invoices += 1;
      customerMap[key].billed = round2(customerMap[key].billed + total);
      customerMap[key].pending = round2(
        customerMap[key].pending + Math.max(0, total - paid)
      );
    }

    const topCustomers = Object.values(customerMap)
      .sort((a, b) => b.billed - a.billed)
      .slice(0, 5);

    return {
      totalInvoices: allInvoices.length,
      monthlyInvoiceCount: monthlyCount,
      totalRevenue,
      paidAmount,
      pendingAmount,
      monthlySales,
      gstCollected,
      overdueCount,
      overdueAmount,
      monthlySeries,
      methodTotals,
      topCustomers,
      recentInvoices: allInvoices.slice(0, 5),
    };
  } catch (error) {
    console.error('getDashboardAndReports failed:', error);
    throw new Error('Failed to load dashboard analytics.', { cause: error });
  }
}

export async function recordSubscriptionOrder(
  userUid: string,
  plan: 'pro_monthly' | 'pro_yearly',
  amountInr: number,
  razorpayOrderId: string
) {
  try {
    const result = await db
      .insert(subscriptions)
      .values({
        userUid,
        plan,
        amountInr,
        razorpayOrderId,
        status: 'created',
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('recordSubscriptionOrder failed:', error);
    throw new Error('Failed to record subscription order.', { cause: error });
  }
}

export async function activateUserSubscription(
  userUid: string,
  plan: 'pro_monthly' | 'pro_yearly',
  razorpayOrderId: string,
  razorpayPaymentId: string
) {
  const days = plan === 'pro_yearly' ? 365 : 30;
  const expiresAt = new Date(Date.now() + days * 86400000);

  try {
    await db
      .update(subscriptions)
      .set({
        razorpayPaymentId,
        status: 'paid',
      })
      .where(
        and(
          eq(subscriptions.userUid, userUid),
          eq(subscriptions.razorpayOrderId, razorpayOrderId)
        )
      );

    const updatedUser = await db
      .update(users)
      .set({
        plan,
        planExpiresAt: expiresAt,
      })
      .where(eq(users.uid, userUid))
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        displayName: users.displayName,
        authProvider: users.authProvider,
        plan: users.plan,
        planExpiresAt: users.planExpiresAt,
        createdAt: users.createdAt,
      });

    return updatedUser[0];
  } catch (error) {
    console.error('activateUserSubscription failed:', error);
    throw new Error('Failed to activate Pro subscription.', { cause: error });
  }
}
