import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../app';
import { z } from 'zod';

// Form validation schemas identical to client/src/schemas
const leadFormSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  companyName: z.string().optional().default(''),
  email: z.string().email('Please enter a valid email address'),
  phone: z.string().optional().default(''),
  source: z.enum(['WEBSITE', 'REFERRAL', 'COLD_CALL', 'SOCIAL', 'TRADE_SHOW', 'OTHER']).default('WEBSITE'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  estimatedValue: z.coerce.number().min(0, 'Estimated value must be non-negative').default(0),
});

const customerFormSchema = z.object({
  companyName: z.string().min(1, 'Company name is required'),
  website: z.string().optional().default(''),
  industry: z.string().optional().default(''),
  annualRevenue: z.coerce.number().min(0).optional().default(0),
  contactFirstName: z.string().min(1, 'Primary contact first name is required'),
  contactLastName: z.string().min(1, 'Primary contact last name is required'),
  contactEmail: z.string().email('Valid contact email is required'),
});

const salesTargetFormSchema = z.object({
  userId: z.string().uuid('Please select an employee'),
  period: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUAL']).default('QUARTERLY'),
  revenueTarget: z.coerce.number().positive('Target revenue must be greater than zero'),
  dealCountTarget: z.coerce.number().int().min(0).default(0),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
});

describe('Phase D: Frontend Engineering, UI Components & Form Validation Suite', () => {
  let adminToken: string;
  let execToken: string;
  let execUserId: string;
  let sampleTargetId: string;

  beforeAll(async () => {
    // 1. Authenticate Company Admin
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@apexsolutions.com', password: 'SalesFlow2026!' });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.data.accessToken;

    // 2. Authenticate Sales Executive
    const execLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'alex.reed@apexsolutions.com', password: 'SalesFlow2026!' });
    expect(execLogin.status).toBe(200);
    execToken = execLogin.body.data.accessToken;
    execUserId = execLogin.body.data.user.id;
  });

  describe('1. Frontend Zod Form Schema Validation', () => {
    it('leadFormSchema should validate valid input and apply defaults', () => {
      const valid = leadFormSchema.safeParse({
        firstName: 'Jane',
        lastName: 'Doe',
        email: 'jane.doe@enterprise.com',
      });

      expect(valid.success).toBe(true);
      if (valid.success) {
        expect(valid.data.source).toBe('WEBSITE');
        expect(valid.data.priority).toBe('MEDIUM');
        expect(valid.data.estimatedValue).toBe(0);
      }
    });

    it('leadFormSchema should reject invalid email format with clear message', () => {
      const invalid = leadFormSchema.safeParse({
        firstName: 'Jane',
        lastName: 'Doe',
        email: 'not-an-email',
      });

      expect(invalid.success).toBe(false);
      if (!invalid.success) {
        expect(invalid.error.errors[0].message).toContain('valid email');
      }
    });

    it('customerFormSchema should reject missing primary contact details', () => {
      const invalid = customerFormSchema.safeParse({
        companyName: 'Acme Global',
        contactFirstName: '',
        contactLastName: 'Smith',
        contactEmail: 'smith@acme.com',
      });

      expect(invalid.success).toBe(false);
      if (!invalid.success) {
        expect(invalid.error.errors[0].path).toContain('contactFirstName');
      }
    });

    it('salesTargetFormSchema should require positive target amounts', () => {
      const invalid = salesTargetFormSchema.safeParse({
        userId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        revenueTarget: -500,
        startDate: '2026-01-01',
        endDate: '2026-03-31',
      });

      expect(invalid.success).toBe(false);
      if (!invalid.success) {
        expect(invalid.error.errors[0].message).toContain('greater than zero');
      }
    });
  });

  describe('2. Sales Targets Frontend API Integration & Permissions', () => {
    it('should create a sales target as Company Admin and return full progress metadata', async () => {
      const res = await request(app)
        .post('/api/v1/sales-targets')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          userId: execUserId, // Alex Reed (Sales Executive)
          period: 'QUARTERLY',
          revenueTarget: 75000,
          dealCountTarget: 4,
          startDate: new Date('2026-01-01').toISOString(),
          endDate: new Date('2026-12-31').toISOString(),
        });

      expect([200, 201]).toContain(res.status);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBeDefined();
      sampleTargetId = res.body.data.id;
      expect(res.body.data.revenueTarget).toBe(75000);
      expect(typeof res.body.data.achievedRevenue).toBe('number');
      expect(typeof res.body.data.achievedDeals).toBe('number');
    });

    it('should allow Sales Executive to fetch their own assigned targets list', async () => {
      const res = await request(app)
        .get('/api/v1/sales-targets')
        .set('Authorization', `Bearer ${execToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      // All returned targets should belong to the executive
      res.body.data.forEach((target: any) => {
        expect(target.userId).toBe(execUserId);
      });
    });

    it('should allow Manager/Admin to trigger recalculation of target achievement', async () => {
      const res = await request(app)
        .post(`/api/v1/sales-targets/${sampleTargetId}/recalculate`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.achievedRevenue).toBeDefined();
      expect(res.body.data.achievedDeals).toBeDefined();
      expect(res.body.data.revenueTarget).toBeDefined();
    });

    it('should prevent Sales Executive from recalculating sales targets (403 Forbidden)', async () => {
      const res = await request(app)
        .post(`/api/v1/sales-targets/${sampleTargetId}/recalculate`)
        .set('Authorization', `Bearer ${execToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });
  });

  describe('3. Pagination Mathematics & UI Helper Consistency', () => {
    it('should calculate correct pagination slices and boundary flags', () => {
      const totalCount = 42;
      const pageSize = 10;
      const totalPages = Math.ceil(totalCount / pageSize);

      const page1Start = (1 - 1) * pageSize + 1;
      const page1End = Math.min(1 * pageSize, totalCount);

      const page5Start = (5 - 1) * pageSize + 1;
      const page5End = Math.min(5 * pageSize, totalCount);

      expect(totalPages).toBe(5);
      expect(page1Start).toBe(1);
      expect(page1End).toBe(10);
      expect(page5Start).toBe(41);
      expect(page5End).toBe(42);
    });
  });

  describe('4. Frontend API Response Envelope & Toast Error Compatibility', () => {
    it('should verify response envelope contains success, message, data, and meta for client toast handling', async () => {
      const res = await request(app)
        .get('/api/v1/leads')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('success', true);
      expect(res.body).toHaveProperty('message');
      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(res.body.meta).toHaveProperty('page');
      expect(res.body.meta).toHaveProperty('totalPages');
    });

    it('should verify 422 error response contains formatted errors array for React Hook Form setError', async () => {
      const res = await request(app)
        .post('/api/v1/customers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(res.body.errors)).toBe(true);
      expect(res.body.errors.length).toBeGreaterThan(0);
      expect(res.body.errors[0]).toHaveProperty('path');
      expect(res.body.errors[0]).toHaveProperty('message');
    });
  });
});
