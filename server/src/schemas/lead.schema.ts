import { z } from 'zod';

export const createLeadSchema = z.object({
  body: z.object({
    firstName: z.string().min(1, 'First name is required'),
    lastName: z.string().min(1, 'Last name is required'),
    companyName: z.string().optional().nullable(),
    email: z.string().email('Valid email is required'),
    phone: z.string().optional().nullable(),
    source: z.enum(['WEBSITE', 'REFERRAL', 'COLD_CALL', 'SOCIAL', 'TRADE_SHOW', 'OTHER']).default('WEBSITE'),
    status: z.enum(['NEW', 'CONTACTED', 'QUALIFIED', 'UNQUALIFIED', 'CONVERTED']).default('NEW'),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
    estimatedValue: z.number().nonnegative().default(0),
    notes: z.string().optional().nullable(),
    assignedUserId: z.string().uuid().optional().nullable(),
  }),
});

export const updateLeadSchema = z.object({
  body: z.object({
    firstName: z.string().min(1).optional(),
    lastName: z.string().min(1).optional(),
    companyName: z.string().optional().nullable(),
    email: z.string().email().optional(),
    phone: z.string().optional().nullable(),
    source: z.enum(['WEBSITE', 'REFERRAL', 'COLD_CALL', 'SOCIAL', 'TRADE_SHOW', 'OTHER']).optional(),
    status: z.enum(['NEW', 'CONTACTED', 'QUALIFIED', 'UNQUALIFIED', 'CONVERTED']).optional(),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
    estimatedValue: z.number().nonnegative().optional(),
    notes: z.string().optional().nullable(),
    assignedUserId: z.string().uuid().optional().nullable(),
  }),
});

export const convertLeadSchema = z.object({
  body: z.object({
    createDeal: z.boolean().default(true),
    dealTitle: z.string().optional(),
    dealValue: z.number().nonnegative().optional(),
    expectedCloseDate: z.string().optional(),
  }),
});
