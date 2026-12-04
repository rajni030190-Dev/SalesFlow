import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { env } from '../config/env';
import { logger } from '../utils/logger';

export interface ScheduledJobDefinition {
  name: string;
  intervalMs: number;
  maxRetries?: number;
  retryDelayMs?: number;
  handler: (tx: Prisma.TransactionClient) => Promise<Record<string, unknown> | void>;
}

export interface JobRunResult {
  name: string;
  status: 'completed' | 'skipped_locked' | 'failed';
  attempts: number;
  durationMs: number;
  summary?: Record<string, unknown>;
  error?: string;
}

const inFlightJobs = new Set<string>();
const activeTimers: NodeJS.Timeout[] = [];

function hashJobKey(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return hash;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Executes a single background job with:
 * - In-process overlap guard
 * - PostgreSQL transaction-scoped advisory lock (pg_try_advisory_xact_lock) for multi-instance safety
 * - Bounded retries with exponential backoff
 * - Structured logging without blocking API requests
 */
export async function runJobWithGuard(job: ScheduledJobDefinition): Promise<JobRunResult> {
  const startNs = process.hrtime.bigint();
  const maxRetries = Math.max(0, Math.min(job.maxRetries ?? 2, 5));
  const baseRetryDelayMs = Math.max(50, Math.min(job.retryDelayMs ?? 1000, 10000));
  const isPostgres = !env.DATABASE_URL.startsWith('file:');

  if (inFlightJobs.has(job.name)) {
    logger.warn(`Background job skipped: already running in this instance`, { jobName: job.name });
    return {
      name: job.name,
      status: 'skipped_locked',
      attempts: 0,
      durationMs: 0,
    };
  }

  inFlightJobs.add(job.name);
  let attempts = 0;
  let lastError: unknown;

  try {
    while (attempts <= maxRetries) {
      attempts += 1;
      try {
        let skippedByAdvisoryLock = false;
        let summary: Record<string, unknown> | undefined;

        await prisma.$transaction(async (tx) => {
          if (isPostgres) {
            const lockKey = hashJobKey(`salesflow:job:${job.name}`);
            const rows = await tx.$queryRawUnsafe<Array<{ locked: boolean }>>(
              'SELECT pg_try_advisory_xact_lock($1) AS locked',
              lockKey
            );
            if (!rows?.[0]?.locked) {
              skippedByAdvisoryLock = true;
              return;
            }
          }

          const result = await job.handler(tx);
          if (result && typeof result === 'object') {
            summary = result;
          }
        });

        const durationMs = Math.round((Number(process.hrtime.bigint() - startNs) / 1_000_000) * 100) / 100;

        if (skippedByAdvisoryLock) {
          logger.info(`Background job skipped: advisory lock held by another instance`, {
            jobName: job.name,
            durationMs,
          });
          return {
            name: job.name,
            status: 'skipped_locked',
            attempts,
            durationMs,
          };
        }

        logger.info(`Background job completed`, {
          jobName: job.name,
          attempts,
          durationMs,
          ...(summary ? { summary } : {}),
        });

        return {
          name: job.name,
          status: 'completed',
          attempts,
          durationMs,
          summary,
        };
      } catch (err) {
        lastError = err;
        logger.error(`Background job attempt ${attempts}/${maxRetries + 1} failed`, err, {
          jobName: job.name,
          attempt: attempts,
          maxAttempts: maxRetries + 1,
        });

        if (attempts <= maxRetries) {
          await sleep(baseRetryDelayMs * Math.pow(2, attempts - 1));
        }
      }
    }

    const durationMs = Math.round((Number(process.hrtime.bigint() - startNs) / 1_000_000) * 100) / 100;
    return {
      name: job.name,
      status: 'failed',
      attempts,
      durationMs,
      error: lastError instanceof Error ? lastError.message : String(lastError),
    };
  } finally {
    inFlightJobs.delete(job.name);
  }
}

export function scheduleBackgroundJobs(jobs: ScheduledJobDefinition[], initialDelayMs = 15000): void {
  stopBackgroundJobs();

  for (const job of jobs) {
    const initialTimer = setTimeout(() => {
      void runJobWithGuard(job);
    }, initialDelayMs);
    initialTimer.unref();
    activeTimers.push(initialTimer);

    const intervalTimer = setInterval(() => {
      void runJobWithGuard(job);
    }, job.intervalMs);
    intervalTimer.unref();
    activeTimers.push(intervalTimer);
  }

  logger.info(`Scheduled ${jobs.length} background maintenance jobs`, {
    jobs: jobs.map((j) => ({ name: j.name, intervalMs: j.intervalMs })),
  });
}

export function stopBackgroundJobs(): void {
  while (activeTimers.length > 0) {
    const timer = activeTimers.pop();
    if (timer) {
      clearTimeout(timer);
      clearInterval(timer);
    }
  }
}
