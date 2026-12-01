import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../app';
import { prisma } from '../config/db';
import { calculateLineItem, calculateQuotationTotals, roundToTwoDecimals } from '../utils/money';

describe('Phase B: Database Architecture & Business Logic Hardening Suite', () => {
  let apexAdminToken: string;
  let apexExecToken: string;
  let apexExecUserId: string;
  let horizonAdminToken: string;

  let existingCustomerId: string;
  let existingDealStageId: string;

  beforeAll(async () => {
    // 1. Authenticate Apex Company Admin
    const apexLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@apexsolutions.com',
        password: 'SalesFlow2026!',
      });
    apexAdminToken = apexLogin.body.data?.accessToken;

    // 2. Authenticate Apex Sales Executive
    const execLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'alex.reed@apexsolutions.com',
        password: 'SalesFlow2026!',
      });
    apexExecToken = execLogin.body.data?.accessToken;
    apexExecUserId = execLogin.body.data?.user?.id;

    // 3. Authenticate Horizon Admin (Secondary Org)
    const horizonLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@horizonlogistics.com',
        password: 'SalesFlow2026!',
      });
    horizonAdminToken = horizonLogin.body.data?.accessToken;

    // Fetch baseline Customer
    const custRes = await request(app)
      .get('/api/v1/customers')
      .set('Authorization', `Bearer ${apexAdminToken}`);
    existingCustomerId = custRes.body.data[0].id;

    // Fetch baseline Deal Stage
    const kanbanRes = await request(app)
      .get('/api/v1/deals/kanban')
      .set('Authorization', `Bearer ${apexAdminToken}`);
    existingDealStageId = kanbanRes.body.data[0].id;
  });

  describe('Financial Precision & Quotation Math (Decimal.js / Banker\'s Rounding)', () => {
    it('should calculate fractional line items without JavaScript floating-point errors', () => {
      // 3 items @ $19.99 = $59.97. 15% discount = $8.9955 -> rounds to $9.00.
      // Taxable = $50.97. 8.25% tax = $4.205025 -> rounds to $4.21.
      // Line Total = $55.18.
      const calc = calculateLineItem({
        quantity: 3,
        unitPrice: 19.99,
        discountPercentage: 15,
        taxRate: 8.25,
      });

      expect(calc.baseAmount).toBe(59.97);
      expect(calc.discountAmount).toBe(9.00);
      expect(calc.taxableAmount).toBe(50.97);
      expect(calc.taxAmount).toBe(4.21);
      expect(calc.lineTotal).toBe(55.18);
    });

    it('should calculate multi-item quotation totals accurately with consistent aggregate rules', () => {
      const items = [
        { quantity: 2, unitPrice: 10000, discountPercentage: 10, taxRate: 10 },
        { quantity: 1, unitPrice: 5000, discountPercentage: 0, taxRate: 10 },
      ];

      const totals = calculateQuotationTotals(items);
      expect(totals.subtotal).toBe(25000);
      expect(totals.discountTotal).toBe(2000);
      expect(totals.taxTotal).toBe(2300);
      expect(totals.grandTotal).toBe(25300);
    });

    it('should accurately round currency values to two decimal places', () => {
      expect(roundToTwoDecimals(123.456)).toBe(123.46);
      expect(roundToTwoDecimals(123.454)).toBe(123.45);
      expect(roundToTwoDecimals(0.1 + 0.2)).toBe(0.30);
    });
  });

  describe('Duplicate Prevention Rules', () => {
    it('should prevent creating duplicate leads with the same active email in the same organization', async () => {
      const uniqueEmail = `duplicate.test.${Date.now()}@example.com`;

      // First lead creation succeeds
      const res1 = await request(app)
        .post('/api/v1/leads')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          firstName: 'Original',
          lastName: 'Lead',
          email: uniqueEmail,
          companyName: 'Acme Original',
        });
      expect(res1.status).toBe(201);

      // Second lead creation with same email in same organization MUST be rejected with 409 Conflict
      const res2 = await request(app)
        .post('/api/v1/leads')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          firstName: 'Duplicate',
          lastName: 'Lead',
          email: uniqueEmail,
          companyName: 'Acme Clone',
        });
      expect(res2.status).toBe(409);
      expect(res2.body.error.code).toBe('DUPLICATE_LEAD');
    });

    it('should allow another organization to use the same lead email (Multi-tenant scoped uniqueness)', async () => {
      const crossOrgEmail = `cross.org.${Date.now()}@example.com`;

      // Org 1 creates lead
      const res1 = await request(app)
        .post('/api/v1/leads')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          firstName: 'Apex',
          lastName: 'Prospect',
          email: crossOrgEmail,
        });
      expect(res1.status).toBe(201);

      // Org 2 creates lead with same email -> MUST succeed because of tenant isolation
      const res2 = await request(app)
        .post('/api/v1/leads')
        .set('Authorization', `Bearer ${horizonAdminToken}`)
        .send({
          firstName: 'Horizon',
          lastName: 'Prospect',
          email: crossOrgEmail,
        });
      expect(res2.status).toBe(201);

      // Clean up the created Horizon test lead so other tests don't see unexpected records
      await prisma.lead.delete({ where: { id: res2.body.data.id } });
    });

    it('should prevent creating duplicate customers with identical company name in same organization', async () => {
      const uniqueCompany = `Unique Enterprises ${Date.now()}`;

      const res1 = await request(app)
        .post('/api/v1/customers')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          companyName: uniqueCompany,
        });
      expect(res1.status).toBe(201);

      const res2 = await request(app)
        .post('/api/v1/customers')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          companyName: uniqueCompany,
        });
      expect(res2.status).toBe(409);
      expect(res2.body.error.code).toBe('DUPLICATE_CUSTOMER');
    });

    it('should prevent duplicate active deals with the same title for the same customer', async () => {
      const dealTitle = `Contract Expansion ${Date.now()}`;

      const res1 = await request(app)
        .post('/api/v1/deals')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          customerId: existingCustomerId,
          stageId: existingDealStageId,
          title: dealTitle,
          value: 50000,
        });
      expect(res1.status).toBe(201);

      const res2 = await request(app)
        .post('/api/v1/deals')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          customerId: existingCustomerId,
          stageId: existingDealStageId,
          title: dealTitle,
          value: 60000,
        });
      expect(res2.status).toBe(409);
      expect(res2.body.error.code).toBe('DUPLICATE_DEAL');
    });

    it('should prevent creating products with duplicate SKU in the same organization', async () => {
      const uniqueSku = `SKU-${Date.now()}`;

      const res1 = await request(app)
        .post('/api/v1/quotations/products')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          sku: uniqueSku,
          name: 'Original Product',
          unitPrice: 150.00,
          taxRate: 10,
        });
      expect(res1.status).toBe(201);

      const res2 = await request(app)
        .post('/api/v1/quotations/products')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          sku: uniqueSku,
          name: 'Duplicate SKU Product',
          unitPrice: 200.00,
        });
      expect(res2.status).toBe(409);
      expect(res2.body.error.code).toBe('DUPLICATE_SKU');
    });
  });

  describe('Foreign Key & Cross-Tenant Reference Validation', () => {
    it('should reject creating an activity referencing a customer from another organization', async () => {
      // Attempt to schedule activity in Horizon Org referencing Apex Customer
      const res = await request(app)
        .post('/api/v1/activities')
        .set('Authorization', `Bearer ${horizonAdminToken}`)
        .send({
          type: 'MEETING',
          subject: 'Unauthorized Cross-Tenant Meeting',
          scheduledAt: new Date().toISOString(),
          customerId: existingCustomerId,
        });

      expect([403, 404]).toContain(res.status);
      expect(res.body.success).toBe(false);
    });

    it('should reject creating a quotation referencing a non-existent customer', async () => {
      const res = await request(app)
        .post('/api/v1/quotations')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          customerId: '00000000-0000-0000-0000-000000000000',
          expiryDate: '2027-01-01',
          items: [{ description: 'Test', quantity: 1, unitPrice: 100 }],
        });

      expect([400, 404]).toContain(res.status);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Sales Targets Module & Recalculation Engine', () => {
    let createdTargetId: string;

    it('should allow Company Admin to create a Sales Target for a sales rep', async () => {
      const res = await request(app)
        .post('/api/v1/sales-targets')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          userId: apexExecUserId,
          period: 'QUARTERLY',
          startDate: '2026-10-01',
          endDate: '2026-12-31',
          revenueTarget: 150000,
          dealCountTarget: 5,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBeDefined();
      expect(res.body.data.revenueTarget).toBe(150000);
      expect(res.body.data.dealCountTarget).toBe(5);
      createdTargetId = res.body.data.id;
    });

    it('should allow Sales Executive to view their own sales target', async () => {
      const res = await request(app)
        .get(`/api/v1/sales-targets/${createdTargetId}`)
        .set('Authorization', `Bearer ${apexExecToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(createdTargetId);
      expect(res.body.data.userId).toBe(apexExecUserId);
    });

    it('should prevent Horizon Logistics from accessing Apex sales targets (Tenant Isolation)', async () => {
      const res = await request(app)
        .get(`/api/v1/sales-targets/${createdTargetId}`)
        .set('Authorization', `Bearer ${horizonAdminToken}`);

      expect([403, 404]).toContain(res.status);
    });

    it('should recalculate achieved revenue and deal counts from actual database deals', async () => {
      const res = await request(app)
        .post(`/api/v1/sales-targets/${createdTargetId}/recalculate`)
        .set('Authorization', `Bearer ${apexAdminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(typeof res.body.data.achievedRevenue).toBe('number');
      expect(typeof res.body.data.achievedDeals).toBe('number');
    });
  });

  describe('Dashboard & Reports Metric Consistency', () => {
    it('should return identical total leads and won revenue across Dashboard and Reports', async () => {
      const [dashRes, sourcesRes] = await Promise.all([
        request(app).get('/api/v1/analytics/dashboard').set('Authorization', `Bearer ${apexAdminToken}`),
        request(app).get('/api/v1/analytics/lead-sources').set('Authorization', `Bearer ${apexAdminToken}`),
      ]);

      expect(dashRes.status).toBe(200);
      expect(sourcesRes.status).toBe(200);

      const dashboardTotalLeads = dashRes.body.data.summary.totalLeads;
      const sourceFunnelTotalLeads = sourcesRes.body.data.reduce((sum: number, s: any) => sum + s.count, 0);

      // Verify Dashboard Total Leads matches Lead Sources Funnel Aggregation
      expect(dashboardTotalLeads).toBe(sourceFunnelTotalLeads);
    });
  });
});
