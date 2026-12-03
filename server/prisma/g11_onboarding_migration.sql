-- G11 Phase 1: SaaS Onboarding & Invitations (Neon PostgreSQL migration)
-- Run manually ONLY after explicit approval. Zero destructive operations.

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS "subscriptionStatus" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "timezone" VARCHAR(60) NOT NULL DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "hasSampleData" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS user_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  "firstName" VARCHAR(100) NOT NULL,
  "lastName" VARCHAR(100) NOT NULL,
  role "UserRole" NOT NULL DEFAULT 'SALES_EXECUTIVE',
  "teamId" UUID REFERENCES teams(id) ON DELETE SET NULL,
  "invitedById" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "tokenHash" VARCHAR(255) NOT NULL UNIQUE,
  "expiresAt" TIMESTAMPTZ(6) NOT NULL,
  "acceptedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_invitations_org_email ON user_invitations("organizationId", email);
CREATE INDEX IF NOT EXISTS idx_user_invitations_expires_at ON user_invitations("expiresAt");
