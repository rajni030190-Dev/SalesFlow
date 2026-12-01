import { z } from 'zod';

export const ACTIVITY_TYPE_VALUES = ['CALL', 'MEETING', 'EMAIL', 'NOTE', 'TASK'] as const;
export const ACTIVITY_STATUS_VALUES = ['PENDING', 'COMPLETED', 'CANCELLED'] as const;

export const activityFormSchema = z.object({
  type: z.enum(ACTIVITY_TYPE_VALUES).default('CALL'),
  subject: z.string().trim().min(1, 'Subject is required'),
  description: z.string().optional().default(''),
  scheduledAt: z.string().min(1, 'Scheduled date and time is required'),
});

export type ActivityFormData = z.infer<typeof activityFormSchema>;

export const activityUpdateSchema = activityFormSchema.extend({
  status: z.enum(ACTIVITY_STATUS_VALUES).default('PENDING'),
});

export type ActivityUpdateFormData = z.infer<typeof activityUpdateSchema>;
