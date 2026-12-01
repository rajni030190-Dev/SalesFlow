import { z } from 'zod';

export const quotationItemSchema = z.object({
  productId: z.string().uuid().optional().nullable(),
  description: z.string().min(1, 'Description is required'),
  quantity: z.number().int().positive().default(1),
  unitPrice: z.number().nonnegative().default(0),
  discountPercentage: z.number().min(0).max(100).default(0),
  taxRate: z.number().min(0).max(100).default(0),
});

export const createQuotationSchema = z.object({
  body: z.object({
    customerId: z.string().uuid(),
    dealId: z.string().uuid().optional().nullable(),
    expiryDate: z.string(),
    notes: z.string().optional().nullable(),
    terms: z.string().optional().nullable(),
    items: z.array(quotationItemSchema).min(1, 'At least one line item is required'),
  }),
});

export const updateQuotationStatusSchema = z.object({
  body: z.object({
    status: z.enum(['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED']),
  }),
});
