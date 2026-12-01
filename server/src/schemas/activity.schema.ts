import { z } from 'zod';

export const createActivitySchema = z.object({
  body: z.object({
    type: z.enum(['CALL', 'MEETING', 'EMAIL', 'NOTE', 'TASK']).default('TASK'),
    subject: z.string().min(1, 'Subject is required'),
    description: z.string().optional().nullable(),
    scheduledAt: z.string(),
    reminderAt: z.string().optional().nullable(),
    leadId: z.string().uuid().optional().nullable(),
    customerId: z.string().uuid().optional().nullable(),
    dealId: z.string().uuid().optional().nullable(),
  }),
});

export const updateActivitySchema = z.object({
  body: z.object({
    type: z.enum(['CALL', 'MEETING', 'EMAIL', 'NOTE', 'TASK']).optional(),
    subject: z.string().min(1).optional(),
    description: z.string().optional().nullable(),
    scheduledAt: z.string().optional(),
    status: z.enum(['PENDING', 'COMPLETED', 'CANCELLED']).optional(),
  }),
});
