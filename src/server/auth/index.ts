import 'server-only';
import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import type { Actor, Role } from '../actor';
import { hasRole } from '../actor';
import { createSession, invalidateSession, SESSION_COOKIE, validateSessionToken, type SessionUser } from './session';

const cookieOptions = (expires: Date) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  expires,
});

/** Current user for this request (memoised). Server Components cannot set cookies, so renewal is best-effort. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const result = await validateSessionToken(token);
  if (!result) return null;
  if (result.renewed) {
    try {
      store.set(SESSION_COOKIE, token, cookieOptions(result.expiresAt));
    } catch {
      // Called from a Server Component render; the cookie is refreshed on the next action/route call.
    }
  }
  return result.user;
});

export async function getActor(): Promise<Actor> {
  const user = await getCurrentUser();
  return user ? { kind: 'USER', userId: user.id, role: user.role } : { kind: 'GUEST' };
}

/** For pages/actions that need a signed-in customer. */
export async function requireUser(redirectTo = '/login'): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(redirectTo);
  return user;
}

/**
 * For staff/admin areas: anyone without the role gets a plain 404 (we do not reveal that /admin exists).
 * Services re-check roles with assertRole(); this is the page-level gate.
 */
export async function requireRole(min: Role): Promise<SessionUser & { actor: Actor }> {
  const user = await getCurrentUser();
  if (!user) notFound();
  const actor: Actor = { kind: 'USER', userId: user.id, role: user.role };
  if (!hasRole(actor, min)) notFound();
  return { ...user, actor };
}

/** Call from a Server Action / Route Handler after OTP verification. */
export async function startSession(userId: string): Promise<void> {
  const h = await headers();
  const { token, expiresAt } = await createSession(userId, {
    userAgent: h.get('user-agent') ?? undefined,
    ip: clientIp(h),
  });
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(expiresAt));
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await invalidateSession(token);
  store.delete(SESSION_COOKIE);
}

export function clientIp(h: Headers): string | undefined {
  // The first X-Forwarded-For entry is client-controlled, so never trust it for rate limits.
  // Vercel sets x-real-ip itself; the Caddy config (deploy/Caddyfile) does the same. Otherwise use the hop
  // appended by our own proxy (the last X-Forwarded-For entry).
  const real = h.get('x-real-ip')?.trim();
  if (real) return real;
  const hops = h.get('x-forwarded-for')?.split(',').map((s) => s.trim()).filter(Boolean);
  return hops?.at(-1) || undefined;
}
