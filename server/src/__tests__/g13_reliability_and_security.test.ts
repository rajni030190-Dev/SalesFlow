import { describe, it, expect, beforeAll, vi } from 'vitest';
import request from 'supertest';
import app from '../app';
import { prisma } from '../config/db';
import { redactSensitiveData } from '../utils/logger';
import { parsePaginationParams } from '../utils/pagination';
import { runJobWithGuard } from '../jobs/jobRunner';
import { maintenanceJobs } from '../jobs/maintenanceJobs';
import { errorHandler } from '../middleware/errorHandler';

describe('G13 – Client Operations, Reliability & Security Regression Suite', () => {
  let apexAdminToken = '';
  let apexSalesRepToken = '';
  let apexSalesRepId = '';
  let horizonAdminToken = '';
  let apexLeadId = '';
  let apexCustomerId = '';

  beforeAll(async () => {
    const [apexAdminRes, apexRepRes, horizonAdminRes] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({
        email: 'admin@apexsolutions.com',
        password: 'SalesFlow2026!',
      }),
      request(app).post('/api/v1/auth/login').send({
        email: 'alex.reed@apexsolutions.com',
        password: 'SalesFlow2026!',
      }),
      request(app).post('/api/v1/auth/login').send({
        email: 'admin@horizonlogistics.com',
        password: 'SalesFlow2026!',
      }),
    ]);

    apexAdminToken = apexAdminRes.body.data.accessToken;
    apexSalesRepToken = apexRepRes.body.data.accessToken;
    apexSalesRepId = apexRepRes.body.data.user.id;
    horizonAdminToken = horizonAdminRes.body.data.accessToken;

    const leadsRes = await request(app)
      .get('/api/v1/leads')
      .set('Authorization', `Bearer ${apexAdminToken}`);
    apexLeadId = leadsRes.body.data[0].id;

    const customersRes = await request(app)
      .get('/api/v1/customers')
      .set('Authorization', `Bearer ${apexAdminToken}`);
    apexCustomerId = customersRes.body.data[0].id;
  });

  describe('1. Health Probes, Correlation IDs & Safe Error Responses', () => {
    it('GET /health returns 200 and echoes X-Request-Id correlation header', async () => {
      const customId = 'g13-trace-corr-12345';
      const res = await request(app).get('/health').set('X-Request-Id', customId);

      expect(res.status).toBe(200);
      expect(res.headers['x-request-id']).toBe(customId);
      expect(res.body.status).toBe('ok');
      expect(res.body.service).toBe('SalesFlow API');
      expect(typeof res.body.uptimeSeconds).toBe('number');
    });

    it('GET /health/ready verifies live DB connectivity and returns latencyMs', async () => {
      const res = await request(app).get('/health/ready');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ready');
      expect(res.body.database).toBe('connected');
      expect(typeof res.body.latencyMs).toBe('number');
    });

    it('GET /health/ready returns 503 without leaking secrets when DB fails', async () => {
      const spy = vi
        .spyOn(prisma, '$queryRawUnsafe')
        .mockRejectedValueOnce(new Error('postgresql://secret_user:secret_pass@db:5432/prod failed'));

      const res = await request(app).get('/health/ready');
      spy.mockRestore();

      expect(res.status).toBe(503);
      expect(res.body.status).toBe('unready');
      expect(res.body.database).toBe('disconnected');
      expect(JSON.stringify(res.body)).not.toContain('secret_pass');
      expect(JSON.stringify(res.body)).not.toContain('postgresql://');
    });

    it('redactSensitiveData strips tokens, passwords, API keys, and Bearer strings', () => {
      const sanitized = redactSensitiveData({
        password: 'MyPassword123!',
        refreshToken: 'rt_12345',
        cloudflare_api_token: 'cf_secret_abc',
        nested: {
          authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
          note: 'Auth header was Bearer abc.def.ghi',
        },
      });

      expect(sanitized.password).toBe('[REDACTED]');
      expect(sanitized.refreshToken).toBe('[REDACTED]');
      expect(sanitized.cloudflare_api_token).toBe('[REDACTED]');
      expect(sanitized.nested.authorization).toBe('[REDACTED]');
      expect(sanitized.nested.note).toBe('Auth header was Bearer [REDACTED]');
    });

    it('errorHandler hides internal error message and stack in production mode', () => {
      const prevEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      const jsonMock = vi.fn();
      const statusMock = vi.fn(() => ({ json: jsonMock }));
      const mockRes = { status: statusMock } as any;
      const mockReq = { id: 'req-prod-500', method: 'GET', originalUrl: '/api/v1/test' } as any;

      try {
        errorHandler(new Error('INTERNAL_DB_SECRET_LEAK'), mockReq, mockRes, vi.fn());
      } finally {
        process.env.NODE_ENV = prevEnv;
      }

      expect(statusMock).toHaveBeenCalledWith(500);
      const payload = jsonMock.mock.calls[0][0];
      expect(payload.success).toBe(false);
      expect(payload.code).toBe('INTERNAL_SERVER_ERROR');
      expect(payload.message).toBe('An unexpected internal error occurred');
      expect(JSON.stringify(payload)).not.toContain('INTERNAL_DB_SECRET_LEAK');
    });
  });

  describe('2. Background Job Runner (Idempotency, Bounded Retries & Overlap Guard)', () => {
    it('executes maintenance jobs idempotently without blocking', async () => {
      const tokenCleanupJob = maintenanceJobs.find((j) => j.name === 'cleanup-expired-refresh-tokens');
      expect(tokenCleanupJob).toBeDefined();

      const firstRun = await runJobWithGuard(tokenCleanupJob!);
      const secondRun = await runJobWithGuard(tokenCleanupJob!);

      expect(firstRun.status).toBe('completed');
      expect(secondRun.status).toBe('completed');
    });

    it('retries bounded times on failure and prevents overlapping duplicate runs', async () => {
      let callCount = 0;
      const flakyJob = {
        name: 'g13-flaky-test-job',
        intervalMs: 60000,
        maxRetries: 2,
        retryDelayMs: 50,
        handler: async () => {
          callCount += 1;
          if (callCount < 3) {
            throw new Error('Transient failure');
          }
          return { recovered: true };
        },
      };

      const res = await runJobWithGuard(flakyJob);
      expect(res.status).toBe('completed');
      expect(res.attempts).toBe(3);

      let releaseSlowJob!: () => void;
      const slowGate = new Promise<void>((resolve) => {
        releaseSlowJob = resolve;
      });
      const slowJob = {
        name: 'g13-overlap-guard-job',
        intervalMs: 60000,
        handler: async () => {
          await slowGate;
          return { ok: true };
        },
      };

      const firstPromise = runJobWithGuard(slowJob);
      const concurrentResult = await runJobWithGuard(slowJob);
      expect(concurrentResult.status).toBe('skipped_locked');

      releaseSlowJob();
      const firstResult = await firstPromise;
      expect(firstResult.status).toBe('completed');
    });
  });

  describe('3. Pagination Bounds & API Performance Regression', () => {
    it('parsePaginationParams clamps extreme limits and invalid pages', () => {
      expect(parsePaginationParams('-5', '99999')).toEqual({ page: 1, limit: 100, skip: 0 });
      expect(parsePaginationParams('abc', 'xyz', 25, 100)).toEqual({ page: 1, limit: 25, skip: 0 });
      expect(parsePaginationParams('2', '10')).toEqual({ page: 2, limit: 10, skip: 10 });
    });

    it('GET /api/v1/leads and /deals enforce pagination bounds and respond within 500ms', async () => {
      const start = Date.now();
      const [invalidLeadsRes, validLeadsRes, invalidDealsRes, validDealsRes] = await Promise.all([
        request(app)
          .get('/api/v1/leads?page=-1&limit=5000')
          .set('Authorization', `Bearer ${apexAdminToken}`),
        request(app)
          .get('/api/v1/leads?page=1&limit=100')
          .set('Authorization', `Bearer ${apexAdminToken}`),
        request(app)
          .get('/api/v1/deals?page=0&limit=5000')
          .set('Authorization', `Bearer ${apexAdminToken}`),
        request(app)
          .get('/api/v1/deals?page=1&limit=100')
          .set('Authorization', `Bearer ${apexAdminToken}`),
      ]);
      const elapsedMs = Date.now() - start;

      expect(invalidLeadsRes.status).toBe(422);
      expect(validLeadsRes.status).toBe(200);
      expect(validLeadsRes.body.meta.page).toBe(1);
      expect(validLeadsRes.body.meta.limit).toBe(100);

      expect(invalidDealsRes.status).toBe(422);
      expect(validDealsRes.status).toBe(200);
      expect(validDealsRes.body.meta.page).toBe(1);
      expect(validDealsRes.body.meta.limit).toBe(100);
      expect(elapsedMs).toBeLessThan(500);
    });
  });

  describe('4. Security Regression (Tenant Isolation, RBAC, Admin & AI Quota)', () => {
    it('blocks cross-tenant lead and customer IDOR reads', async () => {
      const [leadRes, custRes] = await Promise.all([
        request(app)
          .get(`/api/v1/leads/${apexLeadId}`)
          .set('Authorization', `Bearer ${horizonAdminToken}`),
        request(app)
          .get(`/api/v1/customers/${apexCustomerId}`)
          .set('Authorization', `Bearer ${horizonAdminToken}`),
      ]);

      expect(leadRes.status).toBe(404);
      expect(custRes.status).toBe(404);
    });

    it('blocks unauthorized administrative operations and privilege escalation for SALES_EXECUTIVE', async () => {
      const [orgsRes, auditRes, createUserRes, escalateRes] = await Promise.all([
        request(app)
          .get('/api/v1/organizations')
          .set('Authorization', `Bearer ${apexSalesRepToken}`),
        request(app)
          .get('/api/v1/audit')
          .set('Authorization', `Bearer ${apexSalesRepToken}`),
        request(app)
          .post('/api/v1/users')
          .set('Authorization', `Bearer ${apexSalesRepToken}`)
          .send({
            email: 'unauthorized@apexsolutions.com',
            firstName: 'Unauth',
            lastName: 'User',
            role: 'SALES_EXECUTIVE',
          }),
        request(app)
          .patch(`/api/v1/users/${apexSalesRepId}`)
          .set('Authorization', `Bearer ${apexSalesRepToken}`)
          .send({ role: 'COMPANY_ADMIN' }),
      ]);

      expect(orgsRes.status).toBe(403);
      expect(auditRes.status).toBe(403);
      expect(createUserRes.status).toBe(403);
      expect(escalateRes.status).toBe(403);
    });

    it('preserves G12 deterministic AI intelligence with 0 quota cost', async () => {
      const statusBefore = await request(app)
        .get('/api/v1/ai/status')
        .set('Authorization', `Bearer ${apexAdminToken}`);

      const [biRes, forecastRes] = await Promise.all([
        request(app)
          .get('/api/v1/analytics/dashboard')
          .set('Authorization', `Bearer ${apexAdminToken}`),
        request(app)
          .get('/api/v1/ai/intelligence/forecast?period=month')
          .set('Authorization', `Bearer ${apexAdminToken}`),
      ]);

      const statusAfter = await request(app)
        .get('/api/v1/ai/status')
        .set('Authorization', `Bearer ${apexAdminToken}`);

      expect(biRes.status).toBe(200);
      expect(forecastRes.status).toBe(200);
      expect(statusAfter.body.data.orgUsed).toBe(statusBefore.body.data.orgUsed);
    });
  });
});
