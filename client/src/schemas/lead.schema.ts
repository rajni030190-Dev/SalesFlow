import { z } from 'zod';

export const LEAD_SOURCE_VALUES = [
  'WEBSITE',
  'REFERRAL',
  'COLD_CALL',
  'SOCIAL',
  'TRADE_SHOW',
  'OTHER',
] as const;

export const LEAD_STATUS_VALUES = [
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'UNQUALIFIED',
  'CONVERTED',
] as const;

export const LEAD_PRIORITY_VALUES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;

export const leadFormSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required'),
  lastName: z.string().trim().min(1, 'Last name is required'),
  companyName: z.string().optional().default(''),
  email: z.string().trim().email('Please enter a valid email address'),
  phone: z.string().optional().default(''),
  source: z.enum(LEAD_SOURCE_VALUES).default('WEBSITE'),
  priority: z.enum(LEAD_PRIORITY_VALUES).default('MEDIUM'),
  estimatedValue: z.coerce.number().min(0, 'Estimated value must be non-negative').default(0),
  notes: z.string().optional().default(''),
  assignedUserId: z.string().optional().default(''),
});

export type LeadFormData = z.infer<typeof leadFormSchema>;

export const leadUpdateSchema = leadFormSchema.extend({
  status: z.enum(LEAD_STATUS_VALUES).default('NEW'),
});

export type LeadUpdateFormData = z.infer<typeof leadUpdateSchema>;

export const convertLeadFormSchema = z.object({
  createDeal: z.boolean().default(true),
  dealTitle: z.string().trim().min(1, 'Deal title is required'),
  dealValue: z.coerce.number().min(0, 'Deal value must be non-negative').default(0),
});

export type ConvertLeadFormData = z.infer<typeof convertLeadFormSchema>;
