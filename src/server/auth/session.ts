import 'server-only';
import { db } from '../db';
import { newToken, sha256 } from './crypto';
import type { Role } from '../actor';

export const SESSION_COOKIE = 'vn_session';
const SESSION_DAYS = 30;
const RENEW_WITHIN_DAYS = 15;
const DAY = 86_400_000;

export interface SessionUser {
  id: string;
  phone: string;
  name: string | null;
  email: string | null;
  role: Role;
}

/** Creates a session and returns the raw token (only ever sent to the browser in an httpOnly cookie). */
export async function createSession(userId: string, meta: { userAgent?: string; ip?: string } = {}) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
  await db.session.create({ data: { id: sha256(token), userId, expiresAt, userAgent: meta.userAgent, ip: meta.ip } });
  return { token, expiresAt };
}

/** Validates a token; slides expiry when past half-life. Returns null for missing/expired/deleted users. */
export async function validateSessionToken(
  token: string,
): Promise<{ user: SessionUser; expiresAt: Date; renewed: boolean } | null> {
  const id = sha256(token);
  const session = await db.session.findUnique({ where: { id }, include: { user: true } });
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now() || session.user.deletedAt) {
    await db.session.delete({ where: { id } }).catch(() => undefined);
    return null;
  }
  let expiresAt = session.expiresAt;
  let renewed = false;
  if (expiresAt.getTime() - Date.now() < RENEW_WITHIN_DAYS * DAY) {
    expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
    await db.session.update({ where: { id }, data: { expiresAt } });
    renewed = true;
  }
  const { id: userId, phone, name, email, role } = session.user;
  return { user: { id: userId, phone, name, email, role }, expiresAt, renewed };
}

export async function invalidateSession(token: string): Promise<void> {
  await db.session.deleteMany({ where: { id: sha256(token) } });
}

/** Called on role change or account deletion. */
export async function invalidateUserSessions(userId: string): Promise<void> {
  await db.session.deleteMany({ where: { userId } });
}
