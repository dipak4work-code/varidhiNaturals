import 'server-only';
import { db } from '../db';

export type JobHandler = (payload: Record<string, unknown>, job: { id: string; attempts: number }) => Promise<void>;

interface ClaimedJob {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  attempts: number;
  maxAttempts: number;
}

const STALE_LOCK_MINUTES = 10;

/**
 * Run due jobs of the given types. Rows are claimed with FOR UPDATE SKIP LOCKED, so overlapping cron calls
 * (Vercel Cron, an external pinger, the VPS worker) never run the same job twice. Failures retry with
 * exponential backoff (1, 2, 4, 8… minutes, capped at 6 h) until maxAttempts, then the job is FAILED.
 * Jobs whose type has no handler yet are left untouched (e.g. M5 messaging jobs queued in M3/M4).
 */
export async function runDueJobs(handlers: Record<string, JobHandler>, opts: { limit?: number; now?: Date } = {}) {
  const types = Object.keys(handlers);
  if (!types.length) return { ran: 0, failed: 0 };
  const now = opts.now ?? new Date();
  const staleBefore = new Date(now.getTime() - STALE_LOCK_MINUTES * 60_000);
  const jobs = await db.$queryRaw<ClaimedJob[]>`
    UPDATE jobs SET status = 'RUNNING', "lockedAt" = ${now}, attempts = attempts + 1, "updatedAt" = ${now}
    WHERE id IN (
      SELECT id FROM jobs
      WHERE type = ANY(${types}) AND "runAt" <= ${now}
        AND (status = 'PENDING' OR (status = 'RUNNING' AND "lockedAt" < ${staleBefore}))
      ORDER BY "runAt" ASC
      LIMIT ${opts.limit ?? 20}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, type, payload, attempts, "maxAttempts"`;

  let failed = 0;
  for (const job of jobs) {
    try {
      await handlers[job.type]!(job.payload, job);
      await db.job.update({ where: { id: job.id }, data: { status: 'DONE', lockedAt: null, lastError: null } });
    } catch (e) {
      failed++;
      const final = job.attempts >= job.maxAttempts;
      const delayMin = Math.min(360, 2 ** (job.attempts - 1));
      await db.job.update({
        where: { id: job.id },
        data: {
          status: final ? 'FAILED' : 'PENDING',
          lockedAt: null,
          lastError: String(e instanceof Error ? e.message : e).slice(0, 2000),
          runAt: final ? undefined : new Date(now.getTime() + delayMin * 60_000),
        },
      });
      console.error(`[job] ${job.type} ${job.id} attempt ${job.attempts} failed${final ? ' (final)' : ''}`, e);
    }
  }
  return { ran: jobs.length, failed };
}
