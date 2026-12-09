import 'server-only';
import { z } from 'zod';
import { db, type Tx } from '../db';
import { assertRole, DomainError, NotFoundError, type Actor } from '../actor';
import { audit } from '../audit';
import { canTransition, confirmationBlocker, ORDER_STATUSES, type OrderStatusValue } from '../rules/order-status';
import { getSettings } from '../settings';
import { issueInvoice } from './invoice.service';
import { enqueueJob } from './job-queue';
import { canViewOrder, type OrderAccess } from './order-access';
import type { Prisma } from '@/generated/prisma/client';

export { canViewOrder, type OrderAccess };

const actorId = (a: Actor) => (a.kind === 'USER' ? a.userId : null);

/** Put reserved stock back (once). Called when an order is cancelled. */
async function releaseStock(tx: Tx, orderId: string) {
  const claimed = await tx.order.updateMany({ where: { id: orderId, stockReleasedAt: null }, data: { stockReleasedAt: new Date() } });
  if (claimed.count === 0) return;
  const items = await tx.orderItem.findMany({ where: { orderId, variantId: { not: null } }, select: { variantId: true, qty: true } });
  const byVariant = new Map<string, number>();
  for (const i of items) byVariant.set(i.variantId!, (byVariant.get(i.variantId!) ?? 0) + i.qty);
  for (const [id, qty] of byVariant) await tx.variant.update({ where: { id }, data: { stock: { increment: qty } } });
}

/**
 * The ONE place order status changes. Enforces the transition map, COD confirmation, side effects
 * (invoice on PLACED, stock release on CANCELLED, notification jobs) and writes the timeline + audit log.
 * Runs inside the caller's transaction.
 */
export async function applyTransition(
  tx: Tx,
  actor: Actor,
  orderId: string,
  to: OrderStatusValue,
  opts: { note?: string; overrideCodConfirmation?: boolean } = {},
) {
  const order = await tx.order.findUnique({ where: { id: orderId } });
  if (!order) throw new NotFoundError('order');
  const from = order.status as OrderStatusValue;
  if (!canTransition(from, to)) throw new DomainError('order.badTransition', { from, to });
  if (to === 'CONFIRMED' && confirmationBlocker(order) && !opts.overrideCodConfirmation) {
    throw new DomainError('order.codNotConfirmed');
  }

  // Compare-and-set on the status so two concurrent transitions cannot both win.
  const res = await tx.order.updateMany({ where: { id: orderId, status: from }, data: { status: to } });
  if (res.count === 0) throw new DomainError('order.concurrentUpdate');

  await tx.orderStatusEvent.create({ data: { orderId, from, to, actorId: actorId(actor), note: opts.note } });
  await audit(actor, `order.status.${to}`, 'Order', orderId, { before: { status: from }, after: { status: to, note: opts.note } }, tx);

  if (to === 'PLACED') {
    await issueInvoice(tx, orderId);
    if (order.cartId) await tx.cart.updateMany({ where: { id: order.cartId, convertedAt: null }, data: { convertedAt: new Date() } });
    await enqueueJob('order.placed', { orderId }, { dedupeKey: `order.placed:${orderId}` }, tx);
    if (order.adConsent) await enqueueJob('meta.purchase', { orderId }, { dedupeKey: `meta.purchase:${orderId}` }, tx);
  }
  if (to === 'SHIPPED') await enqueueJob('order.shipped', { orderId }, { dedupeKey: `order.shipped:${orderId}` }, tx);
  if (to === 'CONFIRMED') {
    const { shipping } = await getSettings('shipping');
    if (shipping.autoCreateShipment) await enqueueJob('shipment.create', { orderId }, { dedupeKey: `shipment.create:${orderId}` }, tx);
  }
  if (to === 'DELIVERED') {
    const day = 86_400_000;
    await enqueueJob('order.delivered', { orderId }, { dedupeKey: `order.delivered:${orderId}` }, tx);
    await enqueueJob('review.request', { orderId }, { dedupeKey: `review.request:${orderId}`, runAt: new Date(Date.now() + 7 * day) }, tx);
    await enqueueJob('reorder.reminder', { orderId }, { dedupeKey: `reorder.reminder:${orderId}`, runAt: new Date(Date.now() + 25 * day) }, tx);
  }
  if (to === 'CANCELLED') {
    await releaseStock(tx, orderId);
    await enqueueJob('order.cancelled', { orderId }, { dedupeKey: `order.cancelled:${orderId}` }, tx);
  }
  return { from, to };
}

export const transitionInput = z.object({
  orderId: z.string().min(1),
  to: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(500).optional(),
  overrideCodConfirmation: z.boolean().optional(),
});

/** Staff/admin status change (Phase 2 admin panel). Overriding COD confirmation requires a note. */
export async function transitionOrder(actor: Actor, raw: unknown) {
  assertRole(actor, 'STAFF');
  const input = transitionInput.parse(raw);
  if (input.overrideCodConfirmation && !input.note) throw new DomainError('order.overrideNeedsNote');
  return db.$transaction((tx) => applyTransition(tx, actor, input.orderId, input.to, input));
}

/**
 * Cron: cancel prepaid orders still unpaid after `checkout.pendingPaymentMinutes`, releasing their stock.
 * A payment that arrives later is recorded and flagged for refund (see payment.service markPaid).
 */
export async function cancelExpiredPendingOrders(actor: Actor, now = new Date()): Promise<number> {
  assertRole(actor, 'ADMIN');
  const { checkout } = await getSettings('checkout');
  const cutoff = new Date(now.getTime() - checkout.pendingPaymentMinutes * 60_000);
  const stale = await db.order.findMany({ where: { status: 'PENDING_PAYMENT', createdAt: { lt: cutoff } }, select: { id: true }, take: 200 });
  let n = 0;
  for (const o of stale) {
    try {
      await db.$transaction(async (tx) => {
        // Skip if a payment was captured in the meantime (webhook racing the cron).
        const paid = await tx.payment.count({ where: { orderId: o.id, status: 'CAPTURED' } });
        if (paid) return;
        await applyTransition(tx, actor, o.id, 'CANCELLED', { note: 'Payment not completed in time' });
        n++;
      });
    } catch (e) {
      if (!(e instanceof DomainError)) throw e;
    }
  }
  return n;
}

const orderViewInclude = {
  items: { orderBy: { id: 'asc' }, include: { combo: { select: { nameEn: true, nameHi: true, slug: true } }, variant: { select: { label: true, product: { select: { slug: true } } } } } },
  events: { orderBy: { at: 'asc' } },
  payments: { orderBy: { createdAt: 'desc' } },
  invoice: true,
  coupon: { select: { code: true } },
  shipments: { orderBy: { createdAt: 'desc' }, take: 1, select: { courier: true, awb: true, trackingUrl: true, status: true } },
} satisfies Prisma.OrderInclude;
export type OrderView = Prisma.OrderGetPayload<{ include: typeof orderViewInclude }>;

/** Customer order page. Returns null (→ 404) when missing or not visible to this caller. */
export async function getOrderForCustomer(access: OrderAccess, number: string): Promise<OrderView | null> {
  if (!/^VN-\d{4}-\d{6}$/.test(number)) return null;
  const order = await db.order.findUnique({ where: { number }, include: orderViewInclude });
  if (!order || !canViewOrder(access, order)) return null;
  return order;
}

/** Account → Orders. Most recent first. */
export async function listOrdersForUser(actor: Actor, opts: { take?: number; cursor?: string } = {}) {
  if (actor.kind !== 'USER') return [];
  return db.order.findMany({
    where: { userId: actor.userId },
    orderBy: { createdAt: 'desc' },
    take: opts.take ?? 20,
    ...(opts.cursor ? { skip: 1, cursor: { id: opts.cursor } } : {}),
    select: {
      id: true, number: true, status: true, createdAt: true, grandTotalPaise: true, paymentMethod: true,
      invoice: { select: { number: true } },
      items: { select: { nameEn: true, nameHi: true, qty: true, comboGroup: true, combo: { select: { nameEn: true, nameHi: true } } } },
      shipments: { select: { trackingUrl: true, awb: true, courier: true }, orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });
}

/**
 * After OTP login (which proves the customer owns the phone), attach their earlier guest orders
 * placed with that phone, so they appear under Account → Orders.
 */
export async function linkGuestOrdersToUser(userId: string): Promise<number> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { phone: true } });
  if (!user) return 0;
  const { count } = await db.order.updateMany({ where: { userId: null, phone: user.phone }, data: { userId } });
  if (count) await audit({ kind: 'USER', userId, role: 'CUSTOMER' }, 'order.linkGuestOrders', 'User', userId, { after: { count } });
  return count;
}
