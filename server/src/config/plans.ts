export type BillingTier = 'FREE' | 'PRO' | 'ENTERPRISE';

export interface PlanEntitlements {
  tier: BillingTier;
  displayName: string;
  maxUsers: number;
  maxDocuments: number;
  aiDailyUserLimit: number;
  aiDailyOrgLimit: number;
  features: {
    salesMindAi: boolean;
    teamInvitations: boolean;
    auditLogs: boolean;
    customCurrency: boolean;
  };
}

export const PLAN_ENTITLEMENTS: Record<BillingTier, PlanEntitlements> = {
  FREE: {
    tier: 'FREE',
    displayName: 'Free Starter',
    maxUsers: 5,
    maxDocuments: 20,
    aiDailyUserLimit: 30,
    aiDailyOrgLimit: 100,
    features: {
      salesMindAi: true,
      teamInvitations: true,
      auditLogs: true,
      customCurrency: true,
    },
  },
  PRO: {
    tier: 'PRO',
    displayName: 'Pro Growth',
    maxUsers: 25,
    maxDocuments: 50,
    aiDailyUserLimit: 60,
    aiDailyOrgLimit: 250,
    features: {
      salesMindAi: true,
      teamInvitations: true,
      auditLogs: true,
      customCurrency: true,
    },
  },
  ENTERPRISE: {
    tier: 'ENTERPRISE',
    displayName: 'Enterprise',
    maxUsers: 100,
    maxDocuments: 100,
    aiDailyUserLimit: 100,
    aiDailyOrgLimit: 400,
    features: {
      salesMindAi: true,
      teamInvitations: true,
      auditLogs: true,
      customCurrency: true,
    },
  },
};

export function getPlanEntitlements(billingTier?: string | null): PlanEntitlements {
  const normalized = (billingTier || 'FREE').toUpperCase() as BillingTier;
  return PLAN_ENTITLEMENTS[normalized] || PLAN_ENTITLEMENTS.FREE;
}
