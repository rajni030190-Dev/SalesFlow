import { describe, it, expect, vi, afterEach } from 'vitest';
import { Prisma } from '@prisma/client';
import { CloudflareAIProvider } from '../modules/ai/providers/cloudflare.provider';
import { OllamaProvider } from '../modules/ai/providers/ollama.provider';
import {
  assertAiQuotaAvailable,
  getAiQuotaStatus,
  recordAiUsage,
  releaseAiQuotaReservation,
  reserveAiQuota,
} from '../modules/ai/ai.quota';
import { prisma } from '../config/db';
import { env } from '../config/env';

describe('SalesMind AI – Provider & Quota Layer (G3/G4)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('CloudflareAIProvider sends Bearer token and parses chat & embedding responses', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, result: { response: 'Pipeline looks healthy.' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, result: { data: [[0.1, 0.2, 0.3]] } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    const provider = new CloudflareAIProvider(
      'acc-123',
      'tok-secret',
      '@cf/meta/llama-3.1-8b-instruct',
      '@cf/baai/bge-base-en-v1.5'
    );

    const chat = await provider.generateChatCompletion({
      messages: [{ role: 'user', content: 'Summarize pipeline' }],
    });
    expect(chat.content).toBe('Pipeline looks healthy.');
    expect(chat.provider).toBe('cloudflare');

    const emb = await provider.generateEmbeddings(['hello']);
    expect(emb.embeddings).toEqual([[0.1, 0.2, 0.3]]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('CloudflareAIProvider maps 429 rate-limit to 503 AI_QUOTA_EXCEEDED without paid fallback', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('Rate limited', { status: 429 }));

    const provider = new CloudflareAIProvider(
      'acc-123',
      'tok-secret',
      '@cf/meta/llama-3.1-8b-instruct',
      '@cf/baai/bge-base-en-v1.5'
    );

    await expect(
      provider.generateChatCompletion({ messages: [{ role: 'user', content: 'Hi' }] })
    ).rejects.toMatchObject({ statusCode: 503, code: 'AI_QUOTA_EXCEEDED' });
  });

  it('OllamaProvider parses local /api/chat response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ message: { content: 'Local reply' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const provider = new OllamaProvider('http://localhost:11434', 'llama3.2', 'nomic-embed-text');
    const res = await provider.generateChatCompletion({
      messages: [{ role: 'user', content: 'Hi' }],
    });
    expect(res.content).toBe('Local reply');
    expect(res.provider).toBe('ollama');
  });

  it('records AI usage and enforces per-user daily quota', async () => {
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@apexsolutions.com' },
    });

    const before = await getAiQuotaStatus(admin.organizationId, admin.id);
    expect(before.userLimit).toBeGreaterThan(0);

    await recordAiUsage({
      organizationId: admin.organizationId,
      userId: admin.id,
      action: 'CHAT',
      model: '@cf/meta/llama-3.1-8b-instruct',
      neuronsUsed: 12,
    });

    const after = await getAiQuotaStatus(admin.organizationId, admin.id);
    expect(after.userUsed).toBe(before.userUsed + 1);
    expect(after.orgUsed).toBe(before.orgUsed + 1);

    await expect(assertAiQuotaAvailable(admin.organizationId, admin.id)).resolves.toBeUndefined();

    await prisma.aiUsageLog.deleteMany({ where: { userId: admin.id } });
  });

  it('enforces global daily quota across multiple organizations and prevents concurrent TOCTOU bypass', async () => {
    const apexAdmin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@apexsolutions.com' },
    });
    const horizonAdmin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@horizonlogistics.com' },
    });

    const prevGlobal = process.env.AI_DAILY_GLOBAL_LIMIT;
    const prevUser = process.env.AI_DAILY_USER_LIMIT;
    process.env.AI_DAILY_GLOBAL_LIMIT = '3';
    process.env.AI_DAILY_USER_LIMIT = '2';

    await prisma.aiUsageLog.deleteMany({});

    try {
      // Concurrency test: 5 parallel reservations for apexAdmin when userLimit=2
      const results = await Promise.allSettled(
        Array.from({ length: 5 }).map(() =>
          reserveAiQuota({
            organizationId: apexAdmin.organizationId,
            userId: apexAdmin.id,
            action: 'CHAT',
            model: '@cf/meta/llama-3.1-8b-instruct',
          })
        )
      );

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');
      expect(fulfilled.length).toBe(2);
      expect(rejected.length).toBe(3);

      // 3rd global call from a DIFFERENT org succeeds (global=3), 4th fails with AI_GLOBAL_QUOTA_EXCEEDED
      await expect(
        reserveAiQuota({
          organizationId: horizonAdmin.organizationId,
          userId: horizonAdmin.id,
          action: 'CHAT',
          model: '@cf/meta/llama-3.1-8b-instruct',
        })
      ).resolves.toBeDefined();

      await expect(
        reserveAiQuota({
          organizationId: horizonAdmin.organizationId,
          userId: horizonAdmin.id,
          action: 'CHAT',
          model: '@cf/meta/llama-3.1-8b-instruct',
        })
      ).rejects.toMatchObject({ statusCode: 503, code: 'AI_GLOBAL_QUOTA_EXCEEDED' });
    } finally {
      if (prevGlobal === undefined) delete process.env.AI_DAILY_GLOBAL_LIMIT;
      else process.env.AI_DAILY_GLOBAL_LIMIT = prevGlobal;
      if (prevUser === undefined) delete process.env.AI_DAILY_USER_LIMIT;
      else process.env.AI_DAILY_USER_LIMIT = prevUser;

      await prisma.aiUsageLog.deleteMany({
        where: { userId: { in: [apexAdmin.id, horizonAdmin.id] } },
      });
    }
  });

  it('enforces organization daily limit independently and releases reservation on failed AI calls', async () => {
    const apexAdmin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@apexsolutions.com' },
    });
    const apexRep = await prisma.user.findUniqueOrThrow({
      where: { email: 'alex.reed@apexsolutions.com' },
    });

    const prevGlobal = process.env.AI_DAILY_GLOBAL_LIMIT;
    const prevOrg = process.env.AI_DAILY_ORG_LIMIT;
    const prevUser = process.env.AI_DAILY_USER_LIMIT;
    process.env.AI_DAILY_GLOBAL_LIMIT = '10';
    process.env.AI_DAILY_ORG_LIMIT = '2';
    process.env.AI_DAILY_USER_LIMIT = '5';

    await prisma.aiUsageLog.deleteMany({});

    try {
      const r1 = await reserveAiQuota({
        organizationId: apexAdmin.organizationId,
        userId: apexAdmin.id,
        action: 'EMBEDDING',
        model: '@cf/baai/bge-base-en-v1.5',
        neuronsUsed: 2,
      });
      await reserveAiQuota({
        organizationId: apexRep.organizationId,
        userId: apexRep.id,
        action: 'CHAT',
        model: '@cf/meta/llama-3.1-8b-instruct',
        neuronsUsed: 15,
      });

      // Org limit (2) is reached even though user (1/5) and global (2/10) are below limits
      await expect(
        reserveAiQuota({
          organizationId: apexRep.organizationId,
          userId: apexRep.id,
          action: 'CHAT',
          model: '@cf/meta/llama-3.1-8b-instruct',
        })
      ).rejects.toMatchObject({ statusCode: 429, code: 'AI_ORG_QUOTA_EXCEEDED' });

      // Releasing a failed/cancelled reservation frees the org slot
      await releaseAiQuotaReservation(r1);
      await expect(
        reserveAiQuota({
          organizationId: apexRep.organizationId,
          userId: apexRep.id,
          action: 'CHAT',
          model: '@cf/meta/llama-3.1-8b-instruct',
        })
      ).resolves.toBeDefined();
    } finally {
      if (prevGlobal === undefined) delete process.env.AI_DAILY_GLOBAL_LIMIT;
      else process.env.AI_DAILY_GLOBAL_LIMIT = prevGlobal;
      if (prevOrg === undefined) delete process.env.AI_DAILY_ORG_LIMIT;
      else process.env.AI_DAILY_ORG_LIMIT = prevOrg;
      if (prevUser === undefined) delete process.env.AI_DAILY_USER_LIMIT;
      else process.env.AI_DAILY_USER_LIMIT = prevUser;

      await prisma.aiUsageLog.deleteMany({
        where: { organizationId: apexAdmin.organizationId },
      });
    }
  });

  it('retries PostgreSQL Serializable P2034 conflicts in reserveAiQuota', async () => {
    const prevDbUrl = env.DATABASE_URL;
    env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/salesflow';

    const txSpy = vi
      .spyOn(prisma, '$transaction')
      .mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('could not serialize access', {
          code: 'P2034',
          clientVersion: '6.4.1',
        })
      )
      .mockResolvedValueOnce('res-retry-ok');

    try {
      const reservationId = await reserveAiQuota({
        organizationId: 'org-1',
        userId: 'user-1',
        action: 'CHAT',
        model: '@cf/meta/llama-3.1-8b-instruct',
      });

      expect(reservationId).toBe('res-retry-ok');
      expect(txSpy).toHaveBeenCalledTimes(2);
    } finally {
      txSpy.mockRestore();
      env.DATABASE_URL = prevDbUrl;
    }
  });
});
