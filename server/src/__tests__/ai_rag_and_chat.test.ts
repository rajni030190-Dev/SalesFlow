import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import app from '../app';
import { prisma } from '../config/db';
import * as aiProviderModule from '../modules/ai/ai.provider';
import { IAIProvider } from '../modules/ai/ai.types';

function createMockProvider(): IAIProvider {
  return {
    providerName: 'cloudflare',
    chatModel: '@cf/meta/llama-3.1-8b-instruct',
    embedModel: '@cf/baai/bge-base-en-v1.5',
    async generateChatCompletion(options) {
      const userContent = options.messages[options.messages.length - 1]?.content || '';
      return {
        content: `Mocked SalesMind response. Prompt length=${userContent.length}`,
        model: '@cf/meta/llama-3.1-8b-instruct',
        provider: 'cloudflare',
      };
    },
    async generateEmbeddings(texts) {
      return {
        embeddings: texts.map((t) => [t.length % 10, 0.5, 0.25]),
        model: '@cf/baai/bge-base-en-v1.5',
        provider: 'cloudflare',
      };
    },
  };
}

describe('SalesMind AI – RAG, Tools & Tenant Isolation (G5/G6)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests to /api/v1/ai/status with 401', async () => {
    const res = await request(app).get('/api/v1/ai/status');
    expect(res.status).toBe(401);
  });

  it('ingests a document, retrieves it in chat, and isolates it from other tenants', async () => {
    vi.spyOn(aiProviderModule, 'requireAIProvider').mockReturnValue(createMockProvider());

    // Login as Apex Admin
    const apexLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@apexsolutions.com', password: 'SalesFlow2026!' });
    const apexToken = apexLogin.body.data.accessToken;

    // Login as Horizon Admin (different tenant)
    const horizonLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@horizonlogistics.com', password: 'SalesFlow2026!' });
    const horizonToken = horizonLogin.body.data.accessToken;

    // Ingest doc into Apex
    const ingestRes = await request(app)
      .post('/api/v1/ai/documents')
      .set('Authorization', `Bearer ${apexToken}`)
      .send({
        title: 'Apex Enterprise Playbook',
        fileType: 'MD',
        content: 'Enterprise annual discount policy allows up to 15% off for 3-year commitments.',
      });

    expect(ingestRes.status).toBe(201);
    expect(ingestRes.body.data.chunkCount).toBe(1);
    const docId = ingestRes.body.data.id;

    try {
      // Horizon cannot see or delete Apex document
      const horizonList = await request(app)
        .get('/api/v1/ai/documents')
        .set('Authorization', `Bearer ${horizonToken}`);
      expect(horizonList.status).toBe(200);
      expect(horizonList.body.data.some((d: any) => d.id === docId)).toBe(false);

      const horizonDelete = await request(app)
        .delete(`/api/v1/ai/documents/${docId}`)
        .set('Authorization', `Bearer ${horizonToken}`);
      expect(horizonDelete.status).toBe(404);

      // Apex chat retrieves Apex document + CRM pipeline tool
      const chatRes = await request(app)
        .post('/api/v1/ai/chat')
        .set('Authorization', `Bearer ${apexToken}`)
        .send({
          message: 'What is our discount policy and current pipeline revenue?',
        });

      expect(chatRes.status).toBe(200);
      expect(chatRes.body.success).toBe(true);
      expect(chatRes.body.data.sources.length).toBeGreaterThanOrEqual(1);
      expect(chatRes.body.data.sources[0].title).toBe('Apex Enterprise Playbook');
      expect(chatRes.body.data.toolsUsed).toContain('get_pipeline_summary');
      expect(chatRes.body.data.quota.userUsed).toBeGreaterThanOrEqual(2);
    } finally {
      await prisma.organizationDocument.deleteMany({ where: { id: docId } });
      await prisma.aiUsageLog.deleteMany({
        where: {
          organizationId: {
            in: [apexLogin.body.data.user.organizationId, horizonLogin.body.data.user.organizationId],
          },
        },
      });
    }
  });
});
