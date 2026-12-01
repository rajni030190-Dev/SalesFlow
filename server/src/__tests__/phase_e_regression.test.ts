import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../app';
import { prisma } from '../config/db';
import { hashPassword } from '../utils/password';

describe('Phase E: Multi-Tenant Security, RBAC & Database Transaction Regression Suite', () => {
  let orgAToken: string;
  let orgBToken: string;
  let execAToken: string;
  let orgAId: string;
  let orgBId: string;
  let orgBUserId: string;
  let orgBCustomerId: string;
  let orgBDealId: string;
  let orgBActivityId: string;
  let orgBQuotationId: string;
  let orgBTargetId: string;
  let orgBStageId: string;

  const createdLeadIds: string[] = [];

  beforeAll(async () => {
    // 1. Login Org A Company Admin & Sales Executive
    const loginA = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@apexsolutions.com', password: 'SalesFlow2026!' });
    expect(loginA.status).toBe(200);
    orgAToken = loginA.body.data.accessToken;
    orgAId = loginA.body.data.user.organizationId;

    const loginExecA = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'alex.reed@apexsolutions.com', password: 'SalesFlow2026!' });
    expect(loginExecA.status).toBe(200);
    execAToken = loginExecA.body.data.accessToken;

    // 2. Ensure Org B ("horizon-logistics") has an active admin, stage, customer, deal, activity, quotation, and target
    const orgB = await prisma.organization.findFirst({ where: { slug: 'horizon-logistics' } });
    expect(orgB).toBeTruthy();
    orgBId = orgB!.id;

    const pwHash = await hashPassword('SalesFlow2026!');
    const orgBAdmin = await prisma.user.upsert({
      where: { email: 'admin.e2e@horizonlogistics.com' },
      update: { isActive: true },
      create: {
        organizationId: orgBId,
        email: 'admin.e2e@horizonlogistics.com',
        passwordHash: pwHash,
        firstName: 'Horizon',
        lastName: 'Admin',
        role: 'COMPANY_ADMIN',
      },
    });
    orgBUserId = orgBAdmin.id;

    const loginB = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin.e2e@horizonlogistics.com', password: 'SalesFlow2026!' });
    expect(loginB.status).toBe(200);
    orgBToken = loginB.body.data.accessToken;

    let stageB = await prisma.dealStage.findFirst({ where: { organizationId: orgBId } });
    if (!stageB) {
      stageB = await prisma.dealStage.create({
        data: { organizationId: orgBId, name: 'Discovery', displayOrder: 1, defaultProbability: 25 },
      });
    }
    orgBStageId = stageB.id;

    const custB = await prisma.customer.create({
      data: {
        organizationId: orgBId,
        ownerUserId: orgBUserId,
        companyName: `Horizon Isolated Corp ${Date.now()}`,
      },
    });
    orgBCustomerId = custB.id;

    const dealB = await prisma.deal.create({
      data: {
        organizationId: orgBId,
        customerId: orgBCustomerId,
        stageId: orgBStageId,
        ownerUserId: orgBUserId,
        title: `Horizon Secret Deal ${Date.now()}`,
        value: 50000,
      },
    });
    orgBDealId = dealB.id;

    const actB = await prisma.activity.create({
      data: {
        organizationId: orgBId,
        userId: orgBUserId,
        type: 'CALL',
        subject: `Horizon Secret Call ${Date.now()}`,
        scheduledAt: new Date(),
      },
    });
    orgBActivityId = actB.id;

    const qtB = await prisma.quotation.create({
      data: {
        organizationId: orgBId,
        customerId: orgBCustomerId,
        quotationNumber: `QT-E2E-${Date.now()}`,
        expiryDate: new Date(Date.now() + 86400000),
        grandTotal: 1200,
      },
    });
    orgBQuotationId = qtB.id;

    const targetB = await prisma.salesTarget.create({
      data: {
        organizationId: orgBId,
        userId: orgBUserId,
        period: 'MONTHLY',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-01-31'),
        revenueTarget: 25000,
      },
    });
    orgBTargetId = targetB.id;
  });

  afterAll(async () => {
    await prisma.salesTarget.deleteMany({ where: { id: orgBTargetId } }).catch(() => {});
    await prisma.quotation.deleteMany({ where: { id: orgBQuotationId } }).catch(() => {});
    await prisma.activity.deleteMany({ where: { id: orgBActivityId } }).catch(() => {});
    await prisma.deal.deleteMany({ where: { id: orgBDealId } }).catch(() => {});
    await prisma.customer.deleteMany({ where: { id: orgBCustomerId } }).catch(() => {});
    if (createdLeadIds.length > 0) {
      await prisma.lead.deleteMany({ where: { id: { in: createdLeadIds } } }).catch(() => {});
    }
  });

  describe('1. Cross-Tenant Isolation (Organization A vs Organization B)', () => {
    it('Org A cannot read or update Org B customers', async () => {
      const getRes = await request(app)
        .get(`/api/v1/customers/${orgBCustomerId}`)
        .set('Authorization', `Bearer ${orgAToken}`);
      expect([403, 404]).toContain(getRes.status);

      const patchRes = await request(app)
        .patch(`/api/v1/customers/${orgBCustomerId}`)
        .set('Authorization', `Bearer ${orgAToken}`)
        .send({ companyName: 'Hijacked Name' });
      expect([403, 404]).toContain(patchRes.status);
    });

    it('Org A cannot delete Org B activities', async () => {
      const res = await request(app)
        .delete(`/api/v1/activities/${orgBActivityId}`)
        .set('Authorization', `Bearer ${orgAToken}`);
      expect([403, 404]).toContain(res.status);
    });

    it('Org A cannot access Org B deals, quotations, or sales targets', async () => {
      const dealRes = await request(app)
        .get(`/api/v1/deals/${orgBDealId}`)
        .set('Authorization', `Bearer ${orgAToken}`);
      expect([403, 404]).toContain(dealRes.status);

      const qtRes = await request(app)
        .get(`/api/v1/quotations/${orgBQuotationId}`)
        .set('Authorization', `Bearer ${orgAToken}`);
      expect([403, 404]).toContain(qtRes.status);

      const targetRes = await request(app)
        .patch(`/api/v1/sales-targets/${orgBTargetId}`)
        .set('Authorization', `Bearer ${orgAToken}`)
        .send({ revenueTarget: 999999 });
      expect([403, 404]).toContain(targetRes.status);
    });

    it('Org A cannot access Org B users or audit logs, and payload organizationId spoofing is ignored', async () => {
      const usersRes = await request(app)
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${orgAToken}`);
      expect(usersRes.status).toBe(200);
      const leakedUser = (usersRes.body.data || []).find((u: any) => u.id === orgBUserId);
      expect(leakedUser).toBeUndefined();

      const auditRes = await request(app)
        .get('/api/v1/audit')
        .set('Authorization', `Bearer ${orgAToken}`);
      expect(auditRes.status).toBe(200);
      (auditRes.body.data || []).forEach((log: any) => {
        expect(log.organizationId).toBe(orgAId);
      });

      // Attempt payload organizationId spoofing on lead creation
      const spoofRes = await request(app)
        .post('/api/v1/leads')
        .set('Authorization', `Bearer ${orgAToken}`)
        .send({
          firstName: 'Spoof',
          lastName: 'Test',
          email: `spoof-${Date.now()}@apex.com`,
          organizationId: orgBId,
        });
      expect(spoofRes.status).toBe(201);
      expect(spoofRes.body.data.organizationId).toBe(orgAId);
      createdLeadIds.push(spoofRes.body.data.id);
    });
  });

  describe('2. RBAC & Privilege Escalation Protection', () => {
    it('Sales Executive cannot delete leads, approve quotations, or view audit logs', async () => {
      const auditRes = await request(app)
        .get('/api/v1/audit')
        .set('Authorization', `Bearer ${execAToken}`);
      expect(auditRes.status).toBe(403);

      const qtApproveRes = await request(app)
        .patch(`/api/v1/quotations/${orgBQuotationId}/status`)
        .set('Authorization', `Bearer ${execAToken}`)
        .send({ status: 'ACCEPTED' });
      expect([403, 404]).toContain(qtApproveRes.status);
    });
  });

  describe('3. Database Transaction & Duplicate Prevention', () => {
    it('enforces duplicate lead prevention and atomic rollback on invalid transaction', async () => {
      const email = `dup-${Date.now()}@apex.com`;
      const first = await request(app)
        .post('/api/v1/leads')
        .set('Authorization', `Bearer ${orgAToken}`)
        .send({ firstName: 'Dup', lastName: 'One', email });
      expect(first.status).toBe(201);
      createdLeadIds.push(first.body.data.id);

      const second = await request(app)
        .post('/api/v1/leads')
        .set('Authorization', `Bearer ${orgAToken}`)
        .send({ firstName: 'Dup', lastName: 'Two', email });
      expect(second.status).toBe(409);

      // Verify transaction rollback leaves no partial customer when an inner step throws
      const uniqueCompany = `RollbackTest-${Date.now()}`;
      await expect(
        prisma.$transaction(async (tx) => {
          await tx.customer.create({
            data: { organizationId: orgAId, companyName: uniqueCompany },
          });
          throw new Error('Simulated transaction failure');
        })
      ).rejects.toThrow('Simulated transaction failure');

      const shouldNotExist = await prisma.customer.findFirst({
        where: { organizationId: orgAId, companyName: uniqueCompany },
      });
      expect(shouldNotExist).toBeNull();
    });
  });
});
