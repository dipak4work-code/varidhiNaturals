import 'server-only';
import { db } from './db';

/**
 * Fixed-window rate limiter backed by Postgres (no Redis needed on Vercel).
 * Returns true when the call is allowed. Keys look like "otp:send:+9198...", "coupon:ip:1.2.3.4".
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number, now = new Date()): Promise<boolean> {
  const windowMs = windowSeconds * 1000;
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const row = await db.rateLimitHit.upsert({
    where: { key_windowStart: { key, windowStart } },
    create: { key, windowStart, count: 1 },
    update: { count: { increment: 1 } },
  });
  return row.count <= limit;
}

/** Housekeeping, called by the cron worker. */
export async function purgeOldRateLimits(olderThanHours = 48): Promise<number> {
  const { count } = await db.rateLimitHit.deleteMany({
    where: { windowStart: { lt: new Date(Date.now() - olderThanHours * 3600_000) } },
  });
  return count;
}
