import 'server-only';
import { db } from '../db';
import { DomainError } from '../actor';
import { rateLimit } from '../rate-limit';
import { getOtpProvider } from '../providers/otp';
import { hmac, safeEqualHex, sixDigitCode } from './crypto';

export const OTP_TTL_MS = 5 * 60_000;
export const OTP_MAX_PER_HOUR = 5;
export const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_PER_IP_PER_HOUR = 30;

const codeHash = (phone: string, code: string) => hmac(`${phone}:${code}`);

/** Sends a 6-digit OTP. Max 5 per phone per hour; codes expire after 5 minutes. */
export async function requestOtp(phoneE164: string, ip?: string, now = new Date()): Promise<{ expiresAt: Date }> {
  const sentLastHour = await db.otpRequest.count({
    where: { phone: phoneE164, createdAt: { gt: new Date(now.getTime() - 3600_000) } },
  });
  if (sentLastHour >= OTP_MAX_PER_HOUR) throw new DomainError('otp.tooMany');
  if (ip && !(await rateLimit(`otp:ip:${ip}`, OTP_MAX_PER_IP_PER_HOUR, 3600, now))) {
    throw new DomainError('otp.tooMany');
  }

  const code = sixDigitCode();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
  await db.otpRequest.create({ data: { phone: phoneE164, codeHash: codeHash(phoneE164, code), expiresAt, ip } });
  await getOtpProvider().send(phoneE164, code);
  return { expiresAt };
}

/**
 * Verifies the latest live OTP for the phone. Wrong codes count towards a 5-attempt cap.
 * On success, consumes the OTP and returns the (created-if-new) user id.
 */
export async function verifyOtp(phoneE164: string, code: string, now = new Date()): Promise<{ userId: string; isNew: boolean }> {
  if (!/^\d{6}$/.test(code)) throw new DomainError('otp.invalid');
  const otp = await db.otpRequest.findFirst({
    where: { phone: phoneE164, consumedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: 'desc' },
  });
  if (!otp) throw new DomainError('otp.expired');
  if (otp.attempts >= OTP_MAX_ATTEMPTS) throw new DomainError('otp.tooManyAttempts');

  if (!safeEqualHex(otp.codeHash, codeHash(phoneE164, code))) {
    await db.otpRequest.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    throw new DomainError('otp.invalid');
  }

  // Consume atomically so a code cannot be used twice in parallel requests.
  const consumed = await db.otpRequest.updateMany({
    where: { id: otp.id, consumedAt: null },
    data: { consumedAt: now },
  });
  if (consumed.count !== 1) throw new DomainError('otp.expired');

  const existing = await db.user.findUnique({ where: { phone: phoneE164 } });
  if (existing?.deletedAt) throw new DomainError('auth.accountDeleted');
  if (existing) return { userId: existing.id, isNew: false };
  const user = await db.user.create({ data: { phone: phoneE164 } });
  return { userId: user.id, isNew: true };
}
