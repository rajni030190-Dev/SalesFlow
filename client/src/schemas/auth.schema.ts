import { z } from 'zod';

export const loginFormSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export type LoginFormData = z.infer<typeof loginFormSchema>;

export const registerFormSchema = z.object({
  organizationName: z.string().trim().min(2, 'Company name must be at least 2 characters'),
  adminFirstName: z.string().trim().min(1, 'First name is required'),
  adminLastName: z.string().trim().min(1, 'Last name is required'),
  adminEmail: z.string().trim().email('Please enter a valid work email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export type RegisterFormData = z.infer<typeof registerFormSchema>;
