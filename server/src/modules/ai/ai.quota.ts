import { Prisma } from '@prisma/client';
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

// Serializes local quota checks/reservations to prevent SQLite DEFERRED transaction TOCTOU races.
let quotaQueue: Promise<unknown> = Promise.resolve();

function withQuotaLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = quotaQueue.then(fn, fn);
  quotaQueue = next.catch(() => undefined);
  return next;
}

function getLimits() {
  return {
    userLimit: Number(process.env.AI_DAILY_USER_LIMIT || env.AI_DAILY_USER_LIMIT),
    orgLimit: Number(process.env.AI_DAILY_ORG_LIMIT || env.AI_DAILY_ORG_LIMIT),
    globalLimit: Number(process.env.AI_DAILY_GLOBAL_LIMIT || env.AI_DAILY_GLOBAL_LIMIT),
  };
}

export async function assertAiQuotaAvailable(organizationId: string, userId: string): Promise<void> {
  const dateKey = getUtcDateKey();
  const { userLimit, orgLimit, globalLimit } = getLimits();

  const [globalCount, userCount, orgCount] = await Promise.all([
    prisma.aiUsageLog.count({ where: { dateKey } }),
    prisma.aiUsageLog.count({ where: { userId, dateKey } }),
    prisma.aiUsageLog.count({ where: { organizationId, dateKey } }),
  ]);

  if (globalCount >= globalLimit) {
    throw new AppError(
      'Shared daily free-tier AI capacity reached. Please try again after 00:00 UTC.',
      503,
      'AI_GLOBAL_QUOTA_EXCEEDED'
    );
  }

  if (userCount >= userLimit) {
    throw new AppError(
      `Daily personal AI quota (${userLimit} requests/day) reached. Resets at 00:00 UTC.`,
      429,
      'AI_USER_QUOTA_EXCEEDED'
    );
  }

  if (orgCount >= orgLimit) {
    throw new AppError(
      `Daily workspace AI quota (${orgLimit} requests/day) reached. Resets at 00:00 UTC.`,
      429,
      'AI_ORG_QUOTA_EXCEEDED'
    );
  }
}

/**
 * Atomically checks global, organization, and user daily limits and inserts a usage reservation row.
 * Uses Serializable isolation on PostgreSQL and an in-process mutex for SQLite safety.
 */
export async function reserveAiQuota(params: {
  organizationId: string;
  userId: string;
  action: AiActionType;
  model: string;
  neuronsUsed?: number;
}): Promise<string> {
  const dateKey = getUtcDateKey();
  const { userLimit, orgLimit, globalLimit } = getLimits();
  const isPostgres = !env.DATABASE_URL.startsWith('file:');

  return withQuotaLock(async () => {
    const txOptions = isPostgres
      ? { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      : undefined;

    const maxAttempts = isPostgres ? 5 : 1;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await prisma.$transaction(async (tx) => {
          const [globalCount, orgCount, userCount] = await Promise.all([
            tx.aiUsageLog.count({ where: { dateKey } }),
            tx.aiUsageLog.count({ where: { organizationId: params.organizationId, dateKey } }),
            tx.aiUsageLog.count({ where: { userId: params.userId, dateKey } }),
          ]);

          if (globalCount >= globalLimit) {
            throw new AppError(
              'Shared daily free-tier AI capacity reached. Please try again after 00:00 UTC.',
              503,
              'AI_GLOBAL_QUOTA_EXCEEDED'
            );
          }

          if (orgCount >= orgLimit) {
            throw new AppError(
              `Daily workspace AI quota (${orgLimit} requests/day) reached. Resets at 00:00 UTC.`,
              429,
              'AI_ORG_QUOTA_EXCEEDED'
            );
          }

          if (userCount >= userLimit) {
            throw new AppError(
              `Daily personal AI quota (${userLimit} requests/day) reached. Resets at 00:00 UTC.`,
              429,
              'AI_USER_QUOTA_EXCEEDED'
            );
          }

          const created = await tx.aiUsageLog.create({
            data: {
              organizationId: params.organizationId,
              userId: params.userId,
              action: params.action,
              model: params.model,
              neuronsUsed: params.neuronsUsed ?? 0,
              dateKey,
            },
            select: { id: true },
          });

          return created.id;
        }, txOptions);
      } catch (err) {
        const isSerializationConflict =
          err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034';
        if (isSerializationConflict && attempt < maxAttempts) {
          continue;
        }
        throw err;
      }
    }

    throw new AppError('Unable to reserve AI quota due to concurrent contention.', 503, 'AI_QUOTA_CONTENTION');
  });
}

export async function releaseAiQuotaReservation(reservationId: string): Promise<void> {
  try {
    await prisma.aiUsageLog.delete({ where: { id: reservationId } });
  } catch {
    // Ignore if already deleted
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
  const { userLimit, orgLimit, globalLimit } = getLimits();

  const [userUsed, orgUsed, globalUsed] = await Promise.all([
    prisma.aiUsageLog.count({ where: { userId, dateKey } }),
    prisma.aiUsageLog.count({ where: { organizationId, dateKey } }),
    prisma.aiUsageLog.count({ where: { dateKey } }),
  ]);

  const provider = getConfiguredAIProvider();

  return {
    userUsed,
    userLimit,
    orgUsed,
    orgLimit,
    globalUsed,
    globalLimit,
    dateKey,
    resetAtUtc: getNextUtcMidnightIso(),
    provider: provider?.providerName ?? null,
    chatModel: provider?.chatModel ?? null,
    configured: Boolean(provider),
  };
}
