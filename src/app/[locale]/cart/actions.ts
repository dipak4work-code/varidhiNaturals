'use server';

import { headers } from 'next/headers';
import { toFailure, type ActionResult } from '@/server/action-result';
import { clientIp } from '@/server/auth';
import { rateLimit } from '@/server/rate-limit';
import { addToCart, applyCoupon, getCartCount, removeCoupon, updateCartItem, type AddedItem, type CouponState } from '@/server/services/cart.service';
import { getCartOwner, setGuestToken } from '@/server/web-cookies';

export async function addToCartAction(item: unknown): Promise<ActionResult<{ count: number; added: AddedItem }>> {
  try {
    const { owner } = await getCartOwner();
    const { count, newGuestToken, added } = await addToCart(owner, item);
    if (newGuestToken) await setGuestToken(newGuestToken);
    return { ok: true, data: { count, added } };
  } catch (e) {
    return toFailure(e, 'cart.add');
  }
}

export async function updateCartItemAction(itemId: string, qty: number): Promise<ActionResult<{ count: number }>> {
  try {
    const { owner } = await getCartOwner();
    return { ok: true, data: await updateCartItem(owner, { itemId, qty }) };
  } catch (e) {
    return toFailure(e, 'cart.update');
  }
}

export async function applyCouponAction(code: string): Promise<ActionResult<CouponState>> {
  try {
    const ip = clientIp(await headers()) ?? 'unknown';
    if (!(await rateLimit(`coupon:ip:${ip}`, 20, 600))) return { ok: false, error: 'rateLimited' };
    const { owner } = await getCartOwner();
    return { ok: true, data: await applyCoupon(owner, { code }) };
  } catch (e) {
    return toFailure(e, 'cart.coupon');
  }
}

export async function removeCouponAction(): Promise<ActionResult> {
  try {
    const { owner } = await getCartOwner();
    await removeCoupon(owner);
    return { ok: true, data: undefined };
  } catch (e) {
    return toFailure(e, 'cart.coupon');
  }
}

export async function cartCountAction(): Promise<number> {
  const { owner } = await getCartOwner();
  return getCartCount(owner);
}
