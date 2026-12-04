import type { InvoiceLineItem } from '../db/schema.ts';

export const ALLOWED_GST_RATES = [0, 5, 12, 18, 28] as const;

export interface InvoiceCalculationInput {
  items: InvoiceLineItem[];
  isGstInvoice: boolean;
  supplyType: 'intra' | 'inter';
  discountType: 'flat' | 'percent';
  discountValue: number;
  additionalCharges: number;
}

export interface CalculatedLineItem extends InvoiceLineItem {
  grossAmount: number;
  lineDiscountAmount: number;
  taxableAmount: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  lineTotal: number;
}

export interface InvoiceTotals {
  items: CalculatedLineItem[];
  subtotal: number;
  itemDiscountTotal: number;
  invoiceDiscountAmount: number;
  discountAmount: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  gstTotal: number;
  additionalCharges: number;
  totalAmount: number;
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateInvoiceTotals(
  input: InvoiceCalculationInput
): InvoiceTotals {
  const safeItems = Array.isArray(input.items) ? input.items : [];
  const calcItems: CalculatedLineItem[] = [];

  let subtotal = 0;
  let itemDiscountTotal = 0;
  let totalTaxableBeforeInvoiceDiscount = 0;

  for (const raw of safeItems) {
    const quantity = Math.max(0, Number(raw.quantity) || 0);
    const unitPrice = Math.max(0, Number(raw.unitPrice) || 0);
    const discountPercent = Math.min(
      100,
      Math.max(0, Number(raw.discountPercent) || 0)
    );
    const gstRate = input.isGstInvoice
      ? Math.min(28, Math.max(0, Number(raw.gstRate) || 0))
      : 0;

    const grossAmount = round2(quantity * unitPrice);
    const lineDiscountAmount = round2(grossAmount * (discountPercent / 100));
    const taxableAmount = round2(grossAmount - lineDiscountAmount);

    subtotal = round2(subtotal + grossAmount);
    itemDiscountTotal = round2(itemDiscountTotal + lineDiscountAmount);
    totalTaxableBeforeInvoiceDiscount = round2(
      totalTaxableBeforeInvoiceDiscount + taxableAmount
    );

    calcItems.push({
      id: String(raw.id || ''),
      name: String(raw.name || ''),
      hsnSac: raw.hsnSac ? String(raw.hsnSac) : '',
      quantity,
      unit: String(raw.unit || 'pcs'),
      unitPrice,
      discountPercent,
      gstRate,
      grossAmount,
      lineDiscountAmount,
      taxableAmount,
      gstAmount: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      lineTotal: taxableAmount,
    });
  }

  const rawDiscountVal = Math.max(0, Number(input.discountValue) || 0);
  let invoiceDiscountAmount = 0;
  if (input.discountType === 'percent') {
    const pct = Math.min(100, rawDiscountVal);
    invoiceDiscountAmount = round2(
      totalTaxableBeforeInvoiceDiscount * (pct / 100)
    );
  } else {
    invoiceDiscountAmount = round2(
      Math.min(totalTaxableBeforeInvoiceDiscount, rawDiscountVal)
    );
  }

  const discountRatio =
    totalTaxableBeforeInvoiceDiscount > 0
      ? (totalTaxableBeforeInvoiceDiscount - invoiceDiscountAmount) /
        totalTaxableBeforeInvoiceDiscount
      : 1;

  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;
  let gstTotal = 0;

  for (const item of calcItems) {
    const effectiveTaxable = round2(item.taxableAmount * discountRatio);
    const itemGst = input.isGstInvoice
      ? round2(effectiveTaxable * (item.gstRate / 100))
      : 0;

    if (input.supplyType === 'inter') {
      item.igstAmount = itemGst;
      item.cgstAmount = 0;
      item.sgstAmount = 0;
    } else {
      const half = round2(itemGst / 2);
      item.cgstAmount = half;
      item.sgstAmount = round2(itemGst - half);
      item.igstAmount = 0;
    }

    item.gstAmount = itemGst;
    item.lineTotal = round2(item.taxableAmount + itemGst);

    taxableTotal = round2(taxableTotal + effectiveTaxable);
    cgstTotal = round2(cgstTotal + item.cgstAmount);
    sgstTotal = round2(sgstTotal + item.sgstAmount);
    igstTotal = round2(igstTotal + item.igstAmount);
    gstTotal = round2(gstTotal + itemGst);
  }

  const additionalCharges = round2(
    Math.max(0, Number(input.additionalCharges) || 0)
  );
  const discountAmount = round2(itemDiscountTotal + invoiceDiscountAmount);
  const totalAmount = round2(taxableTotal + gstTotal + additionalCharges);

  return {
    items: calcItems,
    subtotal,
    itemDiscountTotal,
    invoiceDiscountAmount,
    discountAmount,
    taxableTotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    gstTotal,
    additionalCharges,
    totalAmount,
  };
}

export function formatINR(amount: number | string): string {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatINRCompact(amount: number | string): string {
  const num = Number(amount) || 0;
  if (num >= 10000000) {
    return `₹${(num / 10000000).toFixed(2)} Cr`;
  }
  if (num >= 100000) {
    return `₹${(num / 100000).toFixed(2)} L`;
  }
  return formatINR(num);
}

export function numberToIndianWords(amount: number): string {
  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = [
    '',
    '',
    'Twenty',
    'Thirty',
    'Forty',
    'Fifty',
    'Sixty',
    'Seventy',
    'Eighty',
    'Ninety',
  ];

  const twoDigits = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return ones[n];
    return `${tens[Math.floor(n / 10)]}${n % 10 ? ' ' + ones[n % 10] : ''}`;
  };

  const threeDigits = (n: number): string => {
    if (n === 0) return '';
    const h = Math.floor(n / 100);
    const rem = n % 100;
    return `${h ? ones[h] + ' Hundred' : ''}${h && rem ? ' ' : ''}${twoDigits(rem)}`.trim();
  };

  const rounded = Math.round((Number(amount) || 0) * 100);
  const rupees = Math.floor(rounded / 100);
  const paise = rounded % 100;

  if (rupees === 0 && paise === 0) return 'Zero Rupees Only';

  const crore = Math.floor(rupees / 10000000);
  const lakh = Math.floor((rupees % 10000000) / 100000);
  const thousand = Math.floor((rupees % 100000) / 1000);
  const rest = rupees % 1000;

  const parts: string[] = [];
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));

  let result = parts.length ? `${parts.join(' ')} Rupees` : '';
  if (paise > 0) {
    result += `${result ? ' and ' : ''}${twoDigits(paise)} Paise`;
  }
  return `${result} Only`;
}

export function isInvoiceOverdue(
  dueDate: string,
  status: string,
  todayStr?: string
): boolean {
  if (status === 'paid') return false;
  if (!dueDate) return false;
  const today = todayStr || new Date().toISOString().slice(0, 10);
  return dueDate < today;
}
