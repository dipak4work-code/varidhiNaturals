'use server';

import { headers } from 'next/headers';
import { DomainError } from '@/server/actor';
import { clientIp } from '@/server/auth';
import { rateLimit } from '@/server/rate-limit';
import { checkPincode, type PincodeCheck } from '@/server/services/delivery.service';

export async function checkPincodeAction(pincode: string): Promise<{ ok: true; data: PincodeCheck } | { ok: false; error: string }> {
  try {
    const ip = clientIp(await headers()) ?? 'unknown';
    if (!(await rateLimit(`pincode:ip:${ip}`, 30, 60))) return { ok: false, error: 'rateLimited' };
    return { ok: true, data: await checkPincode({ pincode }) };
  } catch (e) {
    if (e instanceof DomainError) return { ok: false, error: e.code };
    console.error('[pincode]', e);
    return { ok: false, error: 'generic' };
  }
}
