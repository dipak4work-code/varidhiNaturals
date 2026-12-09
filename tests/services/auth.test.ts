import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import { requestOtp, verifyOtp, OTP_MAX_ATTEMPTS, OTP_MAX_PER_HOUR } from '@/server/auth/otp';
import { createSession, invalidateSession, invalidateUserSessions, validateSessionToken } from '@/server/auth/session';
import { setOtpProvider } from '@/server/providers/otp';
import { sendLoginOtp, verifyLoginOtp } from '@/server/services/auth.service';
import { resetDb } from './helpers';

const sent: Array<{ phone: string; code: string }> = [];
setOtpProvider({ name: 'test', send: async (phone, code) => void sent.push({ phone, code }) });
const PHONE = '+919812345678';
const lastCode = () => sent.at(-1)!.code;

beforeEach(async () => {
  await resetDb();
  sent.length = 0;
});
afterAll(() => db.$disconnect());

describe('OTP', () => {
  it('sends a 6-digit code and creates the user on first verify', async () => {
    await requestOtp(PHONE);
    expect(lastCode()).toMatch(/^\d{6}$/);
    const otpRow = await db.otpRequest.findFirstOrThrow();
    expect(otpRow.codeHash).not.toContain(lastCode()); // never stored in plain text

    const first = await verifyOtp(PHONE, lastCode());
    expect(first.isNew).toBe(true);
    await requestOtp(PHONE);
    const second = await verifyOtp(PHONE, lastCode());
    expect(second).toEqual({ userId: first.userId, isNew: false });
  });

  it('a code cannot be reused', async () => {
    await requestOtp(PHONE);
    const code = lastCode();
    await verifyOtp(PHONE, code);
    await expect(verifyOtp(PHONE, code)).rejects.toMatchObject({ code: 'otp.expired' });
  });

  it('expires after 5 minutes', async () => {
    const t0 = new Date();
    await requestOtp(PHONE, undefined, t0);
    await expect(verifyOtp(PHONE, lastCode(), new Date(t0.getTime() + 5 * 60_000 + 1))).rejects.toMatchObject({ code: 'otp.expired' });
  });

  it('limits sends to 5 per phone per hour', async () => {
    for (let i = 0; i < OTP_MAX_PER_HOUR; i++) await requestOtp(PHONE);
    await expect(requestOtp(PHONE)).rejects.toMatchObject({ code: 'otp.tooMany' });
    await expect(requestOtp('+919812345679')).resolves.toBeDefined(); // other phones unaffected
  });

  it('locks after 5 wrong attempts', async () => {
    await requestOtp(PHONE);
    const wrong = lastCode() === '000000' ? '111111' : '000000';
    for (let i = 0; i < OTP_MAX_ATTEMPTS; i++) await expect(verifyOtp(PHONE, wrong)).rejects.toMatchObject({ code: 'otp.invalid' });
    await expect(verifyOtp(PHONE, lastCode())).rejects.toMatchObject({ code: 'otp.tooManyAttempts' });
  });

  it('service normalises phone input and audits registration', async () => {
    const { phone } = await sendLoginOtp({ phone: '98123 45678' });
    expect(phone).toBe(PHONE);
    const { userId } = await verifyLoginOtp({ phone: '+91 98123 45678', code: lastCode() });
    expect(await db.auditLog.count({ where: { action: 'user.register', entityId: userId } })).toBe(1);
    await expect(sendLoginOtp({ phone: '12345' })).rejects.toMatchObject({ code: 'phone.invalid' });
  });
});

describe('sessions', () => {
  it('stores only a hash and validates the raw token', async () => {
    const user = await db.user.create({ data: { phone: PHONE } });
    const { token } = await createSession(user.id);
    expect(await db.session.findUnique({ where: { id: token } })).toBeNull();
    const v = await validateSessionToken(token);
    expect(v?.user).toMatchObject({ id: user.id, role: 'CUSTOMER' });
    expect(await validateSessionToken('not-a-token')).toBeNull();
  });

  it('logout and role-change revoke sessions', async () => {
    const user = await db.user.create({ data: { phone: PHONE } });
    const a = await createSession(user.id);
    const b = await createSession(user.id);
    await invalidateSession(a.token);
    expect(await validateSessionToken(a.token)).toBeNull();
    expect(await validateSessionToken(b.token)).not.toBeNull();
    await invalidateUserSessions(user.id);
    expect(await validateSessionToken(b.token)).toBeNull();
  });

  it('expired sessions are rejected and deleted', async () => {
    const user = await db.user.create({ data: { phone: PHONE } });
    const { token } = await createSession(user.id);
    await db.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await validateSessionToken(token)).toBeNull();
    expect(await db.session.count()).toBe(0);
  });
});
