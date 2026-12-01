import { z } from 'zod';

export const dealFormSchema = z.object({
  customerId: z.string().uuid('Please select a customer account'),
  stageId: z.string().uuid('Please select a pipeline stage'),
  title: z.string().trim().min(1, 'Deal title is required'),
  value: z.coerce.number().min(0, 'Deal value must be non-negative').default(0),
  probability: z.coerce.number().int().min(0, 'Min 0%').max(100, 'Max 100%').default(50),
  expectedCloseDate: z.string().optional().default(''),
  notes: z.string().optional().default(''),
});

export type DealFormData = z.infer<typeof dealFormSchema>;

export const dealUpdateSchema = z.object({
  title: z.string().trim().min(1, 'Deal title is required'),
  value: z.coerce.number().min(0, 'Deal value must be non-negative').default(0),
  probability: z.coerce.number().int().min(0, 'Min 0%').max(100, 'Max 100%').default(50),
  expectedCloseDate: z.string().optional().default(''),
  notes: z.string().optional().default(''),
});

export type DealUpdateFormData = z.infer<typeof dealUpdateSchema>;

export const closeDealSchema = z.object({
  winLossReason: z.string().trim().min(1, 'Win / loss reason is required'),
});

export type CloseDealFormData = z.infer<typeof closeDealSchema>;
