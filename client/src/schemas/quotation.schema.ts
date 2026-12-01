import { z } from 'zod';

export const quotationItemFormSchema = z.object({
  productId: z.string().optional().default(''),
  description: z.string().trim().min(1, 'Item description is required'),
  quantity: z.coerce.number().int().min(1, 'Qty must be at least 1').default(1),
  unitPrice: z.coerce.number().min(0, 'Unit price cannot be negative').default(0),
  discountPercentage: z.coerce.number().min(0, 'Min 0%').max(100, 'Max 100%').default(0),
  taxRate: z.coerce.number().min(0, 'Min 0%').max(100, 'Max 100%').default(0),
});

export const quotationFormSchema = z.object({
  customerId: z.string().uuid('Please select a target customer'),
  dealId: z.string().optional().default(''),
  expiryDate: z.string().min(1, 'Expiry date is required'),
  notes: z.string().optional().default(''),
  terms: z.string().optional().default(''),
  items: z.array(quotationItemFormSchema).min(1, 'At least one line item is required'),
});

export type QuotationItemFormData = z.infer<typeof quotationItemFormSchema>;
export type QuotationFormData = z.infer<typeof quotationFormSchema>;
