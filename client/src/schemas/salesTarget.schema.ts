import { z } from 'zod';

export const TARGET_PERIOD_VALUES = ['MONTHLY', 'QUARTERLY', 'ANNUAL'] as const;

export const salesTargetFormSchema = z
  .object({
    assigneeType: z.enum(['USER', 'TEAM']).default('USER'),
    userId: z.string().optional().default(''),
    teamId: z.string().optional().default(''),
    period: z.enum(TARGET_PERIOD_VALUES).default('QUARTERLY'),
    revenueTarget: z.coerce.number().positive('Target revenue must be greater than zero'),
    dealCountTarget: z.coerce.number().int().min(0, 'Deal count must be zero or greater').default(0),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().min(1, 'End date is required'),
  })
  .superRefine((data, ctx) => {
    if (data.assigneeType === 'USER' && !data.userId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please select a sales representative',
        path: ['userId'],
      });
    }
    if (data.assigneeType === 'TEAM' && !data.teamId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please select a sales team',
        path: ['teamId'],
      });
    }
    if (data.startDate && data.endDate && new Date(data.endDate) < new Date(data.startDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'End date must be on or after start date',
        path: ['endDate'],
      });
    }
  });

export type SalesTargetFormData = z.infer<typeof salesTargetFormSchema>;

export const salesTargetUpdateSchema = z
  .object({
    period: z.enum(TARGET_PERIOD_VALUES).default('QUARTERLY'),
    revenueTarget: z.coerce.number().positive('Target revenue must be greater than zero'),
    dealCountTarget: z.coerce.number().int().min(0, 'Deal count must be zero or greater').default(0),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().min(1, 'End date is required'),
  })
  .refine((data) => !data.startDate || !data.endDate || new Date(data.endDate) >= new Date(data.startDate), {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  });

export type SalesTargetUpdateFormData = z.infer<typeof salesTargetUpdateSchema>;
