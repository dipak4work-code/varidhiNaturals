import 'server-only';
import { db, type Tx } from '../db';
import type { Prisma } from '@/generated/prisma/client';

/**
 * Queue a background job (WhatsApp/email sends, alerts). The M5 cron worker runs them with retries.
 * `dedupeKey` makes enqueueing idempotent: a second call with the same key is a no-op.
 */
export async function enqueueJob(
  type: string,
  payload: Record<string, unknown>,
  opts: { dedupeKey?: string; runAt?: Date } = {},
  tx: Tx = db,
): Promise<void> {
  if (opts.dedupeKey) {
    const exists = await tx.job.findUnique({ where: { dedupeKey: opts.dedupeKey }, select: { id: true } });
    if (exists) return;
  }
  await tx.job.create({
    data: { type, payload: payload as Prisma.InputJsonValue, dedupeKey: opts.dedupeKey, runAt: opts.runAt },
  });
}
