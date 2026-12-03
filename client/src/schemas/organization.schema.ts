import { z } from 'zod';

export const organizationSettingsSchema = z.object({
  name: z.string().trim().min(1, 'Organization name is required'),
  currency: z
    .string()
    .trim()
    .length(3, 'Currency must be a 3-letter ISO code (e.g. USD, EUR)')
    .transform((val) => val.toUpperCase()),
  timezone: z.string().trim().min(1, 'Timezone is required').default('UTC'),
  logoUrl: z
    .string()
    .trim()
    .refine((val) => val === '' || /^https?:\/\/.+/.test(val), 'Logo URL must be a valid http(s) URL')
    .optional()
    .default(''),
});

export type OrganizationSettingsFormData = z.infer<typeof organizationSettingsSchema>;
