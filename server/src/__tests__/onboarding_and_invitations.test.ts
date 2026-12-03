import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../app';
import { prisma } from '../config/db';

describe('G11 Phase 1 – SaaS Onboarding, Invitations & User RBAC', () => {
  it('blocks COMPANY_ADMIN from creating SUPER_ADMIN or cross-tenant teamId', async () => {
    const apexLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@apexsolutions.com', password: 'SalesFlow2026!' });
    const apexToken = apexLogin.body.data.accessToken;

    const horizonAdmin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@horizonlogistics.com' },
    });
    const horizonTeam = await prisma.team.create({
      data: {
        organizationId: horizonAdmin.organizationId,
        name: 'Horizon Cross-Tenant Team',
      },
    });

    try {
      const superRes = await request(app)
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${apexToken}`)
        .send({
          firstName: 'Fake',
          lastName: 'Super',
          email: `fake-super-${Date.now()}@apex.test`,
          password: 'Password123!',
          role: 'SUPER_ADMIN',
        });
      expect(superRes.status).toBe(403);

      const teamRes = await request(app)
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${apexToken}`)
        .send({
          firstName: 'Cross',
          lastName: 'Team',
          email: `cross-team-${Date.now()}@apex.test`,
          password: 'Password123!',
          role: 'SALES_EXECUTIVE',
          teamId: horizonTeam.id,
        });
      expect(teamRes.status).toBe(400);
      expect(teamRes.body.error.code).toBe('INVALID_TEAM');
    } finally {
      await prisma.team.delete({ where: { id: horizonTeam.id } });
    }
  });

  it('supports end-to-end workspace invitation, acceptance, single-use token, and onboarding status', async () => {
    const uniqueEmail = `g11-owner-${Date.now()}@workspace.test`;
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        organizationName: 'G11 Onboarding Corp',
        adminFirstName: 'Priya',
        adminLastName: 'Sharma',
        adminEmail: uniqueEmail,
        password: 'Password123!',
      });

    expect(regRes.status).toBe(201);
    const adminToken = regRes.body.data.accessToken;
    const orgId = regRes.body.data.user.organizationId;

    try {
      // 1. Check onboarding status & entitlements
      const onbRes = await request(app)
        .get('/api/v1/organizations/current/onboarding')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(onbRes.status).toBe(200);
      expect(onbRes.body.data.entitlements.tier).toBe('FREE');
      expect(onbRes.body.data.steps.teamInvited).toBe(false);

      // 2. Create invitation
      const inviteeEmail = `teammate-${Date.now()}@workspace.test`;
      const invRes = await request(app)
        .post('/api/v1/users/invitations')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Rohan',
          lastName: 'Mehta',
          email: inviteeEmail,
          role: 'SALES_MANAGER',
        });
      expect(invRes.status).toBe(201);
      const inviteLink: string = invRes.body.data.inviteLink;
      const rawToken = inviteLink.split('token=')[1];
      expect(rawToken).toBeDefined();

      // 3. Validate public invitation token
      const previewRes = await request(app).get(`/api/v1/auth/invitations/${rawToken}`);
      expect(previewRes.status).toBe(200);
      expect(previewRes.body.data.email).toBe(inviteeEmail);
      expect(previewRes.body.data.organizationName).toBe('G11 Onboarding Corp');

      // 4. Accept invitation -> creates user + sets HttpOnly cookie, omits refreshToken from JSON
      const acceptRes = await request(app)
        .post('/api/v1/auth/invitations/accept')
        .send({ token: rawToken, password: 'StrongPassword123!' });
      expect(acceptRes.status).toBe(201);
      expect(acceptRes.body.data.refreshToken).toBeUndefined();
      expect(acceptRes.body.data.user.role).toBe('SALES_MANAGER');

      // 5. Reusing accepted token fails
      const reuseRes = await request(app)
        .post('/api/v1/auth/invitations/accept')
        .send({ token: rawToken, password: 'StrongPassword123!' });
      expect(reuseRes.status).toBe(400);

      // 6. Create and revoke another invitation
      const inv2Res = await request(app)
        .post('/api/v1/users/invitations')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Ananya',
          lastName: 'Rao',
          email: `revoke-${Date.now()}@workspace.test`,
          role: 'SALES_EXECUTIVE',
        });
      expect(inv2Res.status).toBe(201);

      const delRes = await request(app)
        .delete(`/api/v1/users/invitations/${inv2Res.body.data.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delRes.status).toBe(200);

      // 7. Load tenant-scoped sample data (and preserve real user-created leads on clear)
      const realLeadRes = await request(app)
        .post('/api/v1/leads')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Real',
          lastName: 'Prospect',
          companyName: 'Real Customer Co',
          email: `real-${Date.now()}@prospect.test`,
          source: 'WEBSITE',
          status: 'NEW',
          priority: 'MEDIUM',
          estimatedValue: 12000,
        });
      expect(realLeadRes.status).toBe(201);

      const loadRes = await request(app)
        .post('/api/v1/organizations/current/sample-data')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(loadRes.status).toBe(201);
      expect(loadRes.body.data.hasSampleData).toBe(true);
      expect(loadRes.body.data.created).toBe(true);

      const leadsAfterLoad = await prisma.lead.count({ where: { organizationId: orgId } });
      expect(leadsAfterLoad).toBe(4); // 1 real + 3 sample

      // Idempotent second load
      const load2Res = await request(app)
        .post('/api/v1/organizations/current/sample-data')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(load2Res.status).toBe(200);
      expect(load2Res.body.data.created).toBe(false);

      // Clear sample data preserves real lead
      const clearRes = await request(app)
        .delete('/api/v1/organizations/current/sample-data')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(clearRes.status).toBe(200);
      expect(clearRes.body.data.hasSampleData).toBe(false);

      const leadsAfterClear = await prisma.lead.count({ where: { organizationId: orgId } });
      expect(leadsAfterClear).toBe(1);

      // Dismiss onboarding
      const dismissRes = await request(app)
        .patch('/api/v1/organizations/current/onboarding')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ onboardingCompleted: true });
      expect(dismissRes.status).toBe(200);
      expect(dismissRes.body.data.onboardingCompleted).toBe(true);
    } finally {
      await prisma.organization.delete({ where: { id: orgId } });
    }
  });
});
