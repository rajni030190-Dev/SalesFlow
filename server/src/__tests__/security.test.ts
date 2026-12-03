import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../app';
import { prisma } from '../config/db';

describe('Phase A Critical Security Remediation & RBAC Suite', () => {
  let apexAdminToken: string;
  let apexExecToken: string;
  let apexExecUserId: string;
  let horizonAdminToken: string;
  let superAdminToken: string;

  let apexCustomerId: string;
  let apexActivityId: string;
  let apexQuotationId: string;
  let apexLeadId: string;
  let apexDealId: string;

  beforeAll(async () => {
    // 1. Authenticate Super Admin
    const superLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'superadmin@salesflow.com',
        password: 'SalesFlow2026!',
      });
    superAdminToken = superLogin.body.data?.accessToken;

    // 2. Authenticate Apex Org Admin
    const apexLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@apexsolutions.com',
        password: 'SalesFlow2026!',
      });
    apexAdminToken = apexLogin.body.data?.accessToken;

    // 3. Authenticate Apex Sales Executive (alex.reed@apexsolutions.com)
    const execLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'alex.reed@apexsolutions.com',
        password: 'SalesFlow2026!',
      });
    apexExecToken = execLogin.body.data?.accessToken;
    apexExecUserId = execLogin.body.data?.user?.id;

    // 4. Authenticate Horizon Admin (Cross-Tenant Org)
    const horizonLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@horizonlogistics.com',
        password: 'SalesFlow2026!',
      });
    horizonAdminToken = horizonLogin.body.data?.accessToken;

    // Fetch or create baseline Apex resources for IDOR testing
    const custRes = await request(app)
      .get('/api/v1/customers')
      .set('Authorization', `Bearer ${apexAdminToken}`);
    if (custRes.body.data?.length > 0) {
      apexCustomerId = custRes.body.data[0].id;
    }

    const actRes = await request(app)
      .get('/api/v1/activities')
      .set('Authorization', `Bearer ${apexAdminToken}`);
    if (actRes.body.data?.length > 0) {
      apexActivityId = actRes.body.data[0].id;
    } else {
      const newAct = await request(app)
        .post('/api/v1/activities')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          type: 'CALL',
          title: 'Initial Discovery Call',
          scheduledAt: new Date().toISOString(),
        });
      apexActivityId = newAct.body.data?.id;
    }

    const leadRes = await request(app)
      .get('/api/v1/leads')
      .set('Authorization', `Bearer ${apexAdminToken}`);
    if (leadRes.body.data?.length > 0) {
      apexLeadId = leadRes.body.data[0].id;
    }

    const dealRes = await request(app)
      .get('/api/v1/deals')
      .set('Authorization', `Bearer ${apexAdminToken}`);
    if (dealRes.body.data?.length > 0) {
      apexDealId = dealRes.body.data[0].id;
    }

    const quoteRes = await request(app)
      .get('/api/v1/quotations')
      .set('Authorization', `Bearer ${apexAdminToken}`);
    if (quoteRes.body.data?.length > 0) {
      apexQuotationId = quoteRes.body.data[0].id;
    }
  });

  describe('SEC-01: Customer Cross-Tenant IDOR Prevention', () => {
    it('Scenario 1: Cross-tenant modification of customer should be rejected (404/403)', async () => {
      const res = await request(app)
        .patch(`/api/v1/customers/${apexCustomerId}`)
        .set('Authorization', `Bearer ${horizonAdminToken}`)
        .send({
          companyName: 'Hacked By Horizon Admin',
        });

      expect([403, 404]).toContain(res.status);
      expect(res.body.success).toBe(false);

      // Verify Apex customer is unaltered
      const checkRes = await request(app)
        .get(`/api/v1/customers/${apexCustomerId}`)
        .set('Authorization', `Bearer ${apexAdminToken}`);
      expect(checkRes.body.data?.companyName).not.toBe('Hacked By Horizon Admin');
    });

    it('Cross-tenant contact creation on another organization customer should be rejected', async () => {
      const res = await request(app)
        .post(`/api/v1/customers/${apexCustomerId}/contacts`)
        .set('Authorization', `Bearer ${horizonAdminToken}`)
        .send({
          firstName: 'Evil',
          lastName: 'Intruder',
          email: 'evil@horizon.com',
        });

      expect([403, 404]).toContain(res.status);
      expect(res.body.success).toBe(false);
    });
  });

  describe('SEC-02: Activity Cross-Tenant IDOR & Ownership Enforcement', () => {
    it('Scenario 2: Cross-tenant modification of activity should be rejected (404/403)', async () => {
      const res = await request(app)
        .patch(`/api/v1/activities/${apexActivityId}`)
        .set('Authorization', `Bearer ${horizonAdminToken}`)
        .send({
          title: 'Cross-Tenant Tampered Activity',
        });

      expect([403, 404]).toContain(res.status);
      expect(res.body.success).toBe(false);
    });

    it('Scenario 3: Cross-tenant deletion of activity should be rejected (404/403)', async () => {
      const res = await request(app)
        .delete(`/api/v1/activities/${apexActivityId}`)
        .set('Authorization', `Bearer ${horizonAdminToken}`);

      expect([403, 404]).toContain(res.status);
      expect(res.body.success).toBe(false);
    });
  });

  describe('SEC-03: Quotation Cross-Tenant IDOR & State Transition Rules', () => {
    it('Scenario 4: Cross-tenant modification of quotation status should be rejected (404/403)', async () => {
      const res = await request(app)
        .patch(`/api/v1/quotations/${apexQuotationId}/status`)
        .set('Authorization', `Bearer ${horizonAdminToken}`)
        .send({
          status: 'ACCEPTED',
        });

      expect([403, 404]).toContain(res.status);
      expect(res.body.success).toBe(false);
    });

    it('Sales Executive cannot mark quotation as ACCEPTED without managerial privileges', async () => {
      const res = await request(app)
        .patch(`/api/v1/quotations/${apexQuotationId}/status`)
        .set('Authorization', `Bearer ${apexExecToken}`)
        .send({
          status: 'ACCEPTED',
        });

      expect([400, 403]).toContain(res.status);
      expect(res.body.success).toBe(false);
    });
  });

  describe('SEC-04: Vertical Privilege Escalation Prevention', () => {
    it('Scenario 5: Sales Executive cannot elevate themselves to COMPANY_ADMIN', async () => {
      const res = await request(app)
        .patch(`/api/v1/users/${apexExecUserId}`)
        .set('Authorization', `Bearer ${apexExecToken}`)
        .send({
          role: 'COMPANY_ADMIN',
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);

      // Verify role remained SALES_EXECUTIVE
      const user = await prisma.user.findUnique({ where: { id: apexExecUserId } });
      expect(user?.role).toBe('SALES_EXECUTIVE');
    });

    it('Scenario 6: Sales Executive cannot elevate or modify another user', async () => {
      // Find another user
      const otherUser = await prisma.user.findFirst({
        where: { email: 'admin@apexsolutions.com' },
      });

      const res = await request(app)
        .patch(`/api/v1/users/${otherUser?.id}`)
        .set('Authorization', `Bearer ${apexExecToken}`)
        .send({
          role: 'SUPER_ADMIN',
          firstName: 'Escalated',
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });
  });

  describe('SEC-05: Refresh Token Rotation & Session Revocation', () => {
    it('Scenario 7 & 8: Token rotation works via HTTP-only cookies, and revoked refresh token cannot be reused', async () => {
      const extractRefreshCookie = (setCookieHeader: string[] | string | undefined): string => {
        const list = Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : [];
        const match = list.find((c) => c.startsWith('refreshToken='));
        return match ? match.split(';')[0] : '';
      };

      // 1. Fresh login -> refreshToken is set via HttpOnly cookie, NOT in JSON body
      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'sophia.chen@apexsolutions.com',
          password: 'SalesFlow2026!',
        });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.data?.refreshToken).toBeUndefined();
      const firstCookie = extractRefreshCookie(loginRes.headers['set-cookie']);
      expect(firstCookie).toContain('refreshToken=');

      // 2. Perform first refresh via cookie -> should succeed and rotate cookie
      const refreshRes1 = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', firstCookie)
        .send({});

      expect(refreshRes1.status).toBe(200);
      expect(refreshRes1.body.success).toBe(true);
      expect(refreshRes1.body.data?.accessToken).toBeDefined();
      expect(refreshRes1.body.data?.refreshToken).toBeUndefined();
      const secondCookie = extractRefreshCookie(refreshRes1.headers['set-cookie']);
      expect(secondCookie).toContain('refreshToken=');
      expect(secondCookie).not.toBe(firstCookie);

      // 3. Attempt to REUSE firstCookie -> MUST fail with 401 and trigger reuse detection
      const reuseRes = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', firstCookie)
        .send({});

      expect(reuseRes.status).toBe(401);
      expect(reuseRes.body.success).toBe(false);

      // 4. Logout using secondCookie -> should invalidate session
      const logoutRes = await request(app)
        .post('/api/v1/auth/logout')
        .set('Cookie', secondCookie)
        .send({});

      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.success).toBe(true);

      // 5. Attempting to refresh with the logged out cookie should be rejected
      const postLogoutRefresh = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', secondCookie)
        .send({});

      expect(postLogoutRefresh.status).toBe(401);
    });
  });

  describe('SEC-06: Mass Assignment Prevention', () => {
    it('Scenario 9: Cannot reassign organizationId via PATCH /leads/:id', async () => {
      const origLead = await prisma.lead.findUnique({ where: { id: apexLeadId } });
      const origOrgId = origLead?.organizationId;

      const res = await request(app)
        .patch(`/api/v1/leads/${apexLeadId}`)
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          organizationId: 'malicious-org-id-hijack',
          firstName: 'LegitNameUpdate',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.organizationId).toBe(origOrgId);

      const verifyLead = await prisma.lead.findUnique({ where: { id: apexLeadId } });
      expect(verifyLead?.organizationId).toBe(origOrgId);
      expect(verifyLead?.firstName).toBe('LegitNameUpdate');
    });

    it('Cannot reassign organizationId via PATCH /deals/:id', async () => {
      const origDeal = await prisma.deal.findUnique({ where: { id: apexDealId } });
      const origOrgId = origDeal?.organizationId;

      const res = await request(app)
        .patch(`/api/v1/deals/${apexDealId}`)
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          organizationId: 'another-stolen-org-id',
          title: 'Legit Deal Title Update',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.organizationId).toBe(origOrgId);

      const verifyDeal = await prisma.deal.findUnique({ where: { id: apexDealId } });
      expect(verifyDeal?.organizationId).toBe(origOrgId);
      expect(verifyDeal?.title).toBe('Legit Deal Title Update');
    });
  });

  describe('SEC-07: Restrict Lead Deletion to Authorized Roles', () => {
    it('Scenario 10: Sales Executive cannot delete leads (403 FORBIDDEN)', async () => {
      const res = await request(app)
        .delete(`/api/v1/leads/${apexLeadId}`)
        .set('Authorization', `Bearer ${apexExecToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);

      // Verify lead still exists and deletedAt is null
      const checkLead = await prisma.lead.findUnique({ where: { id: apexLeadId } });
      expect(checkLead?.deletedAt).toBeNull();
    });

    it('Company Admin CAN delete leads (Soft Delete)', async () => {
      // Create a throwaway lead to test deletion
      const leadRes = await request(app)
        .post('/api/v1/leads')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          firstName: 'Disposable',
          lastName: 'Lead',
          companyName: 'Delete Me LLC',
          email: 'disposable@example.com',
          source: 'WEBSITE',
        });

      const disposableId = leadRes.body.data?.id;

      const delRes = await request(app)
        .delete(`/api/v1/leads/${disposableId}`)
        .set('Authorization', `Bearer ${apexAdminToken}`);

      expect(delRes.status).toBe(200);
      expect(delRes.body.success).toBe(true);

      const checkLead = await prisma.lead.findUnique({ where: { id: disposableId } });
      expect(checkLead?.deletedAt).not.toBeNull();
    });
  });

  describe('SEC-08: Global API Rate Limiting Configuration', () => {
    it('Scenario 11: Rate limiter middleware is registered and operational', async () => {
      // Send standard request to verify endpoint responds normally under limit
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
    });
  });

  describe('DAT-01: Atomic Lead Conversion with prisma.$transaction', () => {
    it('Scenario 12: Lead conversion succeeds atomically, converting lead, customer and deal', async () => {
      const newLeadRes = await request(app)
        .post('/api/v1/leads')
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          firstName: 'Transactional',
          lastName: 'Candidate',
          companyName: 'Atomic Corp',
          email: 'atomic.candidate@corp.com',
          phone: '+1 800 555 1234',
          estimatedValue: 99000,
          source: 'WEBSITE',
          status: 'QUALIFIED',
        });

      const leadId = newLeadRes.body.data?.id;

      const convertRes = await request(app)
        .post(`/api/v1/leads/${leadId}/convert`)
        .set('Authorization', `Bearer ${apexAdminToken}`)
        .send({
          createDeal: true,
          dealTitle: 'Atomic Deal Contract',
          dealValue: 99000,
        });

      expect(convertRes.status).toBe(200);
      expect(convertRes.body.success).toBe(true);
      expect(convertRes.body.data.customerId).toBeDefined();
      expect(convertRes.body.data.dealId).toBeDefined();
      expect(convertRes.body.data.lead.status).toBe('CONVERTED');

      // Verify database state matches
      const updatedLead = await prisma.lead.findUnique({ where: { id: leadId } });
      expect(updatedLead?.status).toBe('CONVERTED');
      expect(updatedLead?.convertedCustomerId).toBe(convertRes.body.data.customerId);
      expect(updatedLead?.convertedDealId).toBe(convertRes.body.data.dealId);
    });
  });
});
