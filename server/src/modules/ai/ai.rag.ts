import { prisma } from '../../config/db';
import { env } from '../../config/env';
import { AppError } from '../../middleware/errorHandler';
import { requireAIProvider } from './ai.provider';
import { releaseAiQuotaReservation, reserveAiQuota } from './ai.quota';

const MAX_DOCS_PER_ORG = 20;
const MAX_CHUNKS_PER_DOC = 40;
const CHUNK_SIZE = 700;
const CHUNK_OVERLAP = 100;
const DEFAULT_MIN_SCORE_HIGH_DIM = 0.32;

export type DocumentCategory = 'PLAYBOOK' | 'PRODUCT' | 'FAQ' | 'PRICING' | 'POLICY' | 'GENERAL';
export type DocumentAccessLevel = 'ALL' | 'MANAGERS_ONLY';

export function canAccessDocumentLevel(role: string, accessLevel: string): boolean {
  if (accessLevel === 'MANAGERS_ONLY') {
    return role === 'SUPER_ADMIN' || role === 'COMPANY_ADMIN' || role === 'SALES_MANAGER';
  }
  return true;
}

export function buildExcerpt(content: string, maxLen = 220): string {
  const clean = content.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function sanitizeDocumentText(raw: string): string {
  return raw
    .replace(/\0/g, '')
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function chunkText(text: string, chunkSize = CHUNK_SIZE, overlap = CHUNK_OVERLAP): string[] {
  const clean = sanitizeDocumentText(text);
  if (!clean) return [];

  const chunks: string[] = [];
  let start = 0;

  while (start < clean.length && chunks.length < MAX_CHUNKS_PER_DOC) {
    const end = Math.min(start + chunkSize, clean.length);
    const slice = clean.slice(start, end).trim();
    if (slice) chunks.push(slice);
    if (end >= clean.length) break;
    start = Math.max(start + 1, end - overlap);
  }

  return chunks;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export async function ingestOrganizationDocument(params: {
  organizationId: string;
  uploadedById: string;
  title: string;
  fileType: string;
  category?: DocumentCategory;
  accessLevel?: DocumentAccessLevel;
  content: string;
}) {
  const category = params.category ?? 'GENERAL';
  const accessLevel = params.accessLevel ?? 'ALL';
  const existingCount = await prisma.organizationDocument.count({
    where: { organizationId: params.organizationId },
  });

  if (existingCount >= MAX_DOCS_PER_ORG) {
    throw new AppError(
      `Workspace document limit (${MAX_DOCS_PER_ORG}) reached for free tier. Delete an old document first.`,
      400,
      'DOCUMENT_LIMIT_REACHED'
    );
  }

  const chunks = chunkText(params.content);
  if (chunks.length === 0) {
    throw new AppError('Document contains no readable text after sanitization.', 400, 'EMPTY_DOCUMENT');
  }

  const provider = requireAIProvider();
  const reservationId = await reserveAiQuota({
    organizationId: params.organizationId,
    userId: params.uploadedById,
    action: 'INGEST',
    model: provider.embedModel,
    neuronsUsed: chunks.length * 2,
  });

  let embResult;
  try {
    embResult = await provider.generateEmbeddings(chunks);
  } catch (err) {
    await releaseAiQuotaReservation(reservationId);
    throw err;
  }

  const createdDoc = await prisma.$transaction(async (tx) => {
    const doc = await tx.organizationDocument.create({
      data: {
        organizationId: params.organizationId,
        uploadedById: params.uploadedById,
        title: params.title,
        fileType: params.fileType,
        fileUrl: `inline://${params.fileType.toLowerCase()}`,
        category,
        accessLevel,
        status: 'PROCESSED',
      },
    });

    for (let i = 0; i < chunks.length; i++) {
      const vec = embResult.embeddings[i];
      await tx.documentChunk.create({
        data: {
          organizationId: params.organizationId,
          documentId: doc.id,
          chunkIndex: i,
          content: chunks[i],
          embedding: JSON.stringify(vec),
          metadata: JSON.stringify({ title: params.title, category, accessLevel, chunkIndex: i }),
        },
      });
    }

    return doc;
  });

  // Best-effort pgvector column population on PostgreSQL when pgvector_init.sql has been applied
  if (!env.DATABASE_URL.startsWith('file:')) {
    try {
      const savedChunks = await prisma.documentChunk.findMany({
        where: { documentId: createdDoc.id },
        orderBy: { chunkIndex: 'asc' },
        select: { id: true, chunkIndex: true },
      });
      for (const sc of savedChunks) {
        const vec = embResult.embeddings[sc.chunkIndex];
        if (vec && vec.length === 768) {
          const vecLiteral = `[${vec.join(',')}]`;
          await prisma.$executeRawUnsafe(
            `UPDATE document_chunks SET embedding_vec = $1::vector(768) WHERE id = $2::uuid`,
            vecLiteral,
            sc.id
          );
        }
      }
    } catch {
      // pgvector column not initialized yet; JSON embedding fallback remains active
    }
  }

  return {
    id: createdDoc.id,
    title: createdDoc.title,
    fileType: createdDoc.fileType,
    category: createdDoc.category,
    accessLevel: createdDoc.accessLevel,
    status: createdDoc.status,
    chunkCount: chunks.length,
    createdAt: createdDoc.createdAt,
  };
}

export interface RetrievedChunk {
  documentId: string;
  title: string;
  category: string;
  chunkIndex: number;
  content: string;
  excerpt: string;
  score: number;
}

export async function retrieveRelevantChunks(params: {
  organizationId: string;
  userId?: string;
  role?: string;
  query: string;
  topK?: number;
  minScore?: number;
}): Promise<RetrievedChunk[]> {
  const topK = params.topK ?? 5;
  const allowManagersOnly = !params.role || canAccessDocumentLevel(params.role, 'MANAGERS_ONLY');
  const allowedLevels = allowManagersOnly ? ['ALL', 'MANAGERS_ONLY'] : ['ALL'];

  const docCount = await prisma.organizationDocument.count({
    where: {
      organizationId: params.organizationId,
      accessLevel: { in: allowedLevels },
    },
  });
  if (docCount === 0) return [];

  const provider = requireAIProvider();
  let reservationId: string | null = null;
  if (params.userId) {
    reservationId = await reserveAiQuota({
      organizationId: params.organizationId,
      userId: params.userId,
      action: 'EMBEDDING',
      model: provider.embedModel,
      neuronsUsed: 2,
    });
  }

  let queryEmb;
  try {
    queryEmb = await provider.generateEmbeddings([params.query]);
  } catch (err) {
    if (reservationId) {
      await releaseAiQuotaReservation(reservationId);
    }
    throw err;
  }
  const queryVec = queryEmb.embeddings[0];
  if (!queryVec || queryVec.length === 0) {
    if (reservationId) {
      await releaseAiQuotaReservation(reservationId);
    }
    return [];
  }

  const minScore =
    params.minScore ?? (queryVec.length >= 16 ? DEFAULT_MIN_SCORE_HIGH_DIM : 0.01);

  // Attempt native pgvector HNSW query on PostgreSQL
  if (!env.DATABASE_URL.startsWith('file:') && queryVec.length === 768) {
    try {
      const vecLiteral = `[${queryVec.join(',')}]`;
      const rows = await prisma.$queryRawUnsafe<
        Array<{
          documentId: string;
          title: string;
          category: string;
          chunkIndex: number;
          content: string;
          score: number;
        }>
      >(
        `SELECT dc."documentId", od.title, od.category, dc."chunkIndex", dc.content,
                1 - (dc.embedding_vec <=> $1::vector(768)) AS score
         FROM document_chunks dc
         JOIN organization_documents od ON od.id = dc."documentId"
         WHERE dc."organizationId" = $2::uuid
           AND dc.embedding_vec IS NOT NULL
           AND ($4::boolean OR od."accessLevel" = 'ALL')
         ORDER BY dc.embedding_vec <=> $1::vector(768)
         LIMIT $3`,
        vecLiteral,
        params.organizationId,
        topK,
        allowManagersOnly
      );
      if (rows.length > 0) {
        return rows
          .filter((r) => Number(r.score) >= minScore)
          .map((r) => ({
            documentId: r.documentId,
            title: r.title,
            category: r.category || 'GENERAL',
            chunkIndex: r.chunkIndex,
            content: r.content,
            excerpt: buildExcerpt(r.content),
            score: Number(Number(r.score).toFixed(4)),
          }));
      }
    } catch {
      // Fall back to in-process cosine similarity
    }
  }

  // SQLite / fallback tenant-scoped cosine similarity (covers up to 20 docs * 40 chunks = 800)
  const chunks = await prisma.documentChunk.findMany({
    where: {
      organizationId: params.organizationId,
      document: { accessLevel: { in: allowedLevels } },
    },
    select: {
      documentId: true,
      chunkIndex: true,
      content: true,
      embedding: true,
      document: { select: { title: true, category: true } },
    },
    take: 800,
  });

  const scored: RetrievedChunk[] = [];
  for (const chunk of chunks) {
    if (!chunk.embedding) continue;
    try {
      const vec = JSON.parse(chunk.embedding) as number[];
      const score = cosineSimilarity(queryVec, vec);
      if (score >= minScore) {
        scored.push({
          documentId: chunk.documentId,
          title: chunk.document.title,
          category: chunk.document.category || 'GENERAL',
          chunkIndex: chunk.chunkIndex,
          content: chunk.content,
          excerpt: buildExcerpt(chunk.content),
          score: Number(score.toFixed(4)),
        });
      }
    } catch {
      // Skip malformed chunk embedding
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}
