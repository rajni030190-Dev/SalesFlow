import { describe, it, expect, vi, afterEach } from 'vitest';
import { CloudflareAIProvider } from '../modules/ai/providers/cloudflare.provider';
import { OllamaProvider } from '../modules/ai/providers/ollama.provider';
import { assertAiQuotaAvailable, getAiQuotaStatus, recordAiUsage } from '../modules/ai/ai.quota';
import { prisma } from '../config/db';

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
});
