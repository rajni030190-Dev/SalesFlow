-- SalesMind AI: Neon PostgreSQL pgvector initialization (₹0 Free Tier compatible)
-- Run once on Neon SQL Editor or via psql:
--   1. Enables pgvector extension
--   2. Adds 768-dim vector column for @cf/baai/bge-base-en-v1.5 embeddings
--   3. Creates HNSW cosine similarity index for fast tenant-scoped RAG retrieval

CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE document_chunks
  ADD COLUMN IF NOT EXISTS embedding_vec vector(768);

CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_vec
  ON document_chunks
  USING hnsw (embedding_vec vector_cosine_ops);
