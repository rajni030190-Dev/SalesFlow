# SalesFlow – Future AI & RAG Integration Blueprint

## 1. Architectural Intent

**SalesFlow** was built intentionally without AI keywords or generative AI dependencies in its initial commercial identity. However, its database models, multi-tenant isolation, and modular backend layers were engineered specifically to support future Retrieval-Augmented Generation (RAG), vector similarity search, and automated conversational sales intelligence.

---

## 2. PostgreSQL `pgvector` Schema Extension

The primary database schema contains dedicated tables (`organization_documents` and `document_chunks`) prepared for vector embeddings:

```sql
-- Step 1: Enable the pgvector extension on PostgreSQL
CREATE EXTENSION IF NOT EXISTS vector;

-- Step 2: Organization Document Ingestion Table
CREATE TABLE organization_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    uploaded_by_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    file_type VARCHAR(50) NOT NULL,
    file_url TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'PROCESSING',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Step 3: Chunked Content with 1536-Dimensional Embeddings
CREATE TABLE document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    document_id UUID NOT NULL REFERENCES organization_documents(id) ON DELETE CASCADE,
    chunk_index INT NOT NULL,
    content TEXT NOT NULL,
    embedding vector(1536), -- Compatible with OpenAI text-embedding-3 or Gemini Embeddings
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Step 4: High-Performance Approximate Nearest Neighbor (ANN) Index
CREATE INDEX idx_document_chunks_embedding 
ON document_chunks 
USING hnsw (embedding vector_cosine_ops)
WHERE organization_id IS NOT NULL;
```

---

## 3. Strict Multi-Tenant Semantic Retrieval Rule

Any similarity query executed against the vector store **must unconditionally enforce organization boundaries**:

```sql
SELECT 
    content, 
    metadata, 
    1 - (embedding <=> :queryEmbedding) AS similarity_score
FROM document_chunks
WHERE organization_id = :authenticatedTenantId
  AND (:userRole = 'COMPANY_ADMIN' OR metadata->>'visibility' = 'PUBLIC')
ORDER BY embedding <=> :queryEmbedding
LIMIT 5;
```

This guarantees that:
1. No cross-tenant document chunks or sales telemetry can ever be retrieved.
2. Context assembly strictly respects the user's role and permission scope.

---

## 4. Decoupled Provider Abstraction Interfaces

Future LLM and embedding connectors will live in `server/src/modules/future-rag/`:

```typescript
export interface IEmbeddingService {
  generateEmbedding(text: string): Promise<number[]>;
  generateBatchEmbeddings(texts: string[]): Promise<number[][]>;
}

export interface ISemanticRetriever {
  findContext(
    organizationId: string,
    query: string,
    topK?: number
  ): Promise<Array<{ content: string; score: number; source: string }>>;
}

export interface ILLMProvider {
  streamCompletion(
    systemPrompt: string,
    contextChunks: string[],
    userQuery: string
  ): AsyncIterable<string>;
}
```
