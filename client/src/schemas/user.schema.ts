import { z } from 'zod';

export const USER_ROLE_VALUES = [
  'SUPER_ADMIN',
  'COMPANY_ADMIN',
  'SALES_MANAGER',
  'SALES_EXECUTIVE',
] as const;

export const createUserFormSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required'),
  lastName: z.string().trim().min(1, 'Last name is required'),
  email: z.string().trim().email('Valid work email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  phone: z.string().optional().default(''),
  role: z.enum(['COMPANY_ADMIN', 'SALES_MANAGER', 'SALES_EXECUTIVE']).default('SALES_EXECUTIVE'),
  teamId: z.string().optional().default(''),
});

export type CreateUserFormData = z.infer<typeof createUserFormSchema>;

export const updateUserFormSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required'),
  lastName: z.string().trim().min(1, 'Last name is required'),
  phone: z.string().optional().default(''),
  role: z.enum(USER_ROLE_VALUES),
  teamId: z.string().optional().default(''),
  isActive: z.boolean().default(true),
});

export type UpdateUserFormData = z.infer<typeof updateUserFormSchema>;

export const createTeamFormSchema = z.object({
  name: z.string().trim().min(1, 'Team name is required'),
  description: z.string().optional().default(''),
  managerId: z.string().optional().default(''),
});

export type CreateTeamFormData = z.infer<typeof createTeamFormSchema>;
