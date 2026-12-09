import 'server-only';
import { z } from 'zod';
import { db } from '../db';
import { assertRole, DomainError, ForbiddenError, NotFoundError, type Actor } from '../actor';
import { audit } from '../audit';
import { findBannedClaims } from '../rules/claims';
import { getSettings } from '../settings';
import type { AddressSnapshot } from './invoice.service';

/**
 * Reviews: only verified buyers (a DELIVERED order containing the product), one review per product per customer,
 * always saved as PENDING. Staff approve or reject in the Phase 2 admin; approval refuses banned health/quality
 * claims (FSSAI advertising rules), because published reviews count as our advertising.
 */

function userId(actor: Actor) {
  if (actor.kind !== 'USER') throw new ForbiddenError();
  return actor.userId;
}

/** The delivered order through which this user bought the product (most recent), or null. */
async function deliveredOrderFor(uid: string, productId: string) {
  return db.order.findFirst({
    where: { userId: uid, status: 'DELIVERED', items: { some: { variant: { productId } } } },
    orderBy: { createdAt: 'desc' },
    select: { id: true, addressSnapshot: true },
  });
}

/** Products the user can review now: bought in a delivered order and not yet reviewed. */
export async function listReviewableProducts(actor: Actor) {
  const uid = userId(actor);
  const { features } = await getSettings('features');
  if (!features.reviews) return [];
  const items = await db.orderItem.findMany({
    where: { order: { userId: uid, status: 'DELIVERED' }, variant: { isNot: null } },
    select: { variant: { select: { product: { select: { id: true, slug: true, nameEn: true, nameHi: true } } } } },
  });
  const reviewed = new Set((await db.review.findMany({ where: { userId: uid }, select: { productId: true } })).map((r) => r.productId));
  const out = new Map<string, { id: string; slug: string; nameEn: string; nameHi: string }>();
  for (const i of items) {
    const p = i.variant?.product;
    if (p && !reviewed.has(p.id)) out.set(p.id, p);
  }
  return [...out.values()];
}

export async function getReviewContext(actor: Actor, slug: string) {
  const uid = userId(actor);
  const product = await db.product.findFirst({ where: { slug, deletedAt: null }, select: { id: true, slug: true, nameEn: true, nameHi: true } });
  if (!product) return null;
  const [order, existing] = await Promise.all([
    deliveredOrderFor(uid, product.id),
    db.review.findFirst({ where: { userId: uid, productId: product.id }, select: { status: true, rating: true } }),
  ]);
  return { product, eligible: Boolean(order) && !existing, existing };
}

export const reviewInput = z.object({
  productSlug: z.string().min(1).max(80),
  rating: z.number().int().min(1).max(5),
  text: z.string().trim().min(10, 'text').max(1500, 'text'),
  authorName: z.string().trim().min(2, 'authorName').max(40, 'authorName'),
});

export async function submitReview(actor: Actor, raw: unknown) {
  const uid = userId(actor);
  const { features } = await getSettings('features');
  if (!features.reviews) throw new DomainError('review.disabled');
  const parsed = reviewInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('review.invalid', { fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0])))] });
  const input = parsed.data;
  const product = await db.product.findFirst({ where: { slug: input.productSlug, deletedAt: null }, select: { id: true } });
  if (!product) throw new NotFoundError('product');
  const order = await deliveredOrderFor(uid, product.id);
  if (!order) throw new DomainError('review.notVerified');
  if (await db.review.count({ where: { userId: uid, productId: product.id } })) throw new DomainError('review.duplicate');
  const city = (order.addressSnapshot as unknown as AddressSnapshot | null)?.city ?? null;
  const review = await db.review.create({
    data: { productId: product.id, userId: uid, orderId: order.id, authorName: input.authorName, city, rating: input.rating, text: input.text, status: 'PENDING' },
  });
  await audit(actor, 'review.submit', 'Review', review.id, { after: { productId: product.id, rating: input.rating } });
  return review;
}

export const moderateInput = z.object({ reviewId: z.string().min(1), decision: z.enum(['APPROVED', 'REJECTED']) });

/** STAFF: approve or reject a pending review (Phase 2 admin calls this). */
export async function moderateReview(actor: Actor, raw: unknown) {
  assertRole(actor, 'STAFF');
  const { reviewId, decision } = moderateInput.parse(raw);
  const review = await db.review.findUnique({ where: { id: reviewId } });
  if (!review) throw new NotFoundError('review');
  if (decision === 'APPROVED') {
    const hits = findBannedClaims(review.text);
    if (hits.length) throw new DomainError('review.bannedClaim', { terms: hits });
  }
  const updated = await db.review.update({ where: { id: reviewId }, data: { status: decision } });
  await audit(actor, `review.${decision.toLowerCase()}`, 'Review', reviewId, { before: { status: review.status }, after: { status: decision } });
  return updated;
}

/** STAFF: moderation queue. */
export async function listPendingReviews(actor: Actor) {
  assertRole(actor, 'STAFF');
  return db.review.findMany({ where: { status: 'PENDING' }, orderBy: { createdAt: 'asc' }, include: { product: { select: { nameEn: true, slug: true } } } });
}
