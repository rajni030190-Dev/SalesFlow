import { Prisma } from '@prisma/client';

export type DecimalValue = Prisma.Decimal | number | string;

export interface LineItemCalculationInput {
  quantity: number;
  unitPrice: number;
  discountPercentage?: number;
  taxRate?: number;
}

export interface LineItemCalculationResult {
  quantity: number;
  unitPrice: number;
  discountPercentage: number;
  taxRate: number;
  baseAmount: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  lineTotal: number;
}

export interface QuotationCalculationResult {
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  items: LineItemCalculationResult[];
}

/**
 * Rounds a Decimal or number to 2 decimal places (standard financial currency cents).
 */
export function roundToTwoDecimals(val: DecimalValue): number {
  return new Prisma.Decimal(val).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}

/**
 * Calculates a single quotation line item with exact Decimal arithmetic.
 */
export function calculateLineItem(item: LineItemCalculationInput): LineItemCalculationResult {
  const qty = new Prisma.Decimal(item.quantity || 1);
  const unitPrice = new Prisma.Decimal(item.unitPrice || 0);
  const discountPct = new Prisma.Decimal(item.discountPercentage || 0);
  const taxRate = new Prisma.Decimal(item.taxRate || 0);

  // 1. Base Amount = qty * unitPrice
  const baseAmount = qty.mul(unitPrice);

  // 2. Discount Amount = baseAmount * (discountPct / 100)
  const discountAmount = baseAmount.mul(discountPct.div(100));

  // 3. Taxable Amount = baseAmount - discountAmount
  const taxableAmount = baseAmount.sub(discountAmount);

  // 4. Tax Amount = taxableAmount * (taxRate / 100)
  const taxAmount = taxableAmount.mul(taxRate.div(100));

  // 5. Line Total = taxableAmount + taxAmount
  const lineTotal = taxableAmount.add(taxAmount);

  return {
    quantity: qty.toNumber(),
    unitPrice: roundToTwoDecimals(unitPrice),
    discountPercentage: roundToTwoDecimals(discountPct),
    taxRate: roundToTwoDecimals(taxRate),
    baseAmount: roundToTwoDecimals(baseAmount),
    discountAmount: roundToTwoDecimals(discountAmount),
    taxableAmount: roundToTwoDecimals(taxableAmount),
    taxAmount: roundToTwoDecimals(taxAmount),
    lineTotal: roundToTwoDecimals(lineTotal),
  };
}

/**
 * Calculates aggregate totals for an entire quotation with exact Decimal arithmetic.
 */
export function calculateQuotationTotals(items: LineItemCalculationInput[]): QuotationCalculationResult {
  let subtotal = new Prisma.Decimal(0);
  let discountTotal = new Prisma.Decimal(0);
  let taxTotal = new Prisma.Decimal(0);

  const calculatedItems = items.map((item) => {
    const calc = calculateLineItem(item);
    subtotal = subtotal.add(new Prisma.Decimal(calc.baseAmount));
    discountTotal = discountTotal.add(new Prisma.Decimal(calc.discountAmount));
    taxTotal = taxTotal.add(new Prisma.Decimal(calc.taxAmount));
    return calc;
  });

  const grandTotal = subtotal.sub(discountTotal).add(taxTotal);

  return {
    subtotal: roundToTwoDecimals(subtotal),
    discountTotal: roundToTwoDecimals(discountTotal),
    taxTotal: roundToTwoDecimals(taxTotal),
    grandTotal: roundToTwoDecimals(grandTotal),
    items: calculatedItems,
  };
}

/**
 * Safely sums an array of monetary values with Decimal precision.
 */
export function sumMoney(values: (number | null | undefined)[]): number {
  return values.reduce<Prisma.Decimal>((sum, val) => {
    return sum.add(new Prisma.Decimal(val || 0));
  }, new Prisma.Decimal(0)).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}
