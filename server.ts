import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  ALL_TEMPLATES,
  FREE_MONTHLY_INVOICE_LIMIT,
  activateUserSubscription,
  createCustomer,
  createGuestUser,
  createInvoice,
  deleteCustomer,
  deleteInvoice,
  duplicateInvoice,
  findUserByUid,
  getCustomerWithInvoices,
  getDashboardAndReports,
  getInvoiceWithPayments,
  getMonthlyInvoiceCount,
  getOrCreateBusinessProfile,
  isUserPro,
  listCustomers,
  listInvoices,
  loginEmailUser,
  markInvoiceStatus,
  recordPayment,
  recordSubscriptionOrder,
  registerEmailUser,
  updateCustomer,
  updateInvoice,
  upsertBusinessProfile,
  type TemplateId,
} from './src/db/repository.ts';
import {
  requireAuth,
  signSessionToken,
  type AuthRequest,
} from './src/middleware/auth.ts';
import type { InvoiceLineItem } from './src/db/schema.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function isValidImageDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value === '') return true;
  if (value.length > 2_000_000) return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

function sanitizeText(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function parseId(raw: unknown): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function validateItems(raw: unknown): InvoiceLineItem[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 100) {
    return null;
  }
  const items: InvoiceLineItem[] = [];
  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') return null;
    const name = sanitizeText((entry as any).name, 200);
    if (!name) return null;
    const quantity = Number((entry as any).quantity);
    const unitPrice = Number((entry as any).unitPrice);
    const discountPercent = Number((entry as any).discountPercent ?? 0);
    const gstRate = Number((entry as any).gstRate ?? 0);

    if (
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      !Number.isFinite(unitPrice) ||
      unitPrice < 0 ||
      !Number.isFinite(discountPercent) ||
      discountPercent < 0 ||
      discountPercent > 100 ||
      !Number.isFinite(gstRate) ||
      gstRate < 0 ||
      gstRate > 28
    ) {
      return null;
    }

    items.push({
      id: sanitizeText((entry as any).id, 64) || `item_${i + 1}`,
      name,
      hsnSac: sanitizeText((entry as any).hsnSac, 32),
      quantity,
      unit: sanitizeText((entry as any).unit, 24) || 'pcs',
      unitPrice,
      discountPercent,
      gstRate,
    });
  }
  return items;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Authentication Routes (Email Sign Up/Login + Guest Mode; Google via Firebase)
  // ---------------------------------------------------------------------------
  app.post('/api/auth/register', async (req, res) => {
    const email = sanitizeText(req.body?.email, 200).toLowerCase();
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';
    const displayName = sanitizeText(req.body?.displayName, 120);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6 || password.length > 128) {
      return res
        .status(400)
        .json({ error: 'Password must be between 6 and 128 characters.' });
    }

    try {
      const user = await registerEmailUser(email, password, displayName);
      const token = signSessionToken({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        authProvider: 'email',
      });
      res.status(201).json({ token, user });
    } catch (error: any) {
      if (error?.message === 'EMAIL_EXISTS') {
        return res
          .status(409)
          .json({ error: 'An account with this email already exists.' });
      }
      res.status(500).json({ error: 'Failed to create account.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const email = sanitizeText(req.body?.email, 200).toLowerCase();
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res
        .status(400)
        .json({ error: 'Email and password are required.' });
    }

    try {
      const user = await loginEmailUser(email, password);
      if (!user) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const token = signSessionToken({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        authProvider: 'email',
      });
      res.json({ token, user });
    } catch {
      res.status(500).json({ error: 'Failed to sign in.' });
    }
  });

  app.post('/api/auth/guest', async (_req, res) => {
    try {
      const user = await createGuestUser();
      const token = signSessionToken({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        authProvider: 'guest',
      });
      res.status(201).json({ token, user });
    } catch {
      res.status(500).json({ error: 'Failed to start guest workspace.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Current User & Plan Quota
  // ---------------------------------------------------------------------------
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await findUserByUid(req.user!.uid);
      if (!user) return res.status(404).json({ error: 'User not found.' });
      const profile = await getOrCreateBusinessProfile(req.user!.uid);
      const monthlyInvoiceCount = await getMonthlyInvoiceCount(req.user!.uid);
      const isPro = isUserPro(user);
      res.json({
        user: {
          ...user,
          isPro,
        },
        quota: {
          monthlyInvoiceCount,
          monthlyLimit: isPro ? null : FREE_MONTHLY_INVOICE_LIMIT,
        },
        profile,
      });
    } catch {
      res.status(500).json({ error: 'Failed to load workspace account.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Business Profile
  // ---------------------------------------------------------------------------
  app.get('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateBusinessProfile(req.user!.uid);
      res.json({ profile });
    } catch {
      res.status(500).json({ error: 'Failed to fetch business profile.' });
    }
  });

  app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    const logoDataUrl =
      typeof req.body?.logoDataUrl === 'string' ? req.body.logoDataUrl : '';
    const signatureDataUrl =
      typeof req.body?.signatureDataUrl === 'string'
        ? req.body.signatureDataUrl
        : '';

    if (!isValidImageDataUrl(logoDataUrl)) {
      return res.status(400).json({ error: 'Invalid business logo image.' });
    }
    if (!isValidImageDataUrl(signatureDataUrl)) {
      return res.status(400).json({ error: 'Invalid signature image.' });
    }

    const nextInv = Number(req.body?.nextInvoiceNumber ?? 1);
    const safeNextInv =
      Number.isInteger(nextInv) && nextInv >= 1 && nextInv <= 9999999
        ? nextInv
        : 1;

    try {
      const profile = await upsertBusinessProfile(req.user!.uid, {
        businessName: sanitizeText(req.body?.businessName, 160),
        ownerName: sanitizeText(req.body?.ownerName, 120),
        logoDataUrl,
        signatureDataUrl,
        address: sanitizeText(req.body?.address, 400),
        state: sanitizeText(req.body?.state, 80),
        phone: sanitizeText(req.body?.phone, 32),
        email: sanitizeText(req.body?.email, 160),
        gstin: sanitizeText(req.body?.gstin, 20).toUpperCase(),
        bankName: sanitizeText(req.body?.bankName, 120),
        accountNumber: sanitizeText(req.body?.accountNumber, 40),
        ifscCode: sanitizeText(req.body?.ifscCode, 20).toUpperCase(),
        upiId: sanitizeText(req.body?.upiId, 100),
        invoicePrefix: sanitizeText(req.body?.invoicePrefix, 16) || 'INV',
        nextInvoiceNumber: safeNextInv,
        defaultTerms:
          sanitizeText(req.body?.defaultTerms, 600) ||
          'Payment is due within 15 days. Thank you for your business.',
      });
      res.json({ profile });
    } catch {
      res.status(500).json({ error: 'Failed to save business profile.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Customers
  // ---------------------------------------------------------------------------
  app.get('/api/customers', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await listCustomers(req.user!.uid);
      res.json({ customers: items });
    } catch {
      res.status(500).json({ error: 'Failed to fetch customers.' });
    }
  });

  app.get('/api/customers/:id', requireAuth, async (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid customer ID.' });
    try {
      const data = await getCustomerWithInvoices(req.user!.uid, id);
      if (!data) return res.status(404).json({ error: 'Customer not found.' });
      res.json(data);
    } catch {
      res.status(500).json({ error: 'Failed to load customer history.' });
    }
  });

  app.post('/api/customers', requireAuth, async (req: AuthRequest, res) => {
    const name = sanitizeText(req.body?.name, 160);
    if (!name) {
      return res.status(400).json({ error: 'Customer name is required.' });
    }
    try {
      const customer = await createCustomer(req.user!.uid, {
        name,
        phone: sanitizeText(req.body?.phone, 32),
        email: sanitizeText(req.body?.email, 160),
        address: sanitizeText(req.body?.address, 400),
        gstin: sanitizeText(req.body?.gstin, 20).toUpperCase(),
        notes: sanitizeText(req.body?.notes, 400),
      });
      res.status(201).json({ customer });
    } catch {
      res.status(500).json({ error: 'Failed to add customer.' });
    }
  });

  app.put('/api/customers/:id', requireAuth, async (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid customer ID.' });
    const name = sanitizeText(req.body?.name, 160);
    if (!name) {
      return res.status(400).json({ error: 'Customer name is required.' });
    }
    try {
      const customer = await updateCustomer(req.user!.uid, id, {
        name,
        phone: sanitizeText(req.body?.phone, 32),
        email: sanitizeText(req.body?.email, 160),
        address: sanitizeText(req.body?.address, 400),
        gstin: sanitizeText(req.body?.gstin, 20).toUpperCase(),
        notes: sanitizeText(req.body?.notes, 400),
      });
      if (!customer) {
        return res.status(404).json({ error: 'Customer not found.' });
      }
      res.json({ customer });
    } catch {
      res.status(500).json({ error: 'Failed to update customer.' });
    }
  });

  app.delete(
    '/api/customers/:id',
    requireAuth,
    async (req: AuthRequest, res) => {
      const id = parseId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid customer ID.' });
      try {
        const deleted = await deleteCustomer(req.user!.uid, id);
        if (!deleted) {
          return res.status(404).json({ error: 'Customer not found.' });
        }
        res.json({ deleted: true });
      } catch {
        res.status(500).json({ error: 'Failed to delete customer.' });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Invoices & Payments
  // ---------------------------------------------------------------------------
  app.get('/api/invoices', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await listInvoices(req.user!.uid);
      res.json({ invoices: items });
    } catch {
      res.status(500).json({ error: 'Failed to fetch invoices.' });
    }
  });

  app.get('/api/invoices/:id', requireAuth, async (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid invoice ID.' });
    try {
      const data = await getInvoiceWithPayments(req.user!.uid, id);
      if (!data) return res.status(404).json({ error: 'Invoice not found.' });
      res.json(data);
    } catch {
      res.status(500).json({ error: 'Failed to fetch invoice.' });
    }
  });

  app.post('/api/invoices', requireAuth, async (req: AuthRequest, res) => {
    const invoiceNumber = sanitizeText(req.body?.invoiceNumber, 60);
    const invoiceDate = sanitizeText(req.body?.invoiceDate, 20);
    const dueDate = sanitizeText(req.body?.dueDate, 20);
    const customerName = sanitizeText(req.body?.customerName, 160);
    const items = validateItems(req.body?.items);
    const templateId = sanitizeText(req.body?.templateId, 32) as TemplateId;

    if (!invoiceNumber || !invoiceDate || !dueDate || !customerName) {
      return res.status(400).json({
        error: 'Invoice number, dates, and customer name are required.',
      });
    }
    if (!items) {
      return res.status(400).json({
        error: 'Please add at least one valid product or service item.',
      });
    }
    if (!ALL_TEMPLATES.includes(templateId)) {
      return res.status(400).json({ error: 'Invalid invoice template.' });
    }

    try {
      const invoice = await createInvoice(req.user!.uid, {
        customerId: req.body?.customerId ? parseId(req.body.customerId) : null,
        saveCustomerToDirectory: Boolean(req.body?.saveCustomerToDirectory),
        invoiceNumber,
        invoiceDate,
        dueDate,
        templateId,
        accentColor: sanitizeText(req.body?.accentColor, 20) || '#1E3A8A',
        isGstInvoice: req.body?.isGstInvoice !== false,
        supplyType: req.body?.supplyType === 'inter' ? 'inter' : 'intra',
        customerName,
        customerPhone: sanitizeText(req.body?.customerPhone, 32),
        customerEmail: sanitizeText(req.body?.customerEmail, 160),
        customerAddress: sanitizeText(req.body?.customerAddress, 400),
        customerGstin: sanitizeText(req.body?.customerGstin, 20),
        items,
        discountType: req.body?.discountType === 'percent' ? 'percent' : 'flat',
        discountValue: Math.max(0, Number(req.body?.discountValue) || 0),
        additionalCharges: Math.max(0, Number(req.body?.additionalCharges) || 0),
        additionalChargesLabel: sanitizeText(
          req.body?.additionalChargesLabel,
          80
        ),
        notes: sanitizeText(req.body?.notes, 600),
        terms: sanitizeText(req.body?.terms, 600),
        markAsPaid: Boolean(req.body?.markAsPaid),
      });
      res.status(201).json({ invoice });
    } catch (error: any) {
      if (
        error?.code === 'PLAN_LIMIT_REACHED' ||
        error?.code === 'PRO_TEMPLATE_REQUIRED'
      ) {
        return res.status(403).json({ error: error.message, code: error.code });
      }
      res.status(500).json({ error: 'Failed to create invoice.' });
    }
  });

  app.put('/api/invoices/:id', requireAuth, async (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid invoice ID.' });

    const invoiceNumber = sanitizeText(req.body?.invoiceNumber, 60);
    const invoiceDate = sanitizeText(req.body?.invoiceDate, 20);
    const dueDate = sanitizeText(req.body?.dueDate, 20);
    const customerName = sanitizeText(req.body?.customerName, 160);
    const items = validateItems(req.body?.items);
    const templateId = sanitizeText(req.body?.templateId, 32) as TemplateId;

    if (!invoiceNumber || !invoiceDate || !dueDate || !customerName) {
      return res.status(400).json({
        error: 'Invoice number, dates, and customer name are required.',
      });
    }
    if (!items) {
      return res.status(400).json({
        error: 'Please add at least one valid product or service item.',
      });
    }
    if (!ALL_TEMPLATES.includes(templateId)) {
      return res.status(400).json({ error: 'Invalid invoice template.' });
    }

    try {
      const invoice = await updateInvoice(req.user!.uid, id, {
        customerId: req.body?.customerId ? parseId(req.body.customerId) : null,
        invoiceNumber,
        invoiceDate,
        dueDate,
        templateId,
        accentColor: sanitizeText(req.body?.accentColor, 20) || '#1E3A8A',
        isGstInvoice: req.body?.isGstInvoice !== false,
        supplyType: req.body?.supplyType === 'inter' ? 'inter' : 'intra',
        customerName,
        customerPhone: sanitizeText(req.body?.customerPhone, 32),
        customerEmail: sanitizeText(req.body?.customerEmail, 160),
        customerAddress: sanitizeText(req.body?.customerAddress, 400),
        customerGstin: sanitizeText(req.body?.customerGstin, 20),
        items,
        discountType: req.body?.discountType === 'percent' ? 'percent' : 'flat',
        discountValue: Math.max(0, Number(req.body?.discountValue) || 0),
        additionalCharges: Math.max(0, Number(req.body?.additionalCharges) || 0),
        additionalChargesLabel: sanitizeText(
          req.body?.additionalChargesLabel,
          80
        ),
        notes: sanitizeText(req.body?.notes, 600),
        terms: sanitizeText(req.body?.terms, 600),
      });
      if (!invoice) return res.status(404).json({ error: 'Invoice not found.' });
      res.json({ invoice });
    } catch (error: any) {
      if (error?.code === 'PRO_TEMPLATE_REQUIRED') {
        return res.status(403).json({ error: error.message, code: error.code });
      }
      res.status(500).json({ error: 'Failed to update invoice.' });
    }
  });

  app.post(
    '/api/invoices/:id/duplicate',
    requireAuth,
    async (req: AuthRequest, res) => {
      const id = parseId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid invoice ID.' });
      try {
        const invoice = await duplicateInvoice(req.user!.uid, id);
        if (!invoice) return res.status(404).json({ error: 'Invoice not found.' });
        res.status(201).json({ invoice });
      } catch (error: any) {
        if (
          error?.code === 'PLAN_LIMIT_REACHED' ||
          error?.code === 'PRO_TEMPLATE_REQUIRED'
        ) {
          return res
            .status(403)
            .json({ error: error.message, code: error.code });
        }
        res.status(500).json({ error: 'Failed to duplicate invoice.' });
      }
    }
  );

  app.delete(
    '/api/invoices/:id',
    requireAuth,
    async (req: AuthRequest, res) => {
      const id = parseId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid invoice ID.' });
      try {
        const deleted = await deleteInvoice(req.user!.uid, id);
        if (!deleted) {
          return res.status(404).json({ error: 'Invoice not found.' });
        }
        res.json({ deleted: true });
      } catch {
        res.status(500).json({ error: 'Failed to delete invoice.' });
      }
    }
  );

  app.post(
    '/api/invoices/:id/payments',
    requireAuth,
    async (req: AuthRequest, res) => {
      const id = parseId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid invoice ID.' });
      const amount = Number(req.body?.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return res
          .status(400)
          .json({ error: 'Please enter a valid payment amount.' });
      }
      try {
        const invoice = await recordPayment(req.user!.uid, id, {
          amount,
          method: sanitizeText(req.body?.method, 40) || 'UPI',
          reference: sanitizeText(req.body?.reference, 100),
          paymentDate:
            sanitizeText(req.body?.paymentDate, 20) ||
            new Date().toISOString().slice(0, 10),
          notes: sanitizeText(req.body?.notes, 200),
        });
        if (!invoice) return res.status(404).json({ error: 'Invoice not found.' });
        res.status(201).json({ invoice });
      } catch (error: any) {
        if (error?.message === 'ALREADY_PAID') {
          return res
            .status(400)
            .json({ error: 'This invoice is already paid in full.' });
        }
        res.status(500).json({ error: 'Failed to record payment.' });
      }
    }
  );

  app.post(
    '/api/invoices/:id/status',
    requireAuth,
    async (req: AuthRequest, res) => {
      const id = parseId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid invoice ID.' });
      const status = req.body?.status === 'paid' ? 'paid' : 'unpaid';
      try {
        const invoice = await markInvoiceStatus(req.user!.uid, id, status);
        if (!invoice) return res.status(404).json({ error: 'Invoice not found.' });
        res.json({ invoice });
      } catch {
        res.status(500).json({ error: 'Failed to update payment status.' });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Dashboard & Financial Reports
  // ---------------------------------------------------------------------------
  app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
    try {
      const data = await getDashboardAndReports(req.user!.uid);
      res.json(data);
    } catch {
      res.status(500).json({ error: 'Failed to load dashboard metrics.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Razorpay Subscription Payments
  // ---------------------------------------------------------------------------
  app.post(
    '/api/subscription/create-order',
    requireAuth,
    async (req: AuthRequest, res) => {
      const plan =
        req.body?.plan === 'pro_yearly' ? 'pro_yearly' : 'pro_monthly';
      const amountInr = plan === 'pro_yearly' ? 699 : 99;
      const keyId = process.env.RAZORPAY_KEY_ID || '';
      const keySecret = process.env.RAZORPAY_KEY_SECRET || '';

      if (!keyId || !keySecret) {
        return res.status(400).json({
          configured: false,
          error:
            'Razorpay keys are not configured in this environment. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Secrets to enable live Razorpay checkout.',
        });
      }

      try {
        const authBasic = Buffer.from(`${keyId}:${keySecret}`).toString(
          'base64'
        );
        const receipt = `be_${req.user!.uid.slice(0, 12)}_${Date.now()}`;
        const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authBasic}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountInr * 100,
            currency: 'INR',
            receipt,
            notes: {
              userUid: req.user!.uid,
              plan,
            },
          }),
        });

        if (!rzpResponse.ok) {
          const detail = await rzpResponse.text();
          console.error('Razorpay order error:', detail);
          return res
            .status(502)
            .json({ error: 'Could not create Razorpay payment order.' });
        }

        const order = (await rzpResponse.json()) as {
          id: string;
          amount: number;
          currency: string;
        };
        await recordSubscriptionOrder(req.user!.uid, plan, amountInr, order.id);

        res.json({
          configured: true,
          keyId,
          orderId: order.id,
          amount: order.amount,
          currency: order.currency,
          plan,
        });
      } catch (error) {
        console.error('Razorpay create-order error:', error);
        res.status(500).json({ error: 'Payment initialization failed.' });
      }
    }
  );

  app.post(
    '/api/subscription/verify',
    requireAuth,
    async (req: AuthRequest, res) => {
      const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
      const orderId = sanitizeText(req.body?.razorpay_order_id, 120);
      const paymentId = sanitizeText(req.body?.razorpay_payment_id, 120);
      const signature = sanitizeText(req.body?.razorpay_signature, 200);
      const plan =
        req.body?.plan === 'pro_yearly' ? 'pro_yearly' : 'pro_monthly';

      if (!keySecret || !orderId || !paymentId || !signature) {
        return res.status(400).json({ error: 'Missing payment verification fields.' });
      }

      const expectedSignature = crypto
        .createHmac('sha256', keySecret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      const sigBuf = Buffer.from(signature);
      const expBuf = Buffer.from(expectedSignature);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return res.status(400).json({ error: 'Payment signature verification failed.' });
      }

      try {
        const updatedUser = await activateUserSubscription(
          req.user!.uid,
          plan,
          orderId,
          paymentId
        );
        res.json({ verified: true, user: updatedUser });
      } catch {
        res.status(500).json({ error: 'Failed to activate Pro subscription.' });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Vite Middleware (Dev) or Static Production Bundle
  // ---------------------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BillEasy server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
