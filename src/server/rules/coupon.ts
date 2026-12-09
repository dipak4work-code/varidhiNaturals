import { divRound } from '@/lib/money';

export interface CouponRuleInput {
  type: 'FLAT' | 'PERCENT';
  value: number; // paise for FLAT, percent for PERCENT
  maxDiscountPaise: number | null;
  minOrderPaise: number;
  startsAt: Date | null;
  endsAt: Date | null;
  usageLimit: number | null;
  perUserLimit: number | null;
  usedCount: number;
  isActive: boolean;
}

export type CouponRejection = 'INACTIVE' | 'NOT_STARTED' | 'EXPIRED' | 'USAGE_LIMIT' | 'PER_USER_LIMIT' | 'MIN_ORDER';

/** Validate a coupon against a cart subtotal (before discount) and compute the discount. */
export function evaluateCoupon(
  c: CouponRuleInput,
  ctx: { subtotalPaise: number; now: Date; usesByThisCustomer: number },
): { ok: true; discountPaise: number } | { ok: false; reason: CouponRejection; minOrderPaise?: number } {
  if (!c.isActive) return { ok: false, reason: 'INACTIVE' };
  if (c.startsAt && ctx.now < c.startsAt) return { ok: false, reason: 'NOT_STARTED' };
  if (c.endsAt && ctx.now > c.endsAt) return { ok: false, reason: 'EXPIRED' };
  if (c.usageLimit !== null && c.usedCount >= c.usageLimit) return { ok: false, reason: 'USAGE_LIMIT' };
  if (c.perUserLimit !== null && ctx.usesByThisCustomer >= c.perUserLimit) return { ok: false, reason: 'PER_USER_LIMIT' };
  if (ctx.subtotalPaise < c.minOrderPaise) return { ok: false, reason: 'MIN_ORDER', minOrderPaise: c.minOrderPaise };

  let discount = c.type === 'FLAT' ? c.value : divRound(ctx.subtotalPaise * c.value, 100);
  if (c.maxDiscountPaise !== null) discount = Math.min(discount, c.maxDiscountPaise);
  return { ok: true, discountPaise: Math.max(0, Math.min(discount, ctx.subtotalPaise)) };
}
