import 'server-only';
import { z } from 'zod';
import { assertRole, DomainError, ForbiddenError, NotFoundError, type Actor } from '../actor';
import { audit } from '../audit';
import { invalidateUserSessions } from '../auth/session';
import { db } from '../db';

export const updateProfileInput = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.email().max(120).optional().or(z.literal('').transform(() => undefined)),
});

export async function updateProfile(actor: Actor, raw: unknown) {
  if (actor.kind !== 'USER') throw new ForbiddenError();
  const input = updateProfileInput.parse(raw);
  const before = await db.user.findUniqueOrThrow({ where: { id: actor.userId }, select: { name: true, email: true } });
  const after = await db.user.update({
    where: { id: actor.userId },
    data: { name: input.name, email: input.email ?? null },
    select: { name: true, email: true },
  });
  await audit(actor, 'user.updateProfile', 'User', actor.userId, { before, after });
  return after;
}

export const setRoleInput = z.object({ userId: z.string().min(1), role: z.enum(['CUSTOMER', 'STAFF', 'ADMIN']) });

/** ADMIN only. Revokes the target's sessions so the new role applies immediately. */
export async function setUserRole(actor: Actor, raw: unknown) {
  assertRole(actor, 'ADMIN');
  const { userId, role } = setRoleInput.parse(raw);
  if (actor.kind === 'USER' && actor.userId === userId && role !== 'ADMIN') throw new DomainError('user.cannotDemoteSelf');
  const before = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!before) throw new NotFoundError();
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { role } });
    await audit(actor, 'user.setRole', 'User', userId, { before, after: { role } }, tx);
  });
  await invalidateUserSessions(userId);
}

/** DPDP: customer asks for their account to be deleted; processed by staff in Phase 2. */
export async function requestAccountDeletion(actor: Actor, raw: unknown) {
  if (actor.kind !== 'USER') throw new ForbiddenError();
  const { reason } = z.object({ reason: z.string().trim().max(500).optional() }).parse(raw);
  const open = await db.accountDeletionRequest.findFirst({ where: { userId: actor.userId, status: { in: ['PENDING', 'IN_PROGRESS'] } } });
  if (open) return open;
  const req = await db.accountDeletionRequest.create({ data: { userId: actor.userId, reason } });
  await audit(actor, 'user.requestDeletion', 'AccountDeletionRequest', req.id, { after: req });
  return req;
}

/** Account overview: profile + any open deletion request. */
export async function getAccountSummary(actor: Actor) {
  if (actor.kind !== 'USER') throw new ForbiddenError();
  const [user, deletion] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: actor.userId }, select: { phone: true, name: true, email: true } }),
    db.accountDeletionRequest.findFirst({ where: { userId: actor.userId, status: { in: ['PENDING', 'IN_PROGRESS'] } }, orderBy: { requestedAt: 'desc' } }),
  ]);
  return { user, deletion };
}
