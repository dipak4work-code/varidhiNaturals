import { describe, expect, it } from 'vitest';
import { codEligibility } from '@/server/rules/cod';
import { deliveryFee, deliveryTypeFor, freeDeliveryRemaining } from '@/server/rules/delivery';
import { S } from './rules-fixtures';

const fee = (deliveryType: 'LOCAL' | 'COURIER', sub: number, free = false) =>
  deliveryFee({ deliveryType, discountedSubtotalPaise: sub, hasFreeDeliveryItem: free, settings: S.delivery });

describe('delivery fee', () => {
  it('courier: ₹59 below ₹999, free at ₹999 and above', () => {
    expect(fee('COURIER', 99899)).toBe(5900);
    expect(fee('COURIER', 99900)).toBe(0);
    expect(fee('COURIER', 100000)).toBe(0);
    expect(fee('COURIER', 9500)).toBe(5900);
  });

  it('local: ₹30, free strictly above ₹599', () => {
    expect(fee('LOCAL', 59899)).toBe(3000);
    expect(fee('LOCAL', 59900)).toBe(3000);
    expect(fee('LOCAL', 59901)).toBe(0);
  });

  it('free-delivery combo and empty cart', () => {
    expect(fee('COURIER', 9500, true)).toBe(0);
    expect(fee('COURIER', 0)).toBe(0);
  });

  it('local pincode detection', () => {
    expect(deliveryTypeFor('313001', S.delivery)).toBe('LOCAL');
    expect(deliveryTypeFor('313004', S.delivery)).toBe('LOCAL');
    expect(deliveryTypeFor('313011', S.delivery)).toBe('COURIER');
    // Ahmedabad (and Gandhinagar) by prefix.
    expect(deliveryTypeFor('380001', S.delivery)).toBe('LOCAL');
    expect(deliveryTypeFor(' 382481 ', S.delivery)).toBe('LOCAL');
    expect(deliveryTypeFor('400001', S.delivery)).toBe('COURIER');
    expect(deliveryTypeFor('302001', S.delivery)).toBe('COURIER');
  });

  it('free-delivery progress', () => {
    expect(freeDeliveryRemaining({ deliveryType: 'COURIER', discountedSubtotalPaise: 91900, hasFreeDeliveryItem: false, settings: S.delivery }))
      .toEqual({ remainingPaise: 8000, thresholdPaise: 99900 });
    expect(freeDeliveryRemaining({ deliveryType: 'LOCAL', discountedSubtotalPaise: 59900, hasFreeDeliveryItem: false, settings: S.delivery }).remainingPaise)
      .toBe(1);
  });
});

describe('COD eligibility', () => {
  const cod = (pincode: string, deliveryType: 'LOCAL' | 'COURIER', courier: boolean | null, total: number) =>
    codEligibility({ pincode, deliveryType, courierCodAvailable: courier, totalBeforeCodFeePaise: total, settings: S.cod });

  it('Udaipur local orders skip the courier check', () => {
    expect(cod('313001', 'LOCAL', null, 50000)).toEqual({ allowed: true, feePaise: 4900 });
  });

  it('Ahmedabad needs courier COD support', () => {
    expect(cod('380015', 'COURIER', true, 50000)).toEqual({ allowed: true, feePaise: 4900 });
    expect(cod('380015', 'COURIER', false, 50000)).toEqual({ allowed: false, reason: 'COURIER_NO_COD' });
    expect(cod('380015', 'COURIER', null, 50000)).toEqual({ allowed: false, reason: 'COURIER_UNKNOWN' });
  });

  it('other regions are not allowed even if the courier supports COD', () => {
    expect(cod('302001', 'COURIER', true, 50000)).toEqual({ allowed: false, reason: 'REGION_NOT_ALLOWED' });
    expect(cod('110001', 'COURIER', true, 50000)).toEqual({ allowed: false, reason: 'REGION_NOT_ALLOWED' });
  });

  it('limit includes the COD fee: total ≤ ₹3,000', () => {
    expect(cod('313001', 'LOCAL', null, 300000 - 4900).allowed).toBe(true);
    expect(cod('313001', 'LOCAL', null, 300000 - 4899)).toEqual({ allowed: false, reason: 'OVER_LIMIT' });
  });

  it('can be disabled', () => {
    expect(codEligibility({ pincode: '313001', deliveryType: 'LOCAL', courierCodAvailable: null, totalBeforeCodFeePaise: 1000, settings: { ...S.cod, enabled: false } }))
      .toEqual({ allowed: false, reason: 'DISABLED' });
  });
});
