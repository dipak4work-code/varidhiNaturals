import { describe, expect, it } from 'vitest';
import { computeTotals, subscriptionUnitPrice } from '@/server/rules/pricing';
import { base, familyPack, variantLine } from './rules-fixtures';

describe('computeTotals', () => {
  it('single 5% item, courier, intra-state', () => {
    const t = computeTotals({ ...base, lines: [variantLine('JP-1KG', 18500, 5)] });
    expect(t.subtotalPaise).toBe(18500);
    expect(t.deliveryFeePaise).toBe(5900);
    expect(t.grandTotalPaise).toBe(24400);
    // item: 17619 + 881; delivery @5%: 5619 + 281
    expect(t.taxTotalPaise).toBe(881 + 281);
    expect(t.cgstPaise + t.sgstPaise).toBe(t.taxTotalPaise);
    expect(t.igstPaise).toBe(0);
    expect(t.taxablePaise + t.taxTotalPaise).toBe(t.grandTotalPaise);
  });

  it('inter-state uses IGST only', () => {
    const t = computeTotals({ ...base, isInterState: true, lines: [variantLine('JP-1KG', 18500, 5)] });
    expect(t.igstPaise).toBe(t.taxTotalPaise);
    expect(t.cgstPaise + t.sgstPaise).toBe(0);
  });

  it('mixed 0% salt and 5% sugar in one cart', () => {
    const t = computeTotals({ ...base, lines: [variantLine('PS-1KG', 11900, 0, 2), variantLine('BS-1KG', 17500, 5)] });
    const salt = t.taxLines.find((l) => l.sku === 'PS-1KG')!;
    expect(salt.taxPaise).toBe(0);
    expect(salt.qty).toBe(2);
    expect(t.subtotalPaise).toBe(41300);
  });

  it('crosses free-delivery threshold at exactly ₹999', () => {
    const lines = [variantLine('JP-1KG', 18500, 5, 5), variantLine('X', 7400, 5)];
    expect(computeTotals({ ...base, lines }).subtotalPaise).toBe(99900);
    expect(computeTotals({ ...base, lines }).deliveryFeePaise).toBe(0);
  });

  it('coupon is applied before the delivery threshold', () => {
    const lines = [variantLine('JP-1KG', 18500, 5, 4)]; // 74000
    const t = computeTotals({ ...base, lines, couponDiscountPaise: 5000 }); // 69000 < 99900
    expect(t.discountedSubtotalPaise).toBe(69000);
    expect(t.deliveryFeePaise).toBe(5900);
    expect(t.grandTotalPaise).toBe(69000 + 5900);
  });

  it('coupon discount is apportioned across lines and reduces taxable value', () => {
    const t = computeTotals({ ...base, lines: [variantLine('JP-1KG', 18500, 5), variantLine('PS-1KG', 11900, 0)], couponDiscountPaise: 3000 });
    expect(t.taxLines.reduce((a, l) => a + l.discountPaise, 0)).toBe(3000);
    for (const l of t.taxLines) expect(l.taxablePaise + l.taxPaise).toBe(l.netPaise);
    expect(t.taxablePaise + t.taxTotalPaise).toBe(t.grandTotalPaise);
  });

  it('family pack combo: free delivery, apportioned by component price, 0% salt untaxed', () => {
    const t = computeTotals({ ...base, lines: [familyPack()] });
    expect(t.subtotalPaise).toBe(78900);
    expect(t.deliveryFeePaise).toBe(0);
    expect(t.taxLines).toHaveLength(5);
    expect(t.taxLines.reduce((a, l) => a + l.grossPaise, 0)).toBe(78900);
    expect(t.taxLines.find((l) => l.sku === 'PS-1KG')!.taxPaise).toBe(0);
    expect(t.taxablePaise + t.taxTotalPaise).toBe(t.grandTotalPaise);
  });

  it('free-delivery combo also frees a small extra item and local delivery', () => {
    const t = computeTotals({ ...base, deliveryType: 'LOCAL', lines: [familyPack(), variantLine('DG-500G', 9500, 5)] });
    expect(t.deliveryFeePaise).toBe(0);
  });

  it('COD fee is added and taxed at the fee rate', () => {
    const t = computeTotals({ ...base, deliveryType: 'LOCAL', payByCod: true, lines: [variantLine('JP-1KG', 18500, 5)] });
    expect(t.deliveryFeePaise).toBe(3000);
    expect(t.codFeePaise).toBe(4900);
    expect(t.grandTotalPaise).toBe(18500 + 3000 + 4900);
    expect(t.feeTaxes.map((f) => f.kind)).toEqual(['DELIVERY', 'COD']);
  });

  it('subscribe-and-save takes 5% off the unit price', () => {
    expect(subscriptionUnitPrice(18500, 5)).toBe(17575);
    const t = computeTotals({ ...base, lines: [variantLine('JP-1KG', 18500, 5, 2, { isSubscription: true })] });
    expect(t.subtotalPaise).toBe(17575 * 2);
  });

  it('rejects bad quantities', () => {
    expect(() => computeTotals({ ...base, lines: [variantLine('JP-1KG', 18500, 5, 0)] })).toThrow();
  });
});
