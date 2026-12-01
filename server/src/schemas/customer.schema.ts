import { z } from 'zod';

export const createCustomerSchema = z.object({
  body: z.object({
    companyName: z.string().min(1, 'Company name is required'),
    website: z.string().optional().nullable(),
    industry: z.string().optional().nullable(),
    annualRevenue: z.number().nonnegative().optional().nullable(),
    phone: z.string().optional().nullable(),
    address: z.string().optional().nullable(),
    city: z.string().optional().nullable(),
    country: z.string().optional().nullable(),
    primaryContact: z
      .object({
        firstName: z.string().min(1, 'Contact first name is required'),
        lastName: z.string().min(1, 'Contact last name is required'),
        email: z.string().email('Valid contact email is required'),
        phone: z.string().optional().nullable(),
        jobTitle: z.string().optional().nullable(),
      })
      .optional()
      .nullable(),
  }),
});

export const updateCustomerSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid customer UUID'),
  }),
  body: z.object({
    companyName: z.string().min(1).optional(),
    website: z.string().optional().nullable(),
    industry: z.string().optional().nullable(),
    annualRevenue: z.number().nonnegative().optional().nullable(),
    phone: z.string().optional().nullable(),
    address: z.string().optional().nullable(),
    city: z.string().optional().nullable(),
    country: z.string().optional().nullable(),
  }),
});

export const addContactSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid customer UUID'),
  }),
  body: z.object({
    firstName: z.string().min(1, 'First name is required'),
    lastName: z.string().min(1, 'Last name is required'),
    email: z.string().email('Valid email is required'),
    phone: z.string().optional().nullable(),
    jobTitle: z.string().optional().nullable(),
    isPrimary: z.boolean().default(false),
  }),
});
