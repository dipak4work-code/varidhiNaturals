import type { CodSettings } from '@/server/settings/schemas';
import type { DeliveryType } from './delivery';

export type CodRejection = 'REGION_NOT_ALLOWED' | 'COURIER_NO_COD' | 'COURIER_UNKNOWN' | 'OVER_LIMIT' | 'DISABLED';

/**
 * COD is allowed only:
 *  - when enabled, and
 *  - for pincodes matching an allowed prefix (Udaipur 313xxx, Ahmedabad 380/382xxx by default), and
 *  - for COURIER orders, only if the courier confirms COD for the pincode (LOCAL orders skip this), and
 *  - when the grand total INCLUDING the COD fee is ≤ the configured limit.
 */
export function codEligibility(args: {
  pincode: string;
  deliveryType: DeliveryType;
  courierCodAvailable: boolean | null;
  totalBeforeCodFeePaise: number;
  settings: CodSettings;
}): { allowed: true; feePaise: number } | { allowed: false; reason: CodRejection } {
  const { pincode, deliveryType, courierCodAvailable, totalBeforeCodFeePaise, settings: s } = args;
  if (!s.enabled) return { allowed: false, reason: 'DISABLED' };
  if (!s.allowedPincodePrefixes.some((p) => pincode.trim().startsWith(p))) {
    return { allowed: false, reason: 'REGION_NOT_ALLOWED' };
  }
  if (deliveryType === 'COURIER') {
    if (courierCodAvailable === null) return { allowed: false, reason: 'COURIER_UNKNOWN' };
    if (!courierCodAvailable) return { allowed: false, reason: 'COURIER_NO_COD' };
  }
  if (totalBeforeCodFeePaise + s.feePaise > s.maxOrderPaise) return { allowed: false, reason: 'OVER_LIMIT' };
  return { allowed: true, feePaise: s.feePaise };
}
