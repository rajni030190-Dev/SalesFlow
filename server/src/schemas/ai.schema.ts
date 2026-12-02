import { z } from 'zod';

export const ingestDocumentSchema = z.object({
  body: z.object({
    title: z.string().trim().min(2, 'Document title is required').max(200),
    fileType: z.enum(['TXT', 'MD', 'CSV', 'PDF']).default('TXT'),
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
