import { z } from 'zod';

export const createSalesTargetSchema = z.object({
  body: z.object({
    userId: z.string().uuid().optional().nullable(),
    teamId: z.string().uuid().optional().nullable(),
    period: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUAL']).default('MONTHLY'),
    startDate: z.string(),
    endDate: z.string(),
    revenueTarget: z.number().nonnegative().default(0),
    dealCountTarget: z.number().int().nonnegative().default(0),
  }),
});

export const updateSalesTargetSchema = z.object({
  body: z.object({
    period: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUAL']).optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    revenueTarget: z.number().nonnegative().optional(),
    dealCountTarget: z.number().int().nonnegative().optional(),
    achievedRevenue: z.number().nonnegative().optional(),
    achievedDeals: z.number().int().nonnegative().optional(),
  }),
});
