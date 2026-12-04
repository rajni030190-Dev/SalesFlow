import { ScheduledJobDefinition } from './jobRunner';

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export const maintenanceJobs: ScheduledJobDefinition[] = [
  {
    name: 'cleanup-expired-refresh-tokens',
    intervalMs: SIX_HOURS_MS,
    maxRetries: 2,
    retryDelayMs: 1000,
    handler: async (tx) => {
      const now = new Date();
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const result = await tx.refreshToken.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: now } },
            { isRevoked: true, createdAt: { lt: sevenDaysAgo } },
          ],
        },
      });
      return { deletedTokens: result.count };
    },
  },
  {
    name: 'cleanup-expired-invitations',
    intervalMs: TWENTY_FOUR_HOURS_MS,
    maxRetries: 2,
    retryDelayMs: 1000,
    handler: async (tx) => {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const result = await tx.userInvitation.deleteMany({
        where: {
          acceptedAt: null,
          expiresAt: { lt: thirtyDaysAgo },
        },
      });
      return { deletedInvitations: result.count };
    },
  },
  {
    name: 'prune-old-ai-usage-logs',
    intervalMs: TWENTY_FOUR_HOURS_MS,
    maxRetries: 2,
    retryDelayMs: 1000,
    handler: async (tx) => {
      const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      const result = await tx.aiUsageLog.deleteMany({
        where: {
          createdAt: { lt: ninetyDaysAgo },
        },
      });
      return { prunedLogs: result.count };
    },
  },
];
