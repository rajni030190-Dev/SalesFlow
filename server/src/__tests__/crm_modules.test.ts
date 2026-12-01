import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../app';

describe('SalesFlow Domain Modules & Tenant Isolation API', () => {
  let apexAdminToken: string;
  let horizonAdminToken: string;

  beforeAll(async () => {
    // 1. Authenticate Apex Org Admin
    const apexLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@apexsolutions.com',
        password: 'SalesFlow2026!',
      });
    apexAdminToken = apexLogin.body.data.accessToken;

    // 2. Authenticate Horizon Org Admin (Secondary Org)
    const horizonLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@horizonlogistics.com',
        password: 'SalesFlow2026!',
      });
    horizonAdminToken = horizonLogin.body.data.accessToken;
  });

  describe('Lead Lifecycle & Atomic Conversion', () => {
    let createdLeadId: string;

    it('should create a new lead in Apex organization', async () => {
      const res = await request(app)
        .post('/api/v1/leads')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          firstName: 'Marcus',
          lastName: 'Aurelius',
          companyName: 'Stoic Enterprises',
          email: 'marcus@stoic.example.com',
          phone: '+1 (555) 333-2211',
          source: 'WEBSITE',
          status: 'QUALIFIED',
          priority: 'HIGH',
          estimatedValue: 75000,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBeDefined();
      expect(res.body.data.estimatedValue).toBe(75000);
      createdLeadId = res.body.data.id;
    });

    it('should atomicaly convert qualified lead to Customer and Deal', async () => {
      const res = await request(app)
        .post(`/api/v1/leads/${createdLeadId}/convert`)
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          createDeal: true,
          dealTitle: 'Stoic Cloud Infrastructure Deal',
          dealValue: 75000,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.customerId).toBeDefined();
      expect(res.body.data.dealId).toBeDefined();
      expect(res.body.data.lead.status).toBe('CONVERTED');
    });
  });

  describe('Sales Pipeline Kanban & Drag-Drop Movement', () => {
    it('should retrieve structured Kanban stages with aggregated values', async () => {
      const res = await request(app)
        .get('/api/v1/deals/kanban')
        .set('Authorization', `Bearer ${apexAdminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);

      const wonColumn = res.body.data.find((c: any) => c.name === 'Won');
      expect(wonColumn).toBeDefined();
      expect(wonColumn.isWon).toBe(true);
      expect(wonColumn.totalValue).toBeGreaterThan(0);
    });
  });

  describe('Quotations Line Items & Automatic Mathematics', () => {
    it('should accurately calculate subtotal, discount, tax, and grand total', async () => {
      // 1. Get an existing customer
      const custRes = await request(app)
        .get('/api/v1/customers')
        .set('Authorization', `Bearer ${apexAdminToken}`);

      const customerId = custRes.body.data[0].id;

      // 2. Create quotation with line items
      // Line 1: 2 x $10,000 = $20,000, 10% disc = $18,000, 10% tax = $19,800
      // Line 2: 1 x $5,000  = $5,000,  0% disc  = $5,000,  10% tax = $5,500
      // Expected Grand Total = $25,300
      const quoteRes = await request(app)
        .post('/api/v1/quotations')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          customerId,
          expiryDate: '2026-12-31',
          items: [
            {
              description: 'Platform Tier A',
              quantity: 2,
              unitPrice: 10000,
              discountPercentage: 10,
              taxRate: 10,
            },
            {
              description: 'Implementation Support',
              quantity: 1,
              unitPrice: 5000,
              discountPercentage: 0,
              taxRate: 10,
            },
          ],
        });

      expect(quoteRes.status).toBe(201);
      expect(quoteRes.body.data.subtotal).toBe(25000);
      expect(quoteRes.body.data.discountTotal).toBe(2000);
      expect(quoteRes.body.data.taxTotal).toBe(2300);
      expect(quoteRes.body.data.grandTotal).toBe(25300);
    });
  });

  describe('Multi-Tenant Data Separation Verification', () => {
    it('should NOT allow Horizon Logistics admin to see Apex leads (Strict Isolation)', async () => {
      const res = await request(app)
        .get('/api/v1/leads')
        .set('Authorization', `Bearer ${horizonAdminToken}`);

      expect(res.status).toBe(200);
      // Horizon org has 0 leads
      expect(res.body.data.length).toBe(0);
    });

    it('should NOT allow Horizon Logistics admin to see Apex customer accounts', async () => {
      const res = await request(app)
        .get('/api/v1/customers')
        .set('Authorization', `Bearer ${horizonAdminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(0);
    });
  });
});
