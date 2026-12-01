import { z } from 'zod';

export const customerFormSchema = z.object({
  companyName: z.string().trim().min(1, 'Company name is required'),
  website: z.string().optional().default(''),
  industry: z.string().optional().default(''),
  addressLine: z.string().optional().default(''),
  city: z.string().optional().default(''),
  state: z.string().optional().default(''),
  country: z.string().optional().default(''),
  postalCode: z.string().optional().default(''),
  contactFirstName: z.string().trim().min(1, 'Primary contact first name is required'),
  contactLastName: z.string().trim().min(1, 'Primary contact last name is required'),
  contactEmail: z.string().trim().email('Valid contact email is required'),
  contactPhone: z.string().optional().default(''),
  contactJobTitle: z.string().optional().default(''),
});

export type CustomerFormData = z.infer<typeof customerFormSchema>;

export const customerUpdateSchema = z.object({
  companyName: z.string().trim().min(1, 'Company name is required'),
  website: z.string().optional().default(''),
  industry: z.string().optional().default(''),
  addressLine: z.string().optional().default(''),
  city: z.string().optional().default(''),
  state: z.string().optional().default(''),
  country: z.string().optional().default(''),
  postalCode: z.string().optional().default(''),
});

export type CustomerUpdateFormData = z.infer<typeof customerUpdateSchema>;

export const contactFormSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required'),
  lastName: z.string().trim().min(1, 'Last name is required'),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().optional().default(''),
  jobTitle: z.string().optional().default(''),
  isPrimary: z.boolean().default(false),
});

export type ContactFormData = z.infer<typeof contactFormSchema>;
