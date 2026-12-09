import 'server-only';
import { z } from 'zod';
import { db } from '../db';
import { DomainError, ForbiddenError, NotFoundError, type Actor } from '../actor';
import { audit } from '../audit';
import { getSettings } from '../settings';

/**
 * Subscribe-and-save. Fully modelled (create / pause / resume / skip / cancel), but every call is refused while
 * `features.subscriptions` is false — the owner has not chosen how scheduled orders are paid (PLAN Questions 8).
 * The scheduled-order job is intentionally NOT built until that decision exists.
 */
async function requireEnabled() {
  const { features } = await getSettings('features');
  if (!features.subscriptions) throw new DomainError('subscription.disabled');
}

function userId(actor: Actor) {
  if (actor.kind !== 'USER') throw new ForbiddenError();
  return actor.userId;
}

async function own(actor: Actor, id: string) {
  const sub = await db.subscription.findFirst({ where: { id, userId: userId(actor) } });
  if (!sub) throw new NotFoundError('subscription');
  return sub;
}

export const createSubscriptionInput = z.object({
  variantId: z.string().min(1),
  qty: z.number().int().min(1).max(10),
  intervalDays: z.number().int().positive(),
  addressId: z.string().min(1),
});

export async function createSubscription(actor: Actor, raw: unknown, now = new Date()) {
  await requireEnabled();
  const uid = userId(actor);
  const input = createSubscriptionInput.parse(raw);
  const { subscription } = await getSettings('subscription');
  if (!subscription.intervalsDays.includes(input.intervalDays)) throw new DomainError('subscription.badInterval');
  const [variant, address] = await Promise.all([
    db.variant.findFirst({ where: { id: input.variantId, isActive: true, deletedAt: null, product: { status: 'ACTIVE', deletedAt: null } } }),
    db.address.findFirst({ where: { id: input.addressId, userId: uid } }),
  ]);
  if (!variant) throw new DomainError('cart.unavailable');
  if (!address) throw new NotFoundError('address');
  const sub = await db.subscription.create({
    data: { userId: uid, variantId: variant.id, qty: input.qty, intervalDays: input.intervalDays, addressId: address.id, nextRunAt: new Date(now.getTime() + input.intervalDays * 86_400_000) },
  });
  await audit(actor, 'subscription.create', 'Subscription', sub.id, { after: input });
  return sub;
}

export async function listSubscriptions(actor: Actor) {
  return db.subscription.findMany({
    where: { userId: userId(actor), status: { not: 'CANCELLED' } },
    include: { variant: { select: { label: true, pricePaise: true, product: { select: { nameEn: true, nameHi: true, slug: true } } } }, address: { select: { city: true, pincode: true } } },
    orderBy: { createdAt: 'desc' },
  });
}

export const subscriptionAction = z.object({ id: z.string().min(1), action: z.enum(['pause', 'resume', 'skip', 'cancel']) });

/** Pause / resume / skip next delivery / cancel. Cancelled subscriptions cannot be changed. */
export async function updateSubscription(actor: Actor, raw: unknown, now = new Date()) {
  await requireEnabled();
  const { id, action } = subscriptionAction.parse(raw);
  const sub = await own(actor, id);
  if (sub.status === 'CANCELLED') throw new DomainError('subscription.cancelled');
  const day = 86_400_000;
  const data =
    action === 'pause' ? { status: 'PAUSED' as const }
    : action === 'resume' ? { status: 'ACTIVE' as const, nextRunAt: sub.nextRunAt < now ? new Date(now.getTime() + sub.intervalDays * day) : sub.nextRunAt }
    : action === 'skip' ? { nextRunAt: new Date(sub.nextRunAt.getTime() + sub.intervalDays * day) }
    : { status: 'CANCELLED' as const };
  if (action === 'pause' && sub.status === 'PAUSED') return sub;
  const updated = await db.subscription.update({ where: { id }, data });
  await audit(actor, `subscription.${action}`, 'Subscription', id, { before: { status: sub.status, nextRunAt: sub.nextRunAt }, after: data });
  return updated;
}
