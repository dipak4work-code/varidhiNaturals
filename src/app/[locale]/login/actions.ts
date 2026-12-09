'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { localePath } from '@/lib/seo/urls';
import { DomainError } from '@/server/actor';
import { clientIp, endSession, startSession } from '@/server/auth';
import { sendLoginOtp, verifyLoginOtp } from '@/server/services/auth.service';
import { mergeGuestCart } from '@/server/services/cart.service';
import { linkGuestOrdersToUser } from '@/server/services/order.service';
import { rateLimit } from '@/server/rate-limit';
import { clearGuestToken, getGuestToken } from '@/server/web-cookies';

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const fail = (e: unknown): { ok: false; error: string } => {
  if (e instanceof DomainError) return { ok: false, error: e.code };
  console.error('[login]', e);
  return { ok: false, error: 'generic' };
};

/** Server Actions get Next's built-in Origin/Host CSRF check. */
export async function sendOtpAction(phone: string): Promise<ActionResult<{ phone: string }>> {
  try {
    const res = await sendLoginOtp({ phone }, clientIp(await headers()));
    return { ok: true, data: { phone: res.phone } };
  } catch (e) {
    return fail(e);
  }
}

export async function verifyOtpAction(phone: string, code: string): Promise<ActionResult> {
  try {
    // Per-OTP attempts are capped in the service; this caps guessing across many phones from one IP.
    const ip = clientIp(await headers()) ?? 'unknown';
    if (!(await rateLimit(`otp:verify:ip:${ip}`, 30, 600))) return { ok: false, error: 'otp.tooManyAttempts' };
    const { userId } = await verifyLoginOtp({ phone, code });
    await startSession(userId);
    await linkGuestOrdersToUser(userId);
    const guestToken = await getGuestToken();
    if (guestToken) {
      await mergeGuestCart(userId, guestToken);
      await clearGuestToken();
    }
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** <form action={logoutAction}> with a hidden `locale` field. */
export async function logoutAction(formData: FormData): Promise<void> {
  await endSession();
  const raw = formData.get('locale');
  const locale = routing.locales.find((l) => l === raw) ?? routing.defaultLocale;
  redirect(localePath(locale, '/'));
}
