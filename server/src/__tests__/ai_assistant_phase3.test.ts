import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import app from '../app';
import { prisma } from '../config/db';
import * as aiProviderModule from '../modules/ai/ai.provider';
import { IAIProvider } from '../modules/ai/ai.types';
import * as emailUtils from '../utils/email';

function createPhase3MockProvider(): IAIProvider {
  return {
    providerName: 'cloudflare',
    chatModel: '@cf/meta/llama-3.1-8b-instruct',
    embedModel: '@cf/baai/bge-base-en-v1.5',
    async generateChatCompletion(options) {
      const userPrompt = options.messages[options.messages.length - 1]?.content || '';
      if (userPrompt.includes('Purpose:')) {
        return {
          content: 'SUBJECT: Quick follow-up on our next steps\nBODY:\nHi there,\n\nWanted to follow up on our recent conversation.\n\nBest,\nSales Team',
          model: '@cf/meta/llama-3.1-8b-instruct',
          provider: 'cloudflare',
        };
      }
      return {
        content: 'Based on [Source 1], enterprise discounts are capped at 15%.',
        model: '@cf/meta/llama-3.1-8b-instruct',
        provider: 'cloudflare',
      };
    },
    async generateEmbeddings(texts) {
      return {
        embeddings: texts.map((t) => {
          // 16-dim orthogonal embeddings for policy/pricing vs unrelated queries
          const vec = new Array(16).fill(0);
          if (t.toLowerCase().includes('unrelated_topic_xyz')) {
            vec[15] = 1;
          } else {
            vec[0] = 1;
          }
          return vec;
        }),
        model: '@cf/baai/bge-base-en-v1.5',
        provider: 'cloudflare',
      };
    },
  };
}

describe('G12 Phase 3 – AI Sales Assistant, Follow-up Drafts & Advanced RAG', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns deterministic smart follow-ups and recommended actions with 0 AI quota and supports dismissal', async () => {
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@apexsolutions.com', password: 'SalesFlow2026!' });
    const adminToken = adminLogin.body.data.accessToken;

    const repLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'alex.reed@apexsolutions.com', password: 'SalesFlow2026!' });
    const repToken = repLogin.body.data.accessToken;

    const quotaBefore = await request(app)
      .get('/api/v1/ai/status')
      .set('Authorization', `Bearer ${adminToken}`);
    const usedBefore = quotaBefore.body.data.orgUsed;

    const fuRes = await request(app)
      .get('/api/v1/ai/intelligence/follow-ups')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(fuRes.status).toBe(200);
    expect(Array.isArray(fuRes.body.data)).toBe(true);
    expect(fuRes.body.data.length).toBeGreaterThan(0);
    expect(fuRes.body.data[0]).toHaveProperty('recommendedAction');
    expect(fuRes.body.data[0]).toHaveProperty('suggestedFollowUpDate');
    expect(Array.isArray(fuRes.body.data[0].reasons)).toBe(true);

    // SALES_EXECUTIVE self-scoping
    const repFuRes = await request(app)
      .get('/api/v1/ai/intelligence/follow-ups')
      .set('Authorization', `Bearer ${repToken}`);
    expect(repFuRes.status).toBe(200);
    expect(repFuRes.body.data.length).toBeLessThanOrEqual(fuRes.body.data.length);

    // Recommendations & dismissal
    const recRes = await request(app)
      .get('/api/v1/ai/intelligence/recommendations')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(recRes.status).toBe(200);
    expect(recRes.body.data.length).toBeGreaterThan(0);
    const firstRec = recRes.body.data[0];

    const dismissRes = await request(app)
      .post('/api/v1/ai/recommendations/dismiss')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        actionKey: firstRec.actionKey,
        entityType: firstRec.entityType,
        entityId: firstRec.entityId,
      });
    expect(dismissRes.status).toBe(200);

    const recAfter = await request(app)
      .get('/api/v1/ai/intelligence/recommendations')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(recAfter.body.data.some((r: any) => r.actionKey === firstRec.actionKey)).toBe(false);

    // Clean up dismissal
    await prisma.aiRecommendationDismissal.deleteMany({
      where: { actionKey: firstRec.actionKey },
    });

    const quotaAfter = await request(app)
      .get('/api/v1/ai/status')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(quotaAfter.body.data.orgUsed).toBe(usedBefore);
  });

  it('generates editable follow-up drafts without auto-sending, enforces RBAC/anti-relay, and sends only on explicit approval', async () => {
    vi.spyOn(aiProviderModule, 'requireAIProvider').mockReturnValue(createPhase3MockProvider());
    const emailSpy = vi.spyOn(emailUtils, 'sendTransactionalEmail').mockResolvedValue({
      sent: true,
      messageId: 'mock-msg-123',
    });

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@apexsolutions.com', password: 'SalesFlow2026!' });
    const adminToken = adminLogin.body.data.accessToken;

    const repLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'alex.reed@apexsolutions.com', password: 'SalesFlow2026!' });
    const repToken = repLogin.body.data.accessToken;
    const repUserId = repLogin.body.data.user.id;

    // Find a lead owned by someone else in Apex to test SALES_EXECUTIVE RBAC
    const otherLead = await prisma.lead.findFirst({
      where: {
        organization: { slug: 'apex-global' },
        deletedAt: null,
        NOT: { assignedUserId: repUserId },
      },
    });
    expect(otherLead).toBeTruthy();

    const forbiddenDraft = await request(app)
      .post('/api/v1/ai/follow-ups/draft')
      .set('Authorization', `Bearer ${repToken}`)
      .send({
        targetType: 'LEAD',
        targetId: otherLead!.id,
        purpose: 'FIRST_CONTACT',
      });
    expect(forbiddenDraft.status).toBe(403);

    // Admin generates draft for that lead (must NOT call Brevo)
    const draftRes = await request(app)
      .post('/api/v1/ai/follow-ups/draft')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        targetType: 'LEAD',
        targetId: otherLead!.id,
        purpose: 'FIRST_CONTACT',
        tone: 'PROFESSIONAL',
      });
    expect(draftRes.status).toBe(200);
    expect(draftRes.body.data.toEmail).toBe(otherLead!.email);
    expect(draftRes.body.data.subject).toContain('Quick follow-up');
    expect(draftRes.body.data.requiresApproval).toBe(true);
    expect(emailSpy).not.toHaveBeenCalled();

    // Send without approved: true -> 422 (Zod validation)
    const unapprovedSend = await request(app)
      .post('/api/v1/ai/follow-ups/send')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        targetType: 'LEAD',
        targetId: otherLead!.id,
        toEmail: otherLead!.email,
        subject: 'Edited subject',
        bodyText: 'Edited body text for testing approval.',
        approved: false,
      });
    expect(unapprovedSend.status).toBe(422);

    // Send to unauthorized external email -> 400 INVALID_RECIPIENT
    const relayAttempt = await request(app)
      .post('/api/v1/ai/follow-ups/send')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        targetType: 'LEAD',
        targetId: otherLead!.id,
        toEmail: 'external-stranger@evil.example',
        subject: 'Edited subject',
        bodyText: 'Edited body text for testing approval.',
        approved: true,
      });
    expect(relayAttempt.status).toBe(400);

    // Approved send -> calls Brevo and logs Activity + AuditLog
    const approvedSend = await request(app)
      .post('/api/v1/ai/follow-ups/send')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        targetType: 'LEAD',
        targetId: otherLead!.id,
        toEmail: otherLead!.email,
        subject: 'Approved Follow-up Subject',
        bodyText: 'Hi, following up with our approved message.',
        approved: true,
      });
    expect(approvedSend.status).toBe(200);
    expect(approvedSend.body.data.sent).toBe(true);
    expect(emailSpy).toHaveBeenCalledTimes(1);
    expect(approvedSend.body.data.activity.type).toBe('EMAIL');

    // Clean up test activity & audit log
    await prisma.activity.delete({ where: { id: approvedSend.body.data.activity.id } });
    await prisma.auditLog.deleteMany({
      where: { entityType: 'LEAD', entityId: otherLead!.id, action: 'EMAIL_SENT' },
    });
  });

  it('enforces document accessLevel permissions, returns chunk citations, and detects unavailable docs', async () => {
    vi.spyOn(aiProviderModule, 'requireAIProvider').mockReturnValue(createPhase3MockProvider());

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@apexsolutions.com', password: 'SalesFlow2026!' });
    const adminToken = adminLogin.body.data.accessToken;

    const repLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'alex.reed@apexsolutions.com', password: 'SalesFlow2026!' });
    const repToken = repLogin.body.data.accessToken;

    // Upload MANAGERS_ONLY policy doc
    const docRes = await request(app)
      .post('/api/v1/ai/documents')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Executive Margin Policy',
        fileType: 'MD',
        category: 'POLICY',
        accessLevel: 'MANAGERS_ONLY',
        content: 'Internal margin floor is 42% and requires VP approval below 35%.',
      });
    expect(docRes.status).toBe(201);
    const docId = docRes.body.data.id;

    // Admin sees it in list & chat citations; Rep does not
    const adminDocs = await request(app)
      .get('/api/v1/ai/documents')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminDocs.body.data.some((d: any) => d.id === docId)).toBe(true);

    const repDocs = await request(app)
      .get('/api/v1/ai/documents')
      .set('Authorization', `Bearer ${repToken}`);
    expect(repDocs.body.data.some((d: any) => d.id === docId)).toBe(false);

    const adminChat = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'What is our margin floor policy?', includeCrmContext: false, includeDocs: true });
    expect(adminChat.status).toBe(200);
    expect(adminChat.body.data.ragStatus).toBe('MATCHED');
    expect(adminChat.body.data.sources.some((s: any) => s.documentId === docId)).toBe(true);
    expect(adminChat.body.data.sources[0]).toHaveProperty('excerpt');
    expect(adminChat.body.data.sources[0]).toHaveProperty('chunkIndex');

    const repChat = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${repToken}`)
      .send({ message: 'What is our margin floor policy?', includeCrmContext: false, includeDocs: true });
    expect(repChat.status).toBe(200);
    expect(repChat.body.data.sources.some((s: any) => s.documentId === docId)).toBe(false);

    // Unrelated query -> NO_RELEVANT_DOCS
    const noMatchChat = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'Tell me about unrelated_topic_xyz', includeCrmContext: false, includeDocs: true });
    expect(noMatchChat.status).toBe(200);
    expect(noMatchChat.body.data.ragStatus).toBe('NO_RELEVANT_DOCS');
    expect(noMatchChat.body.data.sources).toHaveLength(0);

    // Cleanup doc
    await request(app)
      .delete(`/api/v1/ai/documents/${docId}`)
      .set('Authorization', `Bearer ${adminToken}`);
  });
});
