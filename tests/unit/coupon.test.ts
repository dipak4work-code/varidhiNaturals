import { describe, expect, it } from 'vitest';
import { evaluateCoupon, type CouponRuleInput } from '@/server/rules/coupon';

const now = new Date('2026-12-09T10:00:00Z');
const c = (o: Partial<CouponRuleInput> = {}): CouponRuleInput => ({
  type: 'PERCENT', value: 10, maxDiscountPaise: null, minOrderPaise: 0, startsAt: null, endsAt: null,
  usageLimit: null, perUserLimit: null, usedCount: 0, isActive: true, ...o,
});
const ctx = (subtotalPaise: number, usesByThisCustomer = 0) => ({ subtotalPaise, now, usesByThisCustomer });

describe('coupon', () => {
  it('percent with cap', () => {
    expect(evaluateCoupon(c(), ctx(50000))).toEqual({ ok: true, discountPaise: 5000 });
    expect(evaluateCoupon(c({ maxDiscountPaise: 3000 }), ctx(50000))).toEqual({ ok: true, discountPaise: 3000 });
    expect(evaluateCoupon(c(), ctx(18505))).toEqual({ ok: true, discountPaise: 1851 }); // 1850.5 → half-up
  });

  it('flat never exceeds subtotal', () => {
    expect(evaluateCoupon(c({ type: 'FLAT', value: 10000 }), ctx(9500))).toEqual({ ok: true, discountPaise: 9500 });
  });

  it('rejections', () => {
    expect(evaluateCoupon(c({ isActive: false }), ctx(50000))).toMatchObject({ ok: false, reason: 'INACTIVE' });
    expect(evaluateCoupon(c({ startsAt: new Date('2027-01-01') }), ctx(50000))).toMatchObject({ reason: 'NOT_STARTED' });
    expect(evaluateCoupon(c({ endsAt: new Date('2026-12-01') }), ctx(50000))).toMatchObject({ reason: 'EXPIRED' });
    expect(evaluateCoupon(c({ usageLimit: 5, usedCount: 5 }), ctx(50000))).toMatchObject({ reason: 'USAGE_LIMIT' });
    expect(evaluateCoupon(c({ perUserLimit: 1 }), ctx(50000, 1))).toMatchObject({ reason: 'PER_USER_LIMIT' });
    expect(evaluateCoupon(c({ minOrderPaise: 29900 }), ctx(29899))).toMatchObject({ reason: 'MIN_ORDER', minOrderPaise: 29900 });
  });
});
