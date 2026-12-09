import 'server-only';
import { cookies } from 'next/headers';
import { getActor } from './auth';
import { hmac, safeEqualHex } from './auth/crypto';
import type { Actor } from './actor';
import type { CartOwner } from './services/cart.service';
import type { OrderAccess } from './services/order-access';

/**
 * Signed cookies for guests:
 *  - vn_cart:   the guest cart token (cart id is never exposed)
 *  - vn_orders: ids of orders placed from this browser, so a guest can see its confirmation page and invoice.
 * Values are "<payload>.<hmac>"; a tampered value is ignored.
 */
const CART_COOKIE = 'vn_cart';
const ORDERS_COOKIE = 'vn_orders';
const MAX_GUEST_ORDERS = 10;

const sign = (v: string) => `${v}.${hmac(`cookie:${v}`)}`;
function unsign(raw: string | undefined): string | null {
  if (!raw) return null;
  const i = raw.lastIndexOf('.');
  if (i <= 0) return null;
  const v = raw.slice(0, i);
  return safeEqualHex(raw.slice(i + 1), hmac(`cookie:${v}`)) ? v : null;
}

const base = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/' };

export async function getGuestToken(): Promise<string | null> {
  return unsign((await cookies()).get(CART_COOKIE)?.value);
}

export async function setGuestToken(token: string): Promise<void> {
  (await cookies()).set(CART_COOKIE, sign(token), { ...base, maxAge: 60 * 60 * 24 * 30 });
}

export async function clearGuestToken(): Promise<void> {
  (await cookies()).delete(CART_COOKIE);
}

/** Cart owner for this request: the signed-in user, else the guest token. */
export async function getCartOwner(): Promise<{ actor: Actor; owner: CartOwner }> {
  const actor = await getActor();
  if (actor.kind === 'USER') return { actor, owner: { userId: actor.userId } };
  return { actor, owner: { guestToken: await getGuestToken() } };
}

export async function getGuestOrderIds(): Promise<string[]> {
  const v = unsign((await cookies()).get(ORDERS_COOKIE)?.value);
  return v ? v.split(',').filter(Boolean) : [];
}

export async function rememberGuestOrder(orderId: string): Promise<void> {
  const ids = [orderId, ...(await getGuestOrderIds()).filter((i) => i !== orderId)].slice(0, MAX_GUEST_ORDERS);
  (await cookies()).set(ORDERS_COOKIE, sign(ids.join(',')), { ...base, maxAge: 60 * 60 * 24 * 90 });
}

export async function getOrderAccess(): Promise<OrderAccess> {
  return { actor: await getActor(), guestOrderIds: await getGuestOrderIds() };
}
