import { z } from 'zod';

export const createUserSchema = z.object({
  body: z.object({
    firstName: z.string().min(1, 'First name is required'),
    lastName: z.string().min(1, 'Last name is required'),
    email: z.string().email('Valid email is required'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    role: z.enum(['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER', 'SALES_EXECUTIVE']),
    phone: z.string().optional().nullable(),
    teamId: z.string().uuid().optional().nullable(),
  }),
});

export const updateUserSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid user UUID'),
  }),
  body: z.object({
    firstName: z.string().min(1).optional(),
    lastName: z.string().min(1).optional(),
    phone: z.string().optional().nullable(),
    role: z.enum(['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER', 'SALES_EXECUTIVE']).optional(),
    teamId: z.string().uuid().optional().nullable(),
    isActive: z.boolean().optional(),
  }),
});

export const createTeamSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Team name is required'),
    description: z.string().optional().nullable(),
    managerId: z.string().uuid().optional().nullable(),
  }),
});

export const createInvitationSchema = z.object({
  body: z.object({
    firstName: z.string().trim().min(1, 'First name is required').max(100),
    lastName: z.string().trim().min(1, 'Last name is required').max(100),
    email: z.string().trim().email('Valid email is required'),
    role: z.enum(['COMPANY_ADMIN', 'SALES_MANAGER', 'SALES_EXECUTIVE']).default('SALES_EXECUTIVE'),
    teamId: z.string().uuid().optional().nullable(),
  }),
});

export const acceptInvitationSchema = z.object({
  body: z.object({
    token: z.string().min(16, 'Valid invitation token is required'),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  }),
});
