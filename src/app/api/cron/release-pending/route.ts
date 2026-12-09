import type { Actor } from '@/server/actor';
import { isCronAuthorized } from '@/server/cron-auth';
import { cancelExpiredPendingOrders } from '@/server/services/order.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Vercel Cron / external pinger: cancel unpaid prepaid orders past the payment window and release their stock. */
export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return new Response('Unauthorized', { status: 401 });
  const cancelled = await cancelExpiredPendingOrders({ kind: 'SYSTEM', job: 'release-pending' } satisfies Actor);
  return Response.json({ cancelled });
}
