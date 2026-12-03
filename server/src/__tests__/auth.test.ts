import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../app';
import { prisma } from '../config/db';

describe('Authentication & Session Management API', () => {
  it('should successfully authenticate Company Admin with valid credentials', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@apexsolutions.com',
        password: 'SalesFlow2026!',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.user.role).toBe('COMPANY_ADMIN');
    expect(res.body.data.user.organizationName).toBe('Apex Global Technologies');
  });

  it('should reject invalid password with 401 Unauthorized', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@apexsolutions.com',
        password: 'WrongPassword!',
      });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('should reject unauthenticated request to /auth/me with 401', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('should retrieve authenticated user profile with valid Bearer token', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@apexsolutions.com',
        password: 'SalesFlow2026!',
      });

    const token = loginRes.body.data.accessToken;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('admin@apexsolutions.com');
  });

  it('should register a new company workspace with default deal stages and isolate tenant data', async () => {
    const uniqueEmail = `founder-${Date.now()}@testworkspace.com`;
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        organizationName: 'Test Workspace AI',
        adminFirstName: 'Priya',
        adminLastName: 'Sharma',
        adminEmail: uniqueEmail,
        password: 'Password123!',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.user.role).toBe('COMPANY_ADMIN');
    expect(res.body.data.user.organizationName).toBe('Test Workspace AI');

    const orgId = res.body.data.user.organizationId;
    const token = res.body.data.accessToken;

    try {
      // Duplicate email must be rejected
      const dupRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          organizationName: 'Another Company',
          adminFirstName: 'Priya',
          adminLastName: 'Sharma',
          adminEmail: uniqueEmail,
          password: 'Password123!',
        });
      expect(dupRes.status).toBe(409);
      expect(dupRes.body.error.code).toBe('EMAIL_ALREADY_EXISTS');

      // New workspace has default deal stages and zero leads from other tenants
      const stagesRes = await request(app)
        .get('/api/v1/deals/stages')
        .set('Authorization', `Bearer ${token}`);
      expect(stagesRes.status).toBe(200);
      expect(stagesRes.body.data.length).toBe(7);

      const leadsRes = await request(app)
        .get('/api/v1/leads')
        .set('Authorization', `Bearer ${token}`);
      expect(leadsRes.status).toBe(200);
      expect(leadsRes.body.data.length).toBe(0);
    } finally {
      await prisma.organization.delete({ where: { id: orgId } });
    }
  });

  it('should reject requests when the user organization is deactivated (403 ORGANIZATION_INACTIVE)', async () => {
    const uniqueEmail = `inactive-org-${Date.now()}@testworkspace.com`;
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        organizationName: 'Inactive Test Org',
        adminFirstName: 'Test',
        adminLastName: 'Admin',
        adminEmail: uniqueEmail,
        password: 'Password123!',
      });

    expect(regRes.status).toBe(201);
    const orgId = regRes.body.data.user.organizationId;
    const token = regRes.body.data.accessToken;

    try {
      await prisma.organization.update({
        where: { id: orgId },
        data: { isActive: false },
      });

      const meRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(meRes.status).toBe(403);
      expect(meRes.body.error.code).toBe('ORGANIZATION_INACTIVE');
    } finally {
      await prisma.organization.delete({ where: { id: orgId } });
    }
  });

  it('omits refreshToken from register/login JSON, sets HttpOnly cookie, and exposes registerLimiter headers', async () => {
    const uniqueEmail = `cookie-sec-${Date.now()}@testworkspace.com`;
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        organizationName: 'Cookie Security Org',
        adminFirstName: 'Sec',
        adminLastName: 'Tester',
        adminEmail: uniqueEmail,
        password: 'Password123!',
      });

    expect(regRes.status).toBe(201);
    expect(regRes.body.data.refreshToken).toBeUndefined();
    expect(regRes.headers['ratelimit-policy']).toContain('w=3600');

    const regCookies = Array.isArray(regRes.headers['set-cookie'])
      ? regRes.headers['set-cookie']
      : [];
    expect(regCookies.some((c: string) => c.startsWith('refreshToken=') && c.includes('HttpOnly'))).toBe(
      true
    );

    const orgId = regRes.body.data.user.organizationId;
    await prisma.organization.delete({ where: { id: orgId } });
  });
});
