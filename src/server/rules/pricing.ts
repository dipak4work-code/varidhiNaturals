import { allocate, divRound } from '@/lib/money';
import type { CodSettings, DeliverySettings, SubscriptionSettings, TaxSettings } from '@/server/settings/schemas';
import { deliveryFee, freeDeliveryRemaining, type DeliveryType } from './delivery';
import { splitGst, splitInclusive } from './tax';

/**
 * One cart line. A variant line has one component; a combo line has one component per variant in the combo.
 * `refPricePaise` (the component's own website price) is used to apportion a combo's price across components
 * so each component is invoiced with its own HSN and GST rate.
 */
export interface PricingLine {
  key: string;
  qty: number;
  unitPricePaise: number;
  isSubscription?: boolean;
  freeDelivery?: boolean;
  components: Array<{
    sku: string;
    hsnCode: string;
    gstRate: number;
    qtyPerUnit: number;
    refPricePaise: number;
  }>;
}

export interface TaxLine {
  lineKey: string;
  sku: string;
  hsnCode: string;
  gstRate: number;
  qty: number;
  grossPaise: number; // before coupon
  discountPaise: number; // apportioned coupon discount
  netPaise: number; // gross − discount (GST-inclusive)
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
}

export interface FeeTax {
  kind: 'DELIVERY' | 'COD';
  grossPaise: number;
  gstRate: number;
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
}

export interface Totals {
  lines: Array<{ key: string; unitPricePaise: number; qty: number; lineTotalPaise: number }>;
  subtotalPaise: number;
  discountPaise: number;
  discountedSubtotalPaise: number;
  deliveryType: DeliveryType;
  deliveryFeePaise: number;
  codFeePaise: number;
  grandTotalPaise: number;
  taxLines: TaxLine[];
  feeTaxes: FeeTax[];
  taxablePaise: number;
  taxTotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  freeDelivery: { remainingPaise: number; thresholdPaise: number };
}

/** Subscribe-and-save price for one unit. */
export const subscriptionUnitPrice = (pricePaise: number, discountPercent: number): number =>
  pricePaise - divRound(pricePaise * discountPercent, 100);

/**
 * Compute every money figure for a cart/order. Pure; all inputs explicit.
 * Order: line prices (incl. subscription discount) → subtotal → coupon → delivery fee on discounted subtotal
 * → COD fee → grand total. Tax is extracted from the GST-inclusive amounts per component line.
 */
export function computeTotals(input: {
  lines: PricingLine[];
  couponDiscountPaise: number;
  deliveryType: DeliveryType;
  isInterState: boolean;
  payByCod: boolean;
  delivery: DeliverySettings;
  cod: CodSettings;
  tax: TaxSettings;
  subscription: SubscriptionSettings;
}): Totals {
  const lines = input.lines.map((l) => {
    if (!Number.isInteger(l.qty) || l.qty <= 0) throw new Error(`invalid qty for line ${l.key}`);
    const unit = l.isSubscription
      ? subscriptionUnitPrice(l.unitPricePaise, input.subscription.discountPercent)
      : l.unitPricePaise;
    return { key: l.key, unitPricePaise: unit, qty: l.qty, lineTotalPaise: unit * l.qty, src: l };
  });
  const subtotalPaise = lines.reduce((a, l) => a + l.lineTotalPaise, 0);
  const discountPaise = Math.max(0, Math.min(input.couponDiscountPaise, subtotalPaise));
  const discountedSubtotalPaise = subtotalPaise - discountPaise;
  const hasFreeDeliveryItem = lines.some((l) => l.src.freeDelivery);

  const deliveryFeePaise = deliveryFee({
    deliveryType: input.deliveryType,
    discountedSubtotalPaise,
    hasFreeDeliveryItem,
    settings: input.delivery,
  });
  const codFeePaise = input.payByCod ? input.cod.feePaise : 0;

  // Expand to component lines, apportioning each line total by component reference value.
  const components = lines.flatMap((l) => {
    const weights = l.src.components.map((c) => c.refPricePaise * c.qtyPerUnit);
    const amounts = allocate(l.lineTotalPaise, weights);
    return l.src.components.map((c, i) => ({
      lineKey: l.key,
      sku: c.sku,
      hsnCode: c.hsnCode,
      gstRate: c.gstRate,
      qty: c.qtyPerUnit * l.qty,
      grossPaise: amounts[i]!,
    }));
  });
  const discounts = allocate(discountPaise, components.map((c) => c.grossPaise));

  const taxLines: TaxLine[] = components.map((c, i) => {
    const d = discounts[i]!;
    const net = c.grossPaise - d;
    const { taxablePaise, taxPaise } = splitInclusive(net, c.gstRate);
    return { ...c, discountPaise: d, netPaise: net, taxablePaise, taxPaise, ...splitGst(taxPaise, input.isInterState) };
  });

  const feeTaxes: FeeTax[] = [];
  for (const [kind, gross] of [['DELIVERY', deliveryFeePaise], ['COD', codFeePaise]] as const) {
    if (gross <= 0) continue;
    const rate = input.tax.feeGstRate;
    const { taxablePaise, taxPaise } = splitInclusive(gross, rate);
    feeTaxes.push({ kind, grossPaise: gross, gstRate: rate, taxablePaise, taxPaise, ...splitGst(taxPaise, input.isInterState) });
  }

  const all = [...taxLines, ...feeTaxes];
  const sum = (k: 'taxablePaise' | 'taxPaise' | 'cgstPaise' | 'sgstPaise' | 'igstPaise') =>
    all.reduce((a, x) => a + x[k], 0);

  return {
    lines: lines.map(({ src: _src, ...rest }) => rest),
    subtotalPaise,
    discountPaise,
    discountedSubtotalPaise,
    deliveryType: input.deliveryType,
    deliveryFeePaise,
    codFeePaise,
    grandTotalPaise: discountedSubtotalPaise + deliveryFeePaise + codFeePaise,
    taxLines,
    feeTaxes,
    taxablePaise: sum('taxablePaise'),
    taxTotalPaise: sum('taxPaise'),
    cgstPaise: sum('cgstPaise'),
    sgstPaise: sum('sgstPaise'),
    igstPaise: sum('igstPaise'),
    freeDelivery: freeDeliveryRemaining({
      deliveryType: input.deliveryType,
      discountedSubtotalPaise,
      hasFreeDeliveryItem,
      settings: input.delivery,
    }),
  };
}
