'use server';

import { headers } from 'next/headers';
import { toFailure, type ActionResult } from '@/server/action-result';
import { clientIp } from '@/server/auth';
import { rateLimit } from '@/server/rate-limit';
import { trackOrder, type TrackingView } from '@/server/services/shipping.service';

/** POST-only lookup (Server Action): order number + phone never appear in the URL or logs. 10 lookups / 10 min / IP. */
export async function trackAction(orderNumber: string, phone: string): Promise<ActionResult<TrackingView>> {
  try {
    const ip = clientIp(await headers()) ?? 'unknown';
    if (!(await rateLimit(`track:ip:${ip}`, 10, 600))) return { ok: false, error: 'rateLimited' };
    return { ok: true, data: await trackOrder({ orderNumber, phone }) };
  } catch (e) {
    return toFailure(e, 'track');
  }
}
