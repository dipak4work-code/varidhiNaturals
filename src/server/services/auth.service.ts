import 'server-only';
import { z } from 'zod';
import { normalizeIndianMobile } from '@/lib/india';
import { DomainError } from '../actor';
import { audit } from '../audit';
import { requestOtp, verifyOtp } from '../auth/otp';

const phoneInput = z.string().transform((v, ctx) => {
  const p = normalizeIndianMobile(v);
  if (!p) {
    ctx.addIssue({ code: 'custom', message: 'phone.invalid' });
    return z.NEVER;
  }
  return p;
});

export const sendOtpInput = z.object({ phone: phoneInput });
export const verifyOtpInput = z.object({ phone: phoneInput, code: z.string().trim().regex(/^\d{6}$/, 'otp.invalid') });

export async function sendLoginOtp(raw: unknown, ip?: string) {
  const parsed = sendOtpInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('phone.invalid');
  const { expiresAt } = await requestOtp(parsed.data.phone, ip);
  return { phone: parsed.data.phone, expiresAt };
}

/** Verifies the OTP and returns the user id. The caller (action/route) starts the cookie session. */
export async function verifyLoginOtp(raw: unknown) {
  const parsed = verifyOtpInput.safeParse(raw);
  if (!parsed.success) throw new DomainError(parsed.error.issues[0]?.message ?? 'otp.invalid');
  const { userId, isNew } = await verifyOtp(parsed.data.phone, parsed.data.code);
  if (isNew) await audit({ kind: 'USER', userId, role: 'CUSTOMER' }, 'user.register', 'User', userId, { after: { phone: parsed.data.phone } });
  return { userId, isNew };
}
