import { z } from 'zod';

export const DOCUMENT_CATEGORIES = ['PLAYBOOK', 'PRODUCT', 'FAQ', 'PRICING', 'POLICY', 'GENERAL'] as const;
export const DOCUMENT_ACCESS_LEVELS = ['ALL', 'MANAGERS_ONLY'] as const;

export const ingestDocumentSchema = z.object({
  body: z.object({
    title: z.string().trim().min(2, 'Document title is required').max(200),
    fileType: z.enum(['TXT', 'MD', 'CSV']).default('TXT'),
    category: z.enum(DOCUMENT_CATEGORIES).optional().default('GENERAL'),
    accessLevel: z.enum(DOCUMENT_ACCESS_LEVELS).optional().default('ALL'),
    content: z
      .string()
      .min(20, 'Document content must be at least 20 characters')
      .max(150_000, 'Document content exceeds 150,000 character free-tier limit'),
  }),
});

export const aiChatSchema = z.object({
  body: z.object({
    message: z.string().trim().min(2, 'Message is required').max(2000),
    includeCrmContext: z.boolean().optional().default(true),
    includeDocs: z.boolean().optional().default(true),
  }),
});

export const documentIdParamSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid document ID'),
  }),
});

export const followUpDraftSchema = z.object({
  body: z.object({
    targetType: z.enum(['LEAD', 'DEAL']),
    targetId: z.string().uuid('Invalid target ID'),
    purpose: z.enum(['FIRST_CONTACT', 'POST_MEETING', 'PROPOSAL_FOLLOWUP', 'RE_ENGAGEMENT']),
    tone: z.enum(['PROFESSIONAL', 'FRIENDLY', 'CONCISE']).optional().default('PROFESSIONAL'),
    customInstructions: z.string().trim().max(400).optional(),
    includeDocs: z.boolean().optional().default(false),
  }),
});

export const followUpSendSchema = z.object({
  body: z.object({
    targetType: z.enum(['LEAD', 'DEAL']),
    targetId: z.string().uuid('Invalid target ID'),
    toEmail: z.string().trim().email('Valid recipient email is required'),
    toName: z.string().trim().max(150).optional(),
    subject: z.string().trim().min(2, 'Subject is required').max(200),
    bodyText: z.string().trim().min(10, 'Email body must be at least 10 characters').max(5000),
    approved: z.literal(true, {
      errorMap: () => ({ message: 'Explicit user approval is required before sending any email.' }),
    }),
  }),
});

export const dismissRecommendationSchema = z.object({
  body: z.object({
    actionKey: z.string().trim().min(3).max(180),
    entityType: z.enum(['LEAD', 'DEAL']),
    entityId: z.string().uuid('Invalid entity ID'),
  }),
});
