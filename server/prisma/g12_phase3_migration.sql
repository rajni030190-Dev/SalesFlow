-- SalesMind AI G12 Phase 3: Additive schema migration for Neon PostgreSQL
-- Safe, idempotent, zero-downtime migration (preserves all existing records)

ALTER TABLE organization_documents
  ADD COLUMN IF NOT EXISTS category VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN IF NOT EXISTS "accessLevel" VARCHAR(30) NOT NULL DEFAULT 'ALL';

CREATE TABLE IF NOT EXISTS ai_recommendation_dismissals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "actionKey" VARCHAR(180) NOT NULL,
  "entityType" VARCHAR(20) NOT NULL,
  "entityId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ai_rec_dismissal_org_user_key UNIQUE ("organizationId", "userId", "actionKey")
);

CREATE INDEX IF NOT EXISTS idx_ai_rec_dismissals_org_user
  ON ai_recommendation_dismissals("organizationId", "userId");
