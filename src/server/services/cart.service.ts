import 'server-only';
import { z } from 'zod';
import { db, type Tx } from '../db';
import { DomainError } from '../actor';
import { newToken } from '../auth/crypto';
import { evaluateCoupon, type CouponRejection } from '../rules/coupon';
import { deliveryTypeFor, type DeliveryType } from '../rules/delivery';
import { computeTotals, type PricingLine, type Totals } from '../rules/pricing';
import { getSettings } from '../settings';
import type { Prisma } from '@/generated/prisma/client';

/**
 * Cart = one open (unconverted) cart per signed-in user, or per guest token (kept in a signed cookie by the
 * action layer). Prices are never stored in the cart; every read re-prices from the catalogue.
 */
export interface CartOwner {
  userId?: string | null;
  guestToken?: string | null;
}

const itemInclude = {
  variant: {
    include: {
      product: {
        select: {
          id: true, slug: true, nameEn: true, nameHi: true, status: true, deletedAt: true, hsnCode: true, gstRate: true,
          images: { where: { kind: 'FRONT' }, orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true, altEn: true, altHi: true } },
        },
      },
    },
  },
  combo: {
    include: {
      items: {
        include: {
          variant: {
            include: { product: { select: { id: true, slug: true, nameEn: true, nameHi: true, status: true, deletedAt: true, hsnCode: true, gstRate: true } } },
          },
        },
      },
    },
  },
} satisfies Prisma.CartItemInclude;
type CartItemRow = Prisma.CartItemGetPayload<{ include: typeof itemInclude }>;

export type ItemIssue = { kind: 'UNAVAILABLE' } | { kind: 'OUT_OF_STOCK' } | { kind: 'LIMITED'; available: number };

export interface CartLineView {
  id: string;
  kind: 'VARIANT' | 'COMBO';
  itemId: string; // variant SKU or combo feed id (analytics / catalog content id)
  variantId: string | null;
  comboId: string | null;
  productId: string | null;
  slug: string;
  href: string;
  nameEn: string;
  nameHi: string;
  label: string | null; // variant label, e.g. "500 g"
  image: { url: string; altEn: string; altHi: string } | null;
  comboItems: Array<{ nameEn: string; nameHi: string; label: string; qty: number }>;
  isGiftBox: boolean;
  freeDelivery: boolean;
  qty: number;
  isSubscription: boolean;
  unitPricePaise: number;
  mrpPaise: number; // MRP for variants, "bought separately" value for combos
  lineTotalPaise: number;
  issue: ItemIssue | null;
}

export interface CouponState {
  code: string;
  applied: boolean;
  discountPaise: number;
  rejection?: CouponRejection | 'NOT_FOUND';
  minOrderPaise?: number;
}

export interface CartView {
  id: string | null;
  lines: CartLineView[];
  count: number;
  pincode: string | null;
  deliveryType: DeliveryType;
  coupon: CouponState | null;
  totals: Totals | null; // null when no purchasable lines
  hasIssues: boolean;
  hasGiftBox: boolean;
}

// ───────────────────────────── loading & pricing ─────────────────────────────

async function findOpenCart(owner: CartOwner, tx: Tx = db) {
  if (owner.userId) {
    return tx.cart.findFirst({ where: { userId: owner.userId, convertedAt: null }, orderBy: { updatedAt: 'desc' } });
  }
  if (owner.guestToken) {
    return tx.cart.findFirst({ where: { guestToken: owner.guestToken, userId: null, convertedAt: null } });
  }
  return null;
}

const variantLive = (v: { isActive: boolean; deletedAt: Date | null; product: { status: string; deletedAt: Date | null } }) =>
  v.isActive && !v.deletedAt && v.product.status === 'ACTIVE' && !v.product.deletedAt;

function issueFor(row: CartItemRow): ItemIssue | null {
  if (row.variant) {
    if (!variantLive(row.variant)) return { kind: 'UNAVAILABLE' };
    if (row.variant.stock <= 0) return { kind: 'OUT_OF_STOCK' };
    if (row.variant.stock < row.qty) return { kind: 'LIMITED', available: row.variant.stock };
    return null;
  }
  const c = row.combo!;
  if (!c.isActive || c.deletedAt || c.items.length === 0 || c.items.some((i) => !variantLive(i.variant))) return { kind: 'UNAVAILABLE' };
  const available = Math.min(...c.items.map((i) => Math.floor(i.variant.stock / i.qty)));
  if (available <= 0) return { kind: 'OUT_OF_STOCK' };
  if (available < row.qty) return { kind: 'LIMITED', available };
  return null;
}

function toLineView(row: CartItemRow, subscriptionDiscount: number): CartLineView {
  const issue = issueFor(row);
  if (row.variant) {
    const v = row.variant;
    const unit = row.isSubscription ? v.pricePaise - Math.round((v.pricePaise * subscriptionDiscount) / 100) : v.pricePaise;
    const img = v.product.images[0];
    return {
      id: row.id, kind: 'VARIANT', itemId: v.sku, variantId: v.id, comboId: null, productId: v.product.id,
      slug: v.product.slug, href: `/products/${v.product.slug}`,
      nameEn: v.product.nameEn, nameHi: v.product.nameHi, label: v.label,
      image: img ? { url: img.url, altEn: img.altEn, altHi: img.altHi ?? img.altEn } : null,
      comboItems: [], isGiftBox: false, freeDelivery: false,
      qty: row.qty, isSubscription: row.isSubscription,
      unitPricePaise: unit, mrpPaise: v.mrpPaise, lineTotalPaise: unit * row.qty, issue,
    };
  }
  const c = row.combo!;
  return {
    id: row.id, kind: 'COMBO', itemId: comboFeedId(c.slug), variantId: null, comboId: c.id, productId: null,
    slug: c.slug, href: `/combos/${c.slug}`,
    nameEn: c.nameEn, nameHi: c.nameHi, label: null,
    image: c.imageUrl ? { url: c.imageUrl, altEn: c.nameEn, altHi: c.nameHi } : null,
    comboItems: c.items.map((i) => ({ nameEn: i.variant.product.nameEn, nameHi: i.variant.product.nameHi, label: i.variant.label, qty: i.qty })),
    isGiftBox: c.isGiftBox, freeDelivery: c.freeDelivery,
    qty: row.qty, isSubscription: false,
    unitPricePaise: c.pricePaise, mrpPaise: c.compareAtPaise, lineTotalPaise: c.pricePaise * row.qty, issue,
  };
}

/** Pricing-engine line for a purchasable cart row (components carry HSN/GST for the invoice). */
export function toPricingLine(row: CartItemRow): PricingLine {
  if (row.variant) {
    const v = row.variant;
    return {
      key: row.id, qty: row.qty, unitPricePaise: v.pricePaise, isSubscription: row.isSubscription,
      components: [{ sku: v.sku, hsnCode: v.product.hsnCode, gstRate: v.product.gstRate, qtyPerUnit: 1, refPricePaise: v.pricePaise }],
    };
  }
  const c = row.combo!;
  return {
    key: row.id, qty: row.qty, unitPricePaise: c.pricePaise, freeDelivery: c.freeDelivery,
    components: c.items.map((i) => ({
      sku: i.variant.sku, hsnCode: i.variant.product.hsnCode, gstRate: i.variant.product.gstRate,
      qtyPerUnit: i.qty, refPricePaise: i.variant.pricePaise,
    })),
  };
}

/** Uses of a coupon by this customer (by user id or phone). */
export async function couponUsesBy(couponId: string, who: { userId?: string | null; phone?: string | null }, tx: Tx = db) {
  const or: Prisma.CouponRedemptionWhereInput[] = [];
  if (who.userId) or.push({ userId: who.userId });
  if (who.phone) or.push({ phone: who.phone });
  if (!or.length) return 0;
  return tx.couponRedemption.count({ where: { couponId, OR: or } });
}

export async function evaluateCartCoupon(
  code: string,
  subtotalPaise: number,
  who: { userId?: string | null; phone?: string | null },
  tx: Tx = db,
): Promise<CouponState & { couponId?: string }> {
  const coupon = await tx.coupon.findFirst({ where: { code: code.toUpperCase(), deletedAt: null } });
  if (!coupon) return { code, applied: false, discountPaise: 0, rejection: 'NOT_FOUND' };
  const uses = await couponUsesBy(coupon.id, who, tx);
  const r = evaluateCoupon(coupon, { subtotalPaise, now: new Date(), usesByThisCustomer: uses });
  return r.ok
    ? { code: coupon.code, couponId: coupon.id, applied: true, discountPaise: r.discountPaise }
    : { code: coupon.code, couponId: coupon.id, applied: false, discountPaise: 0, rejection: r.reason, minOrderPaise: r.minOrderPaise };
}

export interface PriceContext {
  pincode?: string | null;
  isInterState?: boolean;
  payByCod?: boolean;
  phone?: string | null;
}

/** Load a cart by id and price it. Shared by the cart page and checkout. */
export async function loadPricedCart(cartId: string, ctx: PriceContext = {}, tx: Tx = db) {
  const cart = await tx.cart.findUnique({
    where: { id: cartId },
    include: { items: { include: itemInclude, orderBy: { createdAt: 'asc' } } },
  });
  if (!cart) return null;
  const { delivery, cod, tax, subscription } = await getSettings('delivery', 'cod', 'tax', 'subscription');
  const lines = cart.items.map((r) => toLineView(r, subscription.discountPercent));
  const purchasable = cart.items.filter((r) => {
    const i = issueFor(r);
    return !i || i.kind === 'LIMITED';
  });
  const pincode = ctx.pincode ?? cart.pincode;
  const deliveryType: DeliveryType = pincode ? deliveryTypeFor(pincode, delivery) : 'COURIER';
  const subtotal = lines.filter((l) => !l.issue || l.issue.kind === 'LIMITED').reduce((a, l) => a + l.lineTotalPaise, 0);

  let coupon: (CouponState & { couponId?: string }) | null = null;
  if (cart.couponCode) {
    coupon = await evaluateCartCoupon(cart.couponCode, subtotal, { userId: cart.userId, phone: ctx.phone }, tx);
  }
  const totals = purchasable.length
    ? computeTotals({
        lines: purchasable.map(toPricingLine),
        couponDiscountPaise: coupon?.applied ? coupon.discountPaise : 0,
        deliveryType,
        isInterState: ctx.isInterState ?? false,
        payByCod: ctx.payByCod ?? false,
        delivery, cod, tax, subscription,
      })
    : null;

  return {
    cart,
    rows: cart.items,
    purchasableRows: purchasable,
    view: {
      id: cart.id,
      lines,
      count: lines.reduce((a, l) => a + l.qty, 0),
      pincode,
      deliveryType,
      coupon,
      totals,
      hasIssues: lines.some((l) => l.issue !== null),
      hasGiftBox: lines.some((l) => l.isGiftBox),
    } satisfies CartView,
  };
}

const EMPTY: CartView = {
  id: null, lines: [], count: 0, pincode: null, deliveryType: 'COURIER', coupon: null, totals: null, hasIssues: false, hasGiftBox: false,
};

export async function getCartView(owner: CartOwner, ctx: PriceContext = {}): Promise<CartView> {
  const cart = await findOpenCart(owner);
  if (!cart) return EMPTY;
  return (await loadPricedCart(cart.id, ctx))?.view ?? EMPTY;
}

export async function getCartCount(owner: CartOwner): Promise<number> {
  const cart = await findOpenCart(owner);
  if (!cart) return 0;
  const agg = await db.cartItem.aggregate({ where: { cartId: cart.id }, _sum: { qty: true } });
  return agg._sum.qty ?? 0;
}

/** Internal: the owner's open cart, created if missing. Returns a new guest token when one was minted. */
async function openOrCreateCart(owner: CartOwner, tx: Tx) {
  const existing = await findOpenCart(owner, tx);
  if (existing) return { cart: existing, newGuestToken: null as string | null };
  if (owner.userId) return { cart: await tx.cart.create({ data: { userId: owner.userId } }), newGuestToken: null };
  const guestToken = newToken();
  return { cart: await tx.cart.create({ data: { guestToken } }), newGuestToken: guestToken };
}

// ───────────────────────────── mutations ─────────────────────────────

export const addToCartInput = z
  .object({
    variantId: z.string().min(1).max(40).optional(),
    comboId: z.string().min(1).max(40).optional(),
    qty: z.number().int().min(1).max(100).default(1),
    subscribeDays: z.number().int().positive().optional(),
  })
  .refine((v) => Boolean(v.variantId) !== Boolean(v.comboId), { message: 'cart.invalidItem' });

/** Add a variant or combo (merging with an identical line). Throws DomainError on unavailable/stock limits. */
/** Catalog/analytics item id: variant SKU, or `combo-<slug>` (same ids as the product feeds). */
export const comboFeedId = (slug: string) => `combo-${slug}`;
export type AddedItem = { id: string; name: string; pricePaise: number; qty: number };

export async function addToCart(owner: CartOwner, raw: unknown): Promise<{ count: number; newGuestToken: string | null; added: AddedItem }> {
  const parsed = addToCartInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('cart.invalidItem');
  const input = parsed.data;
  const { checkout, features, subscription } = await getSettings('checkout', 'features', 'subscription');

  const isSubscription = Boolean(input.subscribeDays) && input.variantId !== undefined;
  if (isSubscription) {
    if (!features.subscriptions) throw new DomainError('cart.subscriptionsOff');
    if (!subscription.intervalsDays.includes(input.subscribeDays!)) throw new DomainError('cart.invalidItem');
  }

  return db.$transaction(async (tx) => {
    let available: number;
    let added: AddedItem;
    if (input.variantId) {
      const v = await tx.variant.findUnique({ where: { id: input.variantId }, include: { product: { select: { status: true, deletedAt: true, nameEn: true } } } });
      if (!v || !variantLive(v)) throw new DomainError('cart.unavailable');
      available = v.stock;
      added = { id: v.sku, name: `${v.product.nameEn} ${v.label}`, pricePaise: v.pricePaise, qty: input.qty };
    } else {
      const c = await tx.combo.findUnique({ where: { id: input.comboId! }, include: { items: { include: { variant: { include: { product: { select: { status: true, deletedAt: true } } } } } } } });
      if (!c || !c.isActive || c.deletedAt || !c.items.length || c.items.some((i) => !variantLive(i.variant))) throw new DomainError('cart.unavailable');
      available = Math.min(...c.items.map((i) => Math.floor(i.variant.stock / i.qty)));
      added = { id: comboFeedId(c.slug), name: c.nameEn, pricePaise: c.pricePaise, qty: input.qty };
    }
    if (available <= 0) throw new DomainError('cart.outOfStock');

    const { cart, newGuestToken } = await openOrCreateCart(owner, tx);
    const existing = await tx.cartItem.findFirst({
      where: { cartId: cart.id, variantId: input.variantId ?? null, comboId: input.comboId ?? null, isSubscription },
    });
    const wanted = (existing?.qty ?? 0) + input.qty;
    const max = Math.min(checkout.maxQtyPerLine, available);
    if (wanted > max) throw new DomainError('cart.qtyLimit', { max });

    if (existing) await tx.cartItem.update({ where: { id: existing.id }, data: { qty: wanted } });
    else {
      await tx.cartItem.create({
        data: {
          cartId: cart.id, variantId: input.variantId ?? null, comboId: input.comboId ?? null, qty: input.qty,
          isSubscription, intervalDays: isSubscription ? input.subscribeDays! : null,
        },
      });
    }
    await tx.cart.update({ where: { id: cart.id }, data: { updatedAt: new Date(), abandonedNotified1hAt: null, abandonedNotified24hAt: null } });
    const agg = await tx.cartItem.aggregate({ where: { cartId: cart.id }, _sum: { qty: true } });
    return { count: agg._sum.qty ?? 0, newGuestToken, added };
  });
}

export const updateItemInput = z.object({ itemId: z.string().min(1).max(40), qty: z.number().int().min(0).max(100) });

/** Set a line's quantity; 0 removes it. Only lines in the owner's own open cart can be changed. */
export async function updateCartItem(owner: CartOwner, raw: unknown): Promise<{ count: number }> {
  const parsed = updateItemInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('cart.invalidItem');
  const { itemId, qty } = parsed.data;
  const { checkout } = await getSettings('checkout');
  const cart = await findOpenCart(owner);
  if (!cart) throw new DomainError('cart.notFound');
  const item = await db.cartItem.findFirst({ where: { id: itemId, cartId: cart.id }, include: itemInclude });
  if (!item) throw new DomainError('cart.notFound');
  if (qty === 0) await db.cartItem.delete({ where: { id: item.id } });
  else {
    if (qty > checkout.maxQtyPerLine) throw new DomainError('cart.qtyLimit', { max: checkout.maxQtyPerLine });
    const issue = issueFor({ ...item, qty });
    if (issue?.kind === 'LIMITED') throw new DomainError('cart.qtyLimit', { max: issue.available });
    if (issue && qty > item.qty) throw new DomainError('cart.outOfStock');
    await db.cartItem.update({ where: { id: item.id }, data: { qty } });
  }
  await db.cart.update({ where: { id: cart.id }, data: { updatedAt: new Date() } });
  return { count: await getCartCount(owner) };
}

export const couponInput = z.object({ code: z.string().trim().min(2).max(30).regex(/^[A-Za-z0-9_-]+$/, 'coupon.invalid') });

/** Store a coupon on the cart if it is valid for the current subtotal. Invalid codes are not stored. */
export async function applyCoupon(owner: CartOwner, raw: unknown, phone?: string | null): Promise<CouponState> {
  const parsed = couponInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('coupon.invalid');
  const cart = await findOpenCart(owner);
  if (!cart) throw new DomainError('cart.empty');
  const priced = await loadPricedCart(cart.id, { phone });
  const subtotal = priced?.view.totals?.subtotalPaise ?? 0;
  if (!subtotal) throw new DomainError('cart.empty');
  const state = await evaluateCartCoupon(parsed.data.code, subtotal, { userId: cart.userId, phone });
  if (state.applied) await db.cart.update({ where: { id: cart.id }, data: { couponCode: state.code } });
  const { couponId: _c, ...rest } = state;
  return rest;
}

export async function removeCoupon(owner: CartOwner): Promise<void> {
  const cart = await findOpenCart(owner);
  if (cart) await db.cart.update({ where: { id: cart.id }, data: { couponCode: null } });
}

export async function setCartPincode(owner: CartOwner, pincode: string): Promise<void> {
  if (!/^[1-9]\d{5}$/.test(pincode)) throw new DomainError('pincode.invalid');
  const cart = await findOpenCart(owner);
  if (cart) await db.cart.update({ where: { id: cart.id }, data: { pincode } });
}

/**
 * On login: move the guest cart's lines into the user's open cart (quantities add up, capped at the
 * per-line maximum), keep the guest coupon if the user cart has none, then delete the guest cart.
 */
export async function mergeGuestCart(userId: string, guestToken: string | null | undefined): Promise<void> {
  if (!guestToken) return;
  const { checkout } = await getSettings('checkout');
  await db.$transaction(async (tx) => {
    const guest = await tx.cart.findFirst({ where: { guestToken, userId: null, convertedAt: null }, include: { items: true } });
    if (!guest) return;
    const userCart = await tx.cart.findFirst({ where: { userId, convertedAt: null }, orderBy: { updatedAt: 'desc' }, include: { items: true } });
    if (!userCart) {
      // Adopt the guest cart as the user's cart.
      await tx.cart.update({ where: { id: guest.id }, data: { userId, guestToken: null } });
      return;
    }
    for (const gi of guest.items) {
      const same = userCart.items.find((ui) => ui.variantId === gi.variantId && ui.comboId === gi.comboId && ui.isSubscription === gi.isSubscription);
      if (same) await tx.cartItem.update({ where: { id: same.id }, data: { qty: Math.min(checkout.maxQtyPerLine, same.qty + gi.qty) } });
      else await tx.cartItem.update({ where: { id: gi.id }, data: { cartId: userCart.id } });
    }
    await tx.cart.update({
      where: { id: userCart.id },
      data: { couponCode: userCart.couponCode ?? guest.couponCode, pincode: userCart.pincode ?? guest.pincode, updatedAt: new Date() },
    });
    await tx.cart.delete({ where: { id: guest.id } });
  });
}

/** Internal for checkout: the owner's open cart id (or null). */
export async function openCartId(owner: CartOwner): Promise<string | null> {
  return (await findOpenCart(owner))?.id ?? null;
}

/**
 * One-tap reorder: put the items of a past order (the caller's own) back in the cart at today's prices.
 * Combos are re-added as combos. Items that are unavailable or out of stock are skipped and reported.
 */
export async function reorder(actor: { kind: 'USER'; userId: string }, orderNumber: string): Promise<{ added: number; skipped: Array<{ nameEn: string; nameHi: string }> }> {
  const order = await db.order.findUnique({
    where: { number: orderNumber },
    include: { items: { include: { combo: { include: { items: true } } } } },
  });
  if (!order || order.userId !== actor.userId) throw new DomainError('notFound');
  const owner: CartOwner = { userId: actor.userId };
  const wanted: Array<{ input: { variantId?: string; comboId?: string; qty: number }; nameEn: string; nameHi: string }> = [];
  const seenGroups = new Set<string>();
  for (const i of order.items) {
    if (i.comboId && i.comboGroup) {
      if (seenGroups.has(i.comboGroup)) continue;
      seenGroups.add(i.comboGroup);
      const per = i.combo?.items.find((ci) => ci.variantId === i.variantId)?.qty ?? 1;
      wanted.push({ input: { comboId: i.comboId, qty: Math.max(1, Math.round(i.qty / per)) }, nameEn: i.combo?.nameEn ?? i.nameEn, nameHi: i.combo?.nameHi ?? i.nameHi });
    } else if (i.variantId) {
      wanted.push({ input: { variantId: i.variantId, qty: i.qty }, nameEn: i.nameEn, nameHi: i.nameHi });
    }
  }
  let added = 0;
  const skipped: Array<{ nameEn: string; nameHi: string }> = [];
  for (const w of wanted) {
    try {
      await addToCart(owner, w.input);
      added++;
    } catch (e) {
      if (!(e instanceof DomainError)) throw e;
      const max = e.code === 'cart.qtyLimit' ? Number(e.details?.max ?? 0) : 0;
      if (max > 0) {
        // Add as many as allowed (stock / per-line limit) rather than nothing.
        const inCart = (await db.cartItem.findFirst({ where: { cart: { userId: actor.userId, convertedAt: null }, variantId: w.input.variantId ?? null, comboId: w.input.comboId ?? null } }))?.qty ?? 0;
        if (max > inCart) {
          await addToCart(owner, { ...w.input, qty: max - inCart });
          added++;
          continue;
        }
      }
      skipped.push({ nameEn: w.nameEn, nameHi: w.nameHi });
    }
  }
  return { added, skipped };
}

/**
 * Cron: queue abandoned-cart reminders for signed-in customers' carts idle for 1 h and again at 24 h
 * (guest carts have no verified phone). Opt-in is checked when the message is sent. Carts idle > 7 days are left alone.
 */
export async function scanAbandonedCarts(now = new Date()): Promise<number> {
  const h = 3_600_000;
  const base = { userId: { not: null }, convertedAt: null, items: { some: {} }, updatedAt: { gt: new Date(now.getTime() - 7 * 24 * h) } } satisfies Prisma.CartWhereInput;
  const [first, second] = await Promise.all([
    db.cart.findMany({ where: { ...base, updatedAt: { ...base.updatedAt, lt: new Date(now.getTime() - h) }, abandonedNotified1hAt: null }, select: { id: true, updatedAt: true }, take: 200 }),
    db.cart.findMany({ where: { ...base, updatedAt: { ...base.updatedAt, lt: new Date(now.getTime() - 24 * h) }, abandonedNotified1hAt: { not: null }, abandonedNotified24hAt: null }, select: { id: true, updatedAt: true }, take: 200 }),
  ]);
  for (const c of first) {
    await db.$transaction(async (tx) => {
      await tx.cart.update({ where: { id: c.id }, data: { abandonedNotified1hAt: now, updatedAt: c.updatedAt } }); // keep the idle clock
      await tx.job.create({ data: { type: 'cart.abandoned', payload: { cartId: c.id, stage: '1h' }, dedupeKey: `cart.abandoned:${c.id}:1h:${now.toISOString().slice(0, 13)}` } });
    });
  }
  for (const c of second) {
    await db.$transaction(async (tx) => {
      await tx.cart.update({ where: { id: c.id }, data: { abandonedNotified24hAt: now, updatedAt: c.updatedAt } });
      await tx.job.create({ data: { type: 'cart.abandoned', payload: { cartId: c.id, stage: '24h' }, dedupeKey: `cart.abandoned:${c.id}:24h:${now.toISOString().slice(0, 13)}` } });
    });
  }
  return first.length + second.length;
}
