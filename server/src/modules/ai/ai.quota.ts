import { prisma } from '../../config/db';
import { env } from '../../config/env';
import { AppError } from '../../middleware/errorHandler';
import { getConfiguredAIProvider } from './ai.provider';

export type AiActionType = 'CHAT' | 'EMBEDDING' | 'INGEST';

export function getUtcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getNextUtcMidnightIso(date = new Date()): string {
  const next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1, 0, 0, 0));
  return next.toISOString();
}

export async function assertAiQuotaAvailable(organizationId: string, userId: string): Promise<void> {
  const dateKey = getUtcDateKey();

  const [userCount, orgCount] = await Promise.all([
    prisma.aiUsageLog.count({ where: { userId, dateKey } }),
    prisma.aiUsageLog.count({ where: { organizationId, dateKey } }),
  ]);

  if (userCount >= env.AI_DAILY_USER_LIMIT) {
    throw new AppError(
      `Daily personal AI quota (${env.AI_DAILY_USER_LIMIT} requests/day) reached. Resets at 00:00 UTC.`,
      429,
      'AI_USER_QUOTA_EXCEEDED'
    );
  }

  if (orgCount >= env.AI_DAILY_ORG_LIMIT) {
    throw new AppError(
      `Daily workspace AI quota (${env.AI_DAILY_ORG_LIMIT} requests/day) reached. Resets at 00:00 UTC.`,
      429,
      'AI_ORG_QUOTA_EXCEEDED'
    );
  }
}

export async function recordAiUsage(params: {
  organizationId: string;
  userId: string;
  action: AiActionType;
  model: string;
  neuronsUsed?: number;
}): Promise<void> {
  await prisma.aiUsageLog.create({
    data: {
      organizationId: params.organizationId,
      userId: params.userId,
      action: params.action,
      model: params.model,
      neuronsUsed: params.neuronsUsed ?? 0,
      dateKey: getUtcDateKey(),
    },
  });
}

export async function getAiQuotaStatus(organizationId: string, userId: string) {
  const dateKey = getUtcDateKey();
  const [userUsed, orgUsed] = await Promise.all([
    prisma.aiUsageLog.count({ where: { userId, dateKey } }),
    prisma.aiUsageLog.count({ where: { organizationId, dateKey } }),
  ]);

  const provider = getConfiguredAIProvider();

  return {
    userUsed,
    userLimit: env.AI_DAILY_USER_LIMIT,
    orgUsed,
    orgLimit: env.AI_DAILY_ORG_LIMIT,
    dateKey,
    resetAtUtc: getNextUtcMidnightIso(),
    provider: provider?.providerName ?? null,
    chatModel: provider?.chatModel ?? null,
    configured: Boolean(provider),
  };
}
