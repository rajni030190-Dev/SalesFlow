import { z } from 'zod';

export const updateOrganizationSchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    domain: z.string().optional().nullable(),
    logoUrl: z.string().url().optional().nullable(),
    timezone: z.string().optional(),
    currency: z.string().length(3).optional(),
    address: z.string().optional().nullable(),
    phone: z.string().optional().nullable(),
  }),
});
