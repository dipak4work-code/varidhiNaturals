import 'server-only';
import { z } from 'zod';
import { db } from '../db';
import { DomainError, type Actor } from '../actor';
import { audit } from '../audit';
import { codEligibility, type CodRejection } from '../rules/cod';
import { formatOrderNumber, istYear } from '../rules/numbering';
import { isInterState } from '../rules/tax';
import { rateLimit } from '../rate-limit';
import { getSettings } from '../settings';
import { couponUsesBy, evaluateCartCoupon, loadPricedCart, openCartId, type CartOwner, type CartView } from './cart.service';
import { nextCounter } from './counter';
import { checkPincode, type PincodeCheck } from './delivery.service';
import type { AddressSnapshot } from './invoice.service';
import { applyTransition } from './order.service';
import { startOnlinePayment, type CheckoutPayment } from './payment.service';
import { GST_STATES, normalizeIndianMobile } from '@/lib/india';
import type { Prisma } from '@/generated/prisma/client';

export const PAYMENT_CHOICES = ['UPI', 'CARD', 'NETBANKING', 'COD'] as const;
export type PaymentChoice = (typeof PAYMENT_CHOICES)[number];

export interface CheckoutQuote {
  pincode: PincodeCheck | null;
  stateCode: string | null;
  isInterState: boolean;
  cart: CartView;
  cod: { allowed: boolean; reason?: CodRejection | 'NO_PINCODE'; feePaise: number };
  canPlace: boolean;
  blocker?: 'EMPTY' | 'ISSUES' | 'NOT_SERVICEABLE' | 'NO_PINCODE' | 'COD_NOT_ALLOWED';
}

export const quoteInput = z.object({
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/).optional().or(z.literal('')),
  stateCode: z.string().refine((c) => c in GST_STATES).optional().or(z.literal('')),
  paymentMethod: z.enum(PAYMENT_CHOICES).default('UPI'),
  phone: z.string().optional(),
});

/** Live checkout summary as the customer fills the form (pincode → delivery type/fee, COD eligibility, GST split). */
export async function quoteCheckout(owner: CartOwner, raw: unknown): Promise<CheckoutQuote> {
  const input = quoteInput.parse(raw);
  const cartId = await openCartId(owner);
  const phone = input.phone ? normalizeIndianMobile(input.phone) : null;
  const pincode = input.pincode || null;
  const pc = pincode ? await checkPincode({ pincode }) : null;
  const { store, cod: codSettings } = await getSettings('store', 'cod');
  const stateCode = pc?.stateCode ?? (input.stateCode || null);
  const inter = stateCode ? isInterState(store.stateCode, stateCode) : false;
  const wantsCod = input.paymentMethod === 'COD';

  const base = cartId ? await loadPricedCart(cartId, { pincode, isInterState: inter, payByCod: false, phone }) : null;
  const emptyCart: CartView = { id: null, lines: [], count: 0, pincode, deliveryType: 'COURIER', coupon: null, totals: null, hasIssues: false, hasGiftBox: false };
  if (!base?.view.totals) {
    return { pincode: pc, stateCode, isInterState: inter, cart: base?.view ?? emptyCart, cod: { allowed: false, feePaise: codSettings.feePaise }, canPlace: false, blocker: base?.view.lines.length ? 'ISSUES' : 'EMPTY' };
  }

  let cod: CheckoutQuote['cod'] = { allowed: false, reason: 'NO_PINCODE', feePaise: codSettings.feePaise };
  if (pc?.serviceable) {
    const r = codEligibility({
      pincode: pc.pincode, deliveryType: pc.deliveryType, courierCodAvailable: pc.codAvailable,
      totalBeforeCodFeePaise: base.view.totals.grandTotalPaise, settings: codSettings,
    });
    cod = r.allowed ? { allowed: true, feePaise: r.feePaise } : { allowed: false, reason: r.reason, feePaise: codSettings.feePaise };
  }
  const priced = wantsCod && cod.allowed ? await loadPricedCart(cartId!, { pincode, isInterState: inter, payByCod: true, phone }) : base;
  const view = priced!.view;

  let blocker: CheckoutQuote['blocker'];
  if (view.hasIssues) blocker = 'ISSUES';
  else if (!pc) blocker = 'NO_PINCODE';
  else if (!pc.serviceable) blocker = 'NOT_SERVICEABLE';
  else if (wantsCod && !cod.allowed) blocker = 'COD_NOT_ALLOWED';
  return { pincode: pc, stateCode, isInterState: inter, cart: view, cod, canPlace: !blocker, blocker };
}

const optionalText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

export const placeOrderInput = z.object({
  idempotencyKey: z.string().uuid(),
  name: z.string().trim().min(2, 'name').max(80, 'name'),
  phone: z.string().transform((v, ctx) => {
    const p = normalizeIndianMobile(v);
    if (!p) ctx.addIssue({ code: 'custom', message: 'phone' });
    return p ?? '';
  }),
  email: z.string().trim().email('email').max(120).optional().or(z.literal('')).transform((v) => v || null),
  line1: z.string().trim().min(3, 'line1').max(120, 'line1'),
  line2: optionalText(120),
  landmark: optionalText(80),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'pincode'),
  city: z.string().trim().min(2, 'city').max(60, 'city'),
  stateCode: z.string().refine((c) => c in GST_STATES, 'stateCode'),
  paymentMethod: z.enum(PAYMENT_CHOICES),
  whatsappOptIn: z.boolean().default(false),
  locale: z.enum(['en', 'hi']).default('en'),
  giftMessage: optionalText(500),
  saveAddress: z.boolean().default(false),
});
export type PlaceOrderInput = z.input<typeof placeOrderInput>;

export interface PlaceOrderResult {
  orderId: string;
  orderNumber: string;
  status: string;
  /** Present for prepaid orders: what the browser needs to open the gateway. Null if the gateway call failed (retry from the order page). */
  payment: CheckoutPayment | null;
  /** True when this key had already produced an order (double submit). */
  replayed: boolean;
}

/**
 * Place an order from the caller's open cart. Idempotent on `idempotencyKey`.
 * In one transaction: re-price from the catalogue, reserve stock (conditional decrement), consume the coupon,
 * allocate the order number, write order + component lines + payment row, record WhatsApp consent, save address.
 * COD orders go straight to PLACED (invoice issued); prepaid orders wait in PENDING_PAYMENT until the gateway confirms.
 */
export async function placeOrder(actor: Actor, owner: CartOwner, raw: unknown, ctx: { ip?: string; adConsent?: boolean } = {}): Promise<PlaceOrderResult> {
  const parsed = placeOrderInput.safeParse(raw);
  if (!parsed.success) {
    throw new DomainError('checkout.invalid', { fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? i.message)))] });
  }
  const input = parsed.data;
  const userId = actor.kind === 'USER' ? actor.userId : null;

  const prior = await db.order.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (prior) {
    if (prior.phone !== input.phone) throw new DomainError('checkout.idempotencyConflict');
    return { orderId: prior.id, orderNumber: prior.number, status: prior.status, payment: null, replayed: true };
  }
  if (ctx.ip && !(await rateLimit(`checkout:ip:${ctx.ip}`, 10, 600))) throw new DomainError('rateLimited');

  const { features, store, tax, checkout } = await getSettings('features', 'store', 'tax', 'checkout');
  if (!userId && !features.guestCheckout) throw new DomainError('checkout.loginRequired');
  if (input.giftMessage && input.giftMessage.length > checkout.giftMessageMaxLength) throw new DomainError('checkout.invalid', { fields: ['giftMessage'] });

  const cartId = await openCartId(owner);
  if (!cartId) throw new DomainError('cart.empty');

  const pc = await checkPincode({ pincode: input.pincode });
  if (!pc.serviceable) throw new DomainError('checkout.notServiceable');
  const stateCode = pc.stateCode ?? input.stateCode;
  const inter = isInterState(store.stateCode, stateCode);
  const payByCod = input.paymentMethod === 'COD';

  const quote = await quoteCheckout(owner, { pincode: input.pincode, stateCode, paymentMethod: input.paymentMethod, phone: input.phone });
  if (quote.blocker === 'EMPTY') throw new DomainError('cart.empty');
  if (quote.blocker === 'ISSUES') throw new DomainError('checkout.cartChanged');
  if (payByCod && !quote.cod.allowed) throw new DomainError('checkout.codNotAllowed', { reason: quote.cod.reason });

  const address: AddressSnapshot = {
    name: input.name, phone: input.phone, line1: input.line1, line2: input.line2, landmark: input.landmark,
    city: pc.city ?? input.city, state: GST_STATES[stateCode]!, stateCode, pincode: input.pincode,
  };

  const order = await db.$transaction(async (tx) => {
    const priced = await loadPricedCart(cartId, { pincode: input.pincode, isInterState: inter, payByCod, phone: input.phone }, tx);
    const totals = priced?.view.totals;
    if (!priced || !totals || priced.view.hasIssues) throw new DomainError('checkout.cartChanged');

    // Coupon: re-validate inside the transaction and consume one use.
    let couponId: string | null = null;
    if (priced.view.coupon?.applied) {
      const c = await evaluateCartCoupon(priced.view.coupon.code, totals.subtotalPaise, { userId, phone: input.phone }, tx);
      if (!c.applied || c.discountPaise !== totals.discountPaise) throw new DomainError('checkout.couponChanged');
      couponId = c.couponId!;
      const coupon = await tx.coupon.findUniqueOrThrow({ where: { id: couponId } });
      const used = await tx.coupon.updateMany({
        where: { id: couponId, ...(coupon.usageLimit !== null ? { usedCount: { lt: coupon.usageLimit } } : {}) },
        data: { usedCount: { increment: 1 } },
      });
      if (used.count === 0) throw new DomainError('checkout.couponChanged');
      if (coupon.perUserLimit !== null && (await couponUsesBy(couponId, { userId, phone: input.phone }, tx)) >= coupon.perUserLimit) {
        throw new DomainError('checkout.couponChanged');
      }
    }

    // Component lines: variant id + names per SKU (combo components carry the combo id and a group key).
    const meta = new Map<string, { variantId: string; nameEn: string; nameHi: string; comboId: string | null }>();
    for (const r of priced.purchasableRows) {
      if (r.variant) {
        meta.set(`${r.id}:${r.variant.sku}`, { variantId: r.variant.id, nameEn: `${r.variant.product.nameEn} ${r.variant.label}`, nameHi: `${r.variant.product.nameHi} ${r.variant.label}`, comboId: null });
      } else {
        for (const ci of r.combo!.items) {
          meta.set(`${r.id}:${ci.variant.sku}`, { variantId: ci.variant.id, nameEn: `${ci.variant.product.nameEn} ${ci.variant.label}`, nameHi: `${ci.variant.product.nameHi} ${ci.variant.label}`, comboId: r.combo!.id });
        }
      }
    }

    // Reserve stock: conditional decrement per variant; any shortfall aborts the whole order.
    const needed = new Map<string, number>();
    for (const t of totals.taxLines) {
      const m = meta.get(`${t.lineKey}:${t.sku}`)!;
      needed.set(m.variantId, (needed.get(m.variantId) ?? 0) + t.qty);
    }
    for (const [variantId, qty] of needed) {
      const r = await tx.variant.updateMany({ where: { id: variantId, stock: { gte: qty } }, data: { stock: { decrement: qty } } });
      if (r.count === 0) throw new DomainError('checkout.outOfStock');
    }

    const now = new Date();
    const seq = await nextCounter(tx, 'order');
    const created = await tx.order.create({
      data: {
        number: formatOrderNumber(istYear(now), seq),
        userId, phone: input.phone, email: input.email,
        status: 'PENDING_PAYMENT',
        paymentMethod: input.paymentMethod,
        deliveryType: totals.deliveryType,
        subtotalPaise: totals.subtotalPaise,
        discountPaise: totals.discountPaise,
        deliveryFeePaise: totals.deliveryFeePaise,
        codFeePaise: totals.codFeePaise,
        feeGstRate: tax.feeGstRate,
        feeSacCode: tax.feeSacCode,
        taxTotalPaise: totals.taxTotalPaise,
        cgstPaise: totals.cgstPaise, sgstPaise: totals.sgstPaise, igstPaise: totals.igstPaise,
        grandTotalPaise: totals.grandTotalPaise,
        placeOfSupplyStateCode: stateCode,
        isInterState: inter,
        couponId,
        giftMessage: priced.view.hasGiftBox ? input.giftMessage : null,
        addressSnapshot: address as unknown as Prisma.InputJsonValue,
        whatsappOptIn: input.whatsappOptIn,
        locale: input.locale,
        adConsent: ctx.adConsent ?? false,
        idempotencyKey: input.idempotencyKey,
        cartId,
        createdAt: now,
        items: {
          create: totals.taxLines.map((t) => {
            const m = meta.get(`${t.lineKey}:${t.sku}`)!;
            return {
              variantId: m.variantId, comboId: m.comboId, comboGroup: m.comboId ? t.lineKey : null,
              nameEn: m.nameEn, nameHi: m.nameHi, sku: t.sku, hsnCode: t.hsnCode, gstRate: t.gstRate,
              unitPricePaise: Math.round(t.grossPaise / t.qty), qty: t.qty, lineTotalPaise: t.grossPaise,
              discountPaise: t.discountPaise, taxablePaise: t.taxablePaise, taxPaise: t.taxPaise,
            };
          }),
        },
        events: { create: { from: null, to: 'PENDING_PAYMENT', actorId: userId } },
        payments: {
          create: payByCod
            ? { provider: 'cod', method: 'COD', amountPaise: totals.grandTotalPaise }
            : { provider: process.env.PAYMENT_PROVIDER === 'razorpay' ? 'razorpay' : 'mock', amountPaise: totals.grandTotalPaise },
        },
      },
    });

    if (couponId) await tx.couponRedemption.create({ data: { couponId, orderId: created.id, userId, phone: input.phone } });
    if (input.whatsappOptIn) {
      const already = await tx.whatsAppOptIn.findFirst({ where: { phone: input.phone, revokedAt: null } });
      if (!already) await tx.whatsAppOptIn.create({ data: { phone: input.phone, userId, source: 'checkout' } });
    }
    if (userId && input.saveAddress) {
      const hasDefault = await tx.address.count({ where: { userId, isDefault: true } });
      const { state, ...rest } = address;
      await tx.address.create({ data: { userId, ...rest, state, isDefault: hasDefault === 0 } });
    }
    await audit(actor, 'order.place', 'Order', created.id, { after: { number: created.number, total: created.grandTotalPaise, method: input.paymentMethod } }, tx);

    // COD needs no gateway: the order is placed now (invoice issued, cart converted, notification queued).
    if (payByCod) await applyTransition(tx, actor, created.id, 'PLACED', { note: 'Cash on delivery' });
    return created;
  });

  if (payByCod) return { orderId: order.id, orderNumber: order.number, status: 'PLACED', payment: null, replayed: false };

  let payment: CheckoutPayment | null = null;
  try {
    payment = await startOnlinePayment({ actor, guestOrderIds: [order.id] }, order.number);
  } catch (e) {
    console.error('[checkout] gateway order create failed; customer can retry from the order page', e);
  }
  return { orderId: order.id, orderNumber: order.number, status: 'PENDING_PAYMENT', payment, replayed: false };
}

/** Default address + phone/name for prefilling checkout for a signed-in user. */
export async function getCheckoutPrefill(userId: string) {
  const [user, address] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { phone: true, name: true, email: true } }),
    db.address.findFirst({ where: { userId }, orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }] }),
  ]);
  return { user, address };
}
