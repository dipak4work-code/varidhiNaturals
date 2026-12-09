import type { DeliverySettings } from '@/server/settings/schemas';

export type DeliveryType = 'LOCAL' | 'COURIER';

/** LOCAL for listed pincodes (Udaipur) or any pincode starting with a listed prefix (Ahmedabad 380/382). */
export const deliveryTypeFor = (pincode: string, s: DeliverySettings): DeliveryType => {
  const p = pincode.trim();
  return s.localPincodes.includes(p) || s.localPincodePrefixes.some((pre) => p.startsWith(pre)) ? 'LOCAL' : 'COURIER';
};

/**
 * Delivery fee on the discounted subtotal.
 * LOCAL: free when subtotal is strictly ABOVE the local threshold (₹599).
 * COURIER: free AT or above the courier threshold (₹999).
 * Any free-delivery combo in the cart (e.g. Family Monthly Pack) makes delivery free.
 */
export function deliveryFee(args: {
  deliveryType: DeliveryType;
  discountedSubtotalPaise: number;
  hasFreeDeliveryItem: boolean;
  settings: DeliverySettings;
}): number {
  const { deliveryType, discountedSubtotalPaise: sub, hasFreeDeliveryItem, settings: s } = args;
  if (sub <= 0 || hasFreeDeliveryItem) return 0;
  if (deliveryType === 'LOCAL') return sub > s.localFreeAbovePaise ? 0 : s.localFeePaise;
  return sub >= s.courierFreeFromPaise ? 0 : s.courierFeePaise;
}

/** Amount still needed for free delivery (0 when already free). Drives the cart progress bar. */
export function freeDeliveryRemaining(args: {
  deliveryType: DeliveryType;
  discountedSubtotalPaise: number;
  hasFreeDeliveryItem: boolean;
  settings: DeliverySettings;
}): { remainingPaise: number; thresholdPaise: number } {
  const { deliveryType, discountedSubtotalPaise: sub, hasFreeDeliveryItem, settings: s } = args;
  if (deliveryType === 'LOCAL') {
    const thresholdPaise = s.localFreeAbovePaise + 1;
    return { thresholdPaise, remainingPaise: hasFreeDeliveryItem ? 0 : Math.max(0, thresholdPaise - sub) };
  }
  const thresholdPaise = s.courierFreeFromPaise;
  return { thresholdPaise, remainingPaise: hasFreeDeliveryItem ? 0 : Math.max(0, thresholdPaise - sub) };
}
