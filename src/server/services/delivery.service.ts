import 'server-only';
import { z } from 'zod';
import { db } from '../db';
import { DomainError } from '../actor';
import { getShippingProvider } from '../providers/shipping';
import { codEligibility } from '../rules/cod';
import { deliveryTypeFor, type DeliveryType } from '../rules/delivery';
import { getSettings } from '../settings';

export interface PincodeCheck {
  pincode: string;
  serviceable: boolean;
  deliveryType: DeliveryType;
  city: string | null;
  state: string | null;
  stateCode: string | null;
  codAvailable: boolean;
  /** Bilingual delivery timeline text to show the customer. */
  timeline: { en: string; hi: string } | null;
  etaDays: { min: number; max: number } | null;
}

export const pincodeInput = z.object({ pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'pincode.invalid') });

/** Product-page / checkout pincode check. COD here means "available in principle" (order-total limit is checked at checkout). */
export async function checkPincode(raw: unknown): Promise<PincodeCheck> {
  const parsed = pincodeInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('pincode.invalid');
  const { pincode } = parsed.data;
  const [{ delivery, cod, shipping }, place] = await Promise.all([
    getSettings('delivery', 'cod', 'shipping'),
    db.pincode.findUnique({ where: { pincode } }),
  ]);
  const deliveryType = deliveryTypeFor(pincode, delivery);
  const base = { pincode, deliveryType, city: place?.city ?? null, state: place?.state ?? null, stateCode: place?.stateCode ?? null };

  if (deliveryType === 'LOCAL') {
    const c = codEligibility({ pincode, deliveryType, courierCodAvailable: null, totalBeforeCodFeePaise: 0, settings: cod });
    return { ...base, serviceable: true, codAvailable: c.allowed, timeline: delivery.localTimeline, etaDays: { min: 0, max: 1 } };
  }

  const s = await getShippingProvider().checkServiceability(pincode, { weightGrams: 1000, cod: true, pickupPincode: shipping.pickupPincode });
  if (!s.serviceable) return { ...base, serviceable: false, codAvailable: false, timeline: null, etaDays: null };
  const c = codEligibility({ pincode, deliveryType, courierCodAvailable: s.codAvailable, totalBeforeCodFeePaise: 0, settings: cod });
  return { ...base, serviceable: true, codAvailable: c.allowed, timeline: delivery.courierTimeline, etaDays: s.etaDays };
}
