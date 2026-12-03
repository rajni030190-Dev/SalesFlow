import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import app from '../app';
import { prisma } from '../config/db';
import * as aiProviderModule from '../modules/ai/ai.provider';
import {
  getLostDealReasons,
  getMonthlySalesComparison,
  getPipelineMetrics,
  getRepLeaderboard,
} from '../modules/ai/ai.analytics';

describe('G12 – AI Business Intelligence Engine & Analytics RBAC', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('computes exact pipeline, monthly comparison, rep leaderboard, lost reasons, and enforces SALES_EXECUTIVE scoping', async () => {
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        organizationName: 'G12 BI Test Corp',
        adminFirstName: 'BI',
        adminLastName: 'Admin',
        adminEmail: `g12-bi-${Date.now()}@test.local`,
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
      const lostStage = stages.find((s) => s.isLost)!;

      // Create a sales rep in the same org
      const repRes = await request(app)
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Rep',
          lastName: 'One',
          email: `g12-rep-${Date.now()}@test.local`,
          password: 'Password123!',
          role: 'SALES_EXECUTIVE',
        });
      expect(repRes.status).toBe(201);
      const repId = repRes.body.data.id;

      const customer = await prisma.customer.create({
        data: {
          organizationId: orgId,
          ownerUserId: adminId,
          companyName: 'BI Client Co',
        },
      });

      const now = new Date();
      const lastMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15));

      await prisma.deal.createMany({
        data: [
          {
            organizationId: orgId,
            customerId: customer.id,
            stageId: openStage.id,
            ownerUserId: adminId,
            title: 'Open Admin Deal',
            value: 50000,
            probability: 50,
          },
          {
            organizationId: orgId,
            customerId: customer.id,
            stageId: wonStage.id,
            ownerUserId: repId,
            title: 'Won This Month Deal',
            value: 30000,
            probability: 100,
            closedAt: now,
          },
          {
            organizationId: orgId,
            customerId: customer.id,
            stageId: wonStage.id,
            ownerUserId: adminId,
            title: 'Won Last Month Deal',
            value: 15000,
            probability: 100,
            closedAt: lastMonthDate,
          },
          {
            organizationId: orgId,
            customerId: customer.id,
            stageId: lostStage.id,
            ownerUserId: adminId,
            title: 'Lost Budget Deal',
            value: 20000,
            probability: 0,
            winLossReason: 'Budget constraints',
            closedAt: now,
          },
        ],
      });

      await prisma.lead.createMany({
        data: [
          {
            organizationId: orgId,
            assignedUserId: repId,
            firstName: 'L1',
            lastName: 'Test',
            email: `l1-${Date.now()}@test.local`,
            source: 'WEBSITE',
            status: 'CONVERTED',
          },
          {
            organizationId: orgId,
            assignedUserId: repId,
            firstName: 'L2',
            lastName: 'Test',
            email: `l2-${Date.now()}@test.local`,
            source: 'WEBSITE',
            status: 'NEW',
          },
        ],
      });

      const adminCtx = { organizationId: orgId, userId: adminId, role: 'COMPANY_ADMIN' };
      const repCtx = { organizationId: orgId, userId: repId, role: 'SALES_EXECUTIVE' };

      const pipeline = await getPipelineMetrics(adminCtx);
      expect(pipeline.openValue).toBe(50000);
      expect(pipeline.weightedForecast).toBe(25000);
      expect(pipeline.wonCount).toBe(2);

      const monthly = await getMonthlySalesComparison(adminCtx, now);
      expect(monthly.thisMonthDeals).toBe(1);
      expect(monthly.thisMonthRevenue).toBe(30000);
      expect(monthly.lastMonthDeals).toBe(1);
      expect(monthly.lastMonthRevenue).toBe(15000);
      expect(monthly.revenueDeltaPercent).toBe(100);

      const lostReasons = await getLostDealReasons(adminCtx);
      expect(lostReasons[0]).toMatchObject({ reason: 'Budget constraints', count: 1, lostValue: 20000 });

      const adminLeaderboard = await getRepLeaderboard(adminCtx);
      expect(adminLeaderboard.length).toBe(2);
      expect(adminLeaderboard[0].conversionRate).toBe(50);

      // SALES_EXECUTIVE only sees self in leaderboard & /analytics/rep-performance
      const repLeaderboard = await getRepLeaderboard(repCtx);
      expect(repLeaderboard.length).toBe(1);
      expect(repLeaderboard[0].id).toBe(repId);

      // Chat endpoint integrates BI context & temperature 0.1
      let capturedTemp: number | undefined;
      let capturedPrompt = '';
      vi.spyOn(aiProviderModule, 'requireAIProvider').mockReturnValue({
        providerName: 'cloudflare',
        chatModel: '@cf/meta/llama-3.1-8b-instruct',
        embedModel: '@cf/baai/bge-base-en-v1.5',
        async generateChatCompletion(opts) {
          capturedTemp = opts.temperature;
          capturedPrompt = opts.messages[opts.messages.length - 1]?.content || '';
          return { content: 'Total open pipeline is $50,000.', model: '@cf/meta/llama-3.1-8b-instruct', provider: 'cloudflare' };
        },
        async generateEmbeddings(texts) {
          return { embeddings: texts.map(() => [1, 0, 0]), model: '@cf/baai/bge-base-en-v1.5', provider: 'cloudflare' };
        },
      });

      const chatRes = await request(app)
        .post('/api/v1/ai/chat')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          message: 'What is our total pipeline value and biggest reasons for lost deals?',
          includeDocs: false,
        });

      expect(chatRes.status).toBe(200);
      expect(capturedTemp).toBe(0.1);
      expect(capturedPrompt).toContain('<analytics_context>');
      expect(capturedPrompt).toContain('Total Open Pipeline=$50,000');
      expect(capturedPrompt).toContain('Budget constraints');
      expect(chatRes.body.data.toolsUsed).toContain('bi_pipeline_metrics');
      expect(chatRes.body.data.toolsUsed).toContain('bi_lost_deal_reasons');
      expect(chatRes.body.data.analytics).toEqual(
        expect.arrayContaining([
          { label: 'Open Pipeline', value: '$50,000' },
          { label: 'Top Loss Reason', value: 'Budget constraints (1)' },
        ])
      );
    } finally {
      await prisma.organization.delete({ where: { id: orgId } });
    }
  });
});
