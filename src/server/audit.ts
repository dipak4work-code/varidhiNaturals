import 'server-only';
import type { Actor } from './actor';
import { db, type Tx } from './db';
import type { Prisma } from '@/generated/prisma/client';

const toJson = (v: unknown): Prisma.InputJsonValue | undefined =>
  v === undefined || v === null ? undefined : (JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue);

/**
 * Record a data change. Every service function that mutates data calls this,
 * inside the same transaction when one is open.
 */
export async function audit(
  actor: Actor,
  action: string,
  entity: string,
  entityId: string,
  change: { before?: unknown; after?: unknown } = {},
  tx: Tx = db,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorId: actor.kind === 'USER' ? actor.userId : null,
      actorType: actor.kind === 'USER' || actor.kind === 'GUEST' ? 'USER' : actor.kind,
      action,
      entity,
      entityId,
      before: toJson(change.before),
      after: toJson(change.after),
    },
  });
}
