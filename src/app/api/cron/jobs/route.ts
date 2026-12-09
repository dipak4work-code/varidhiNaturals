import type { Actor } from '@/server/actor';
import { isCronAuthorized } from '@/server/cron-auth';
import { JOB_HANDLERS } from '@/server/jobs/handlers';
import { runDueJobs } from '@/server/jobs/runner';
import { purgeOldRateLimits } from '@/server/rate-limit';
import { scanAbandonedCarts } from '@/server/services/cart.service';
import { cancelExpiredPendingOrders } from '@/server/services/order.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * One housekeeping tick (call every 5 minutes): expire unpaid orders, queue abandoned-cart reminders,
 * then run due jobs (shipments, WhatsApp/email, Meta CAPI). Each step is idempotent.
 */
export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return new Response('Unauthorized', { status: 401 });
  const cancelled = await cancelExpiredPendingOrders({ kind: 'SYSTEM', job: 'cron' } satisfies Actor);
  const abandoned = await scanAbandonedCarts();
  const purged = await purgeOldRateLimits();
  const jobs = await runDueJobs(JOB_HANDLERS, { limit: 20 });
  return Response.json({ cancelled, abandoned, purged, jobs });
}
