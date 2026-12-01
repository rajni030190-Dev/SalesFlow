import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../app';
import { redactSensitiveData } from '../utils/logger';
import { TenantScopedCache } from '../utils/cache';
import {
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
  RateLimitError,
} from '../utils/errors';

describe('Phase C: Backend Architecture, API Standardization & Reliability Suite', () => {
  let adminToken: string;

  beforeAll(async () => {
    // Authenticate Company Admin
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@apexsolutions.com', password: 'SalesFlow2026!' });

    expect(loginRes.status).toBe(200);
    adminToken = loginRes.body.data.accessToken;
  });

  describe('1. Health Checks & Reliability Probes', () => {
    it('GET /health returns 200 with service liveness status and uptime', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.service).toBe('SalesFlow API');
      expect(typeof res.body.uptimeSeconds).toBe('number');
      expect(res.body.timestamp).toBeDefined();
    });

    it('GET /health/ready returns 200 verifying live database connection', async () => {
      const res = await request(app).get('/health/ready');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ready');
      expect(res.body.database).toBe('connected');
      expect(res.body.timestamp).toBeDefined();
    });
  });

  describe('2. OpenAPI / Swagger Documentation Endpoints', () => {
    it('GET /api/v1/docs/openapi.json serves valid OpenAPI 3.0 specification', async () => {
      const res = await request(app).get('/api/v1/docs/openapi.json');
      expect(res.status).toBe(200);
      expect(res.header['content-type']).toMatch(/json/);
      expect(res.body.openapi).toBe('3.0.3');
      expect(res.body.info.title).toBe('SalesFlow CRM API');
      expect(res.body.paths['/auth/login']).toBeDefined();
      expect(res.body.paths['/leads']).toBeDefined();
      expect(res.body.paths['/customers']).toBeDefined();
      expect(res.body.paths['/deals']).toBeDefined();
      expect(res.body.paths['/quotations']).toBeDefined();
      expect(res.body.paths['/sales-targets']).toBeDefined();
    });

    it('GET /api/v1/docs serves interactive Swagger UI HTML explorer', async () => {
      const res = await request(app).get('/api/v1/docs');
      expect(res.status).toBe(200);
      expect(res.header['content-type']).toMatch(/html/);
      expect(res.text).toContain('swagger-ui');
      expect(res.text).toContain('/api/v1/docs/openapi.json');
    });
  });

  describe('3. Request Correlation & Observability Headers', () => {
    it('should generate X-Request-Id header when not supplied by client', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.header['x-request-id']).toBeDefined();
      expect(res.header['x-request-id'].length).toBeGreaterThan(10);
    });

    it('should propagate client-supplied X-Request-Id header through response', async () => {
      const customId = 'req-custom-client-id-98765';
      const res = await request(app).get('/health').set('X-Request-Id', customId);
      expect(res.status).toBe(200);
      expect(res.header['x-request-id']).toBe(customId);
    });
  });

  describe('4. Centralized Validation & Error Standardization', () => {
    it('should reject invalid UUID format in route parameter with 422 VALIDATION_ERROR', async () => {
      const res = await request(app)
        .get('/api/v1/leads/not-a-valid-uuid')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(res.body.errors)).toBe(true);
      expect(res.body.errors[0].path).toBe('params.id');
    });

    it('should reject missing required fields on customer creation with 422', async () => {
      const res = await request(app)
        .post('/api/v1/customers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ website: 'https://missing-company-name.com' });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.errors.some((e: any) => e.path === 'body.companyName')).toBe(true);
    });

    it('should reject invalid pagination query parameters with 422', async () => {
      const res = await request(app)
        .get('/api/v1/leads?page=-5')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('5. Pagination, Sorting & Response Standardization', () => {
    it('should return standardized success structure with pagination meta on list endpoints', async () => {
      const res = await request(app)
        .get('/api/v1/leads?page=1&limit=5&sortBy=createdAt&sortOrder=desc')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta).toBeDefined();
      expect(res.body.meta.page).toBe(1);
      expect(res.body.meta.limit).toBe(5);
      expect(typeof res.body.meta.totalCount).toBe('number');
      expect(typeof res.body.meta.totalPages).toBe('number');
      expect(typeof res.body.meta.hasNextPage).toBe('boolean');
      expect(typeof res.body.meta.hasPreviousPage).toBe('boolean');
    });
  });

  describe('6. Application Error Classes Hierarchy', () => {
    it('should instantiate typed AppError subclasses with correct status codes and codes', () => {
      const badReq = new BadRequestError('Bad input');
      expect(badReq.statusCode).toBe(400);
      expect(badReq.code).toBe('BAD_REQUEST');

      const unauth = new UnauthorizedError();
      expect(unauth.statusCode).toBe(401);
      expect(unauth.code).toBe('UNAUTHORIZED');

      const forbid = new ForbiddenError();
      expect(forbid.statusCode).toBe(403);
      expect(forbid.code).toBe('FORBIDDEN');

      const notFound = new NotFoundError();
      expect(notFound.statusCode).toBe(404);
      expect(notFound.code).toBe('NOT_FOUND');

      const conflict = new ConflictError();
      expect(conflict.statusCode).toBe(409);
      expect(conflict.code).toBe('CONFLICT');

      const valErr = new ValidationError('Invalid fields', [{ field: 'name' }]);
      expect(valErr.statusCode).toBe(422);
      expect(valErr.code).toBe('VALIDATION_ERROR');

      const rateLimit = new RateLimitError();
      expect(rateLimit.statusCode).toBe(429);
      expect(rateLimit.code).toBe('RATE_LIMIT_EXCEEDED');
    });
  });

  describe('7. Sensitive Data Redaction in Logging', () => {
    it('should redact sensitive keys including passwords, tokens, and authorization', () => {
      const sensitivePayload = {
        email: 'user@example.com',
        password: 'SuperSecretPassword123!',
        token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiIxMjM0In0',
        refreshToken: 'refresh-token-xyz-12345',
        authorization: 'Bearer secret-bearer-token',
        nested: {
          secret: 'internal-system-secret',
          publicInfo: 'Hello World',
        },
      };

      const sanitized = redactSensitiveData(sensitivePayload);

      expect(sanitized.email).toBe('user@example.com');
      expect(sanitized.password).toBe('[REDACTED]');
      expect(sanitized.token).toBe('[REDACTED]');
      expect(sanitized.refreshToken).toBe('[REDACTED]');
      expect(sanitized.authorization).toBe('[REDACTED]');
      expect(sanitized.nested.secret).toBe('[REDACTED]');
      expect(sanitized.nested.publicInfo).toBe('Hello World');
    });
  });

  describe('8. Multi-Tenant Scoped Cache Isolation', () => {
    it('should strictly isolate cache entries between different organizations', () => {
      const cache = new TenantScopedCache();
      const orgA = 'org-apex-1111';
      const orgB = 'org-horizon-2222';

      cache.set(orgA, 'stages', 'all', [{ id: '1', name: 'Qualified' }]);
      cache.set(orgB, 'stages', 'all', [{ id: '2', name: 'Custom Stage' }]);

      const stagesA = cache.get(orgA, 'stages', 'all');
      const stagesB = cache.get(orgB, 'stages', 'all');

      expect(stagesA).toEqual([{ id: '1', name: 'Qualified' }]);
      expect(stagesB).toEqual([{ id: '2', name: 'Custom Stage' }]);
      expect(stagesA).not.toEqual(stagesB);
    });

    it('should throw error if attempting to access cache without organizationId', () => {
      const cache = new TenantScopedCache();
      expect(() => (cache as any).get('', 'stages', 'all')).toThrow(/organizationId is required/);
    });

    it('should invalidate namespace for a specific tenant without affecting other tenants', () => {
      const cache = new TenantScopedCache();
      const orgA = 'org-apex-1111';
      const orgB = 'org-horizon-2222';

      cache.set(orgA, 'stages', 'list', ['Stage A']);
      cache.set(orgB, 'stages', 'list', ['Stage B']);

      cache.invalidateNamespace(orgA, 'stages');

      expect(cache.get(orgA, 'stages', 'list')).toBeNull();
      expect(cache.get(orgB, 'stages', 'list')).toEqual(['Stage B']);
    });
  });
});
