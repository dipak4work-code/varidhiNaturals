import { SETTING_DEFAULTS } from '@/server/settings/schemas';
import type { PricingLine } from '@/server/rules/pricing';

export const S = SETTING_DEFAULTS;

export const variantLine = (sku: string, pricePaise: number, gstRate: number, qty = 1, extra: Partial<PricingLine> = {}): PricingLine => ({
  key: sku,
  qty,
  unitPricePaise: pricePaise,
  components: [{ sku, hsnCode: gstRate === 0 ? '2501' : '1701', gstRate, qtyPerUnit: 1, refPricePaise: pricePaise }],
  ...extra,
});

/** Family Monthly Pack: DG-1KG, JP-1KG, DK-1KG, BS-1KG, PS-1KG for ₹789, free delivery. */
export const familyPack = (qty = 1): PricingLine => ({
  key: 'combo:family-monthly-pack',
  qty,
  unitPricePaise: 78900,
  freeDelivery: true,
  components: [
    { sku: 'DG-1KG', hsnCode: '1701', gstRate: 5, qtyPerUnit: 1, refPricePaise: 16900 },
    { sku: 'JP-1KG', hsnCode: '1701', gstRate: 5, qtyPerUnit: 1, refPricePaise: 18500 },
    { sku: 'DK-1KG', hsnCode: '1701', gstRate: 5, qtyPerUnit: 1, refPricePaise: 18500 },
    { sku: 'BS-1KG', hsnCode: '1701', gstRate: 5, qtyPerUnit: 1, refPricePaise: 17500 },
    { sku: 'PS-1KG', hsnCode: '2501', gstRate: 0, qtyPerUnit: 1, refPricePaise: 11900 },
  ],
});

export const base = {
  couponDiscountPaise: 0,
  deliveryType: 'COURIER' as const,
  isInterState: false,
  payByCod: false,
  delivery: S.delivery,
  cod: S.cod,
  tax: S.tax,
  subscription: S.subscription,
};
