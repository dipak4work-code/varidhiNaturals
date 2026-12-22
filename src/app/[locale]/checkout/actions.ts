'use server';

import { cookies, headers } from 'next/headers';
import { CONSENT_COOKIE, parseConsent } from '@/lib/consent';
import { toFailure, type ActionResult } from '@/server/action-result';
import { clientIp } from '@/server/auth';
import { rateLimit } from '@/server/rate-limit';
import { setCartPincode } from '@/server/services/cart.service';
import { placeOrder, quoteCheckout, type CheckoutQuote, type PlaceOrderResult } from '@/server/services/checkout.service';
import { onlineCheckoutOn } from '@/server/ordering-mode';
import { getSetting } from '@/server/settings';
import { getCartOwner, rememberGuestOrder } from '@/server/web-cookies';

export async function quoteAction(input: { pincode?: string; stateCode?: string; paymentMethod: string; phone?: string }): Promise<ActionResult<CheckoutQuote>> {
  try {
    const ip = clientIp(await headers()) ?? 'unknown';
    if (!(await rateLimit(`quote:ip:${ip}`, 60, 60))) return { ok: false, error: 'rateLimited' };
    const { owner } = await getCartOwner();
    const quote = await quoteCheckout(owner, input);
    if (quote.pincode?.serviceable) await setCartPincode(owner, quote.pincode.pincode);
    return { ok: true, data: quote };
  } catch (e) {
    return toFailure(e, 'checkout.quote');
  }
}

export async function placeOrderAction(input: unknown): Promise<ActionResult<PlaceOrderResult>> {
  try {
    if (!onlineCheckoutOn(await getSetting('features'))) return { ok: false, error: 'checkout.closed' };
    const { actor, owner } = await getCartOwner();
    const adConsent = parseConsent((await cookies()).get(CONSENT_COOKIE)?.value)?.marketing ?? false;
    const res = await placeOrder(actor, owner, input, { ip: clientIp(await headers()), adConsent });
    // Lets this browser open the confirmation page and invoice even as a guest.
    await rememberGuestOrder(res.orderId);
    return { ok: true, data: res };
  } catch (e) {
    return toFailure(e, 'checkout.place');
  }
}
