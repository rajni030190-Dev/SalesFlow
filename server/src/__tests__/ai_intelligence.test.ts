import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../app';
import { prisma } from '../config/db';

describe('G12 Phase 2 – AI Sales Intelligence (Lead Scoring, Win Probability & Forecasting)', () => {
  it('computes deterministic lead scores, deal win probabilities, and period forecasts with RBAC and 0 AI quota cost', async () => {
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        organizationName: 'G12 Intel Org',
        adminFirstName: 'Intel',
        adminLastName: 'Admin',
        adminEmail: `g12-intel-${Date.now()}@test.local`,
        password: 'Password123!',
      });
    expect(regRes.status).toBe(201);
    const orgId = regRes.body.data.user.organizationId;
    const adminId = regRes.body.data.user.id;
    const adminToken = regRes.body.data.accessToken;

    try {
      const stages = await prisma.dealStage.findMany({ where: { organizationId: orgId } });
      const openStage = stages.find((s) => !s.isWon && !s.isLost)!;
      const wonStage = stages.find((s) => s.isWon)!;

      // Create a sales rep
      const repRes = await request(app)
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Intel',
          lastName: 'Rep',
          email: `g12-intel-rep-${Date.now()}@test.local`,
          password: 'Password123!',
          role: 'SALES_EXECUTIVE',
        });
      expect(repRes.status).toBe(201);
      const repId = repRes.body.data.id;

      const repLogin = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: repRes.body.data.email, password: 'Password123!' });
      const repToken = repLogin.body.data.accessToken;

      const customer = await prisma.customer.create({
        data: { organizationId: orgId, ownerUserId: adminId, companyName: 'Intel Client' },
      });

      const now = new Date();
      const inThisMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 28, 12, 0, 0));

      // High-scoring lead assigned to admin, low-scoring lead assigned to rep
      await prisma.lead.create({
        data: {
          organizationId: orgId,
          assignedUserId: adminId,
          firstName: 'High',
          lastName: 'Intent',
          companyName: 'Enterprise Co',
          phone: '+1-555-0100',
          email: `high-${Date.now()}@test.local`,
          source: 'REFERRAL',
          status: 'QUALIFIED',
          estimatedValue: 60000,
          notes: 'Requested pricing proposal and demo urgently',
        },
      });
      await prisma.lead.create({
        data: {
          organizationId: orgId,
          assignedUserId: repId,
          firstName: 'Low',
          lastName: 'Lead',
          email: `low-${Date.now()}@test.local`,
          source: 'OTHER',
          status: 'NEW',
          estimatedValue: 0,
        },
      });

      // 1 won deal this month ($20k), 1 scheduled open deal this month ($40k), 1 unscheduled open deal ($50k)
      await prisma.deal.createMany({
        data: [
          {
            organizationId: orgId,
            customerId: customer.id,
            stageId: wonStage.id,
            ownerUserId: adminId,
            title: 'Closed Won This Month',
            value: 20000,
            probability: 100,
            closedAt: now,
          },
          {
            organizationId: orgId,
            customerId: customer.id,
            stageId: openStage.id,
            ownerUserId: repId,
            title: 'Scheduled Open Deal',
            value: 40000,
            probability: openStage.defaultProbability,
            expectedCloseDate: inThisMonth,
          },
          {
            organizationId: orgId,
            customerId: customer.id,
            stageId: openStage.id,
            ownerUserId: adminId,
            title: 'Unscheduled Open Deal',
            value: 50000,
            probability: openStage.defaultProbability,
          },
        ],
      });

      // 1. Admin Lead Scores
      const leadScoresRes = await request(app)
        .get('/api/v1/ai/intelligence/leads')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(leadScoresRes.status).toBe(200);
      expect(leadScoresRes.body.data.length).toBe(2);
      expect(leadScoresRes.body.data[0].score).toBeGreaterThanOrEqual(70);
      expect(leadScoresRes.body.data[0].priority).toBe('High');
      expect(leadScoresRes.body.data[1].missingFields).toContain('estimatedValue');

      // 2. Rep sees only their own lead & deal
      const repLeadsRes = await request(app)
        .get('/api/v1/ai/intelligence/leads')
        .set('Authorization', `Bearer ${repToken}`);
      expect(repLeadsRes.status).toBe(200);
      expect(repLeadsRes.body.data.length).toBe(1);
      expect(repLeadsRes.body.data[0].name).toBe('Low Lead');

      // 3. Deal Win Probabilities
      const dealsRes = await request(app)
        .get('/api/v1/ai/intelligence/deals')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(dealsRes.status).toBe(200);
      expect(dealsRes.body.data.length).toBe(2);
      for (const d of dealsRes.body.data) {
        expect(d.estimatedProbability).toBeGreaterThanOrEqual(5);
        expect(d.estimatedProbability).toBeLessThanOrEqual(95);
        expect(d.disclaimer).toContain('not a guaranteed outcome');
      }

      // 4. Sales Forecast separates actual won from predicted and excludes unscheduled deal
      const forecastRes = await request(app)
        .get('/api/v1/ai/intelligence/forecast?period=THIS_MONTH')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(forecastRes.status).toBe(200);
      expect(forecastRes.body.data.actualWonRevenue).toBe(20000);
      expect(forecastRes.body.data.actualWonDeals).toBe(1);
      expect(forecastRes.body.data.unscheduledOpenPipeline).toBe(50000);
      expect(forecastRes.body.data.unscheduledDealsCount).toBe(1);
      expect(forecastRes.body.data.expectedTotalForecast).toBeGreaterThan(20000);

      // 5. Zero AI quota consumed by intelligence endpoints
      const usageCount = await prisma.aiUsageLog.count({ where: { organizationId: orgId } });
      expect(usageCount).toBe(0);
    } finally {
      await prisma.organization.delete({ where: { id: orgId } });
    }
  });
});
