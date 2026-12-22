import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '@/server/actor';
import { db } from '@/server/db';
import { mockWebhookSign, setPaymentProvider } from '@/server/providers/payment';
import { MemoryStorage, setStorage } from '@/server/providers/storage';
import { addToCart, applyCoupon, getCartCount, getCartView, mergeGuestCart, updateCartItem } from '@/server/services/cart.service';
import { placeOrder, quoteCheckout } from '@/server/services/checkout.service';
import { buildInvoiceData, getInvoicePdf } from '@/server/services/invoice.service';
import { cancelExpiredPendingOrders, getOrderForCustomer, transitionOrder } from '@/server/services/order.service';
import { handleRazorpayWebhook, mockPay } from '@/server/services/payment.service';
import { seedAll } from '../../prisma/seed-lib';
import { makeUser, resetDb } from './helpers';

const GUEST: Actor = { kind: 'GUEST' };
const SYSTEM: Actor = { kind: 'SYSTEM' };
const storage = new MemoryStorage();

const variantId = async (sku: string) => (await db.variant.findUniqueOrThrow({ where: { sku } })).id;
const comboId = async (slug: string) => (await db.combo.findUniqueOrThrow({ where: { slug } })).id;
const stockOf = async (sku: string) => (await db.variant.findUniqueOrThrow({ where: { sku } })).stock;

/** Fresh guest cart with the given items. */
async function guestCart(items: Array<{ sku?: string; combo?: string; qty?: number }>) {
  let token: string | null = null;
  for (const it of items) {
    const res = await addToCart(
      { guestToken: token },
      it.sku ? { variantId: await variantId(it.sku), qty: it.qty ?? 1 } : { comboId: await comboId(it.combo!), qty: it.qty ?? 1 },
    );
    token ??= res.newGuestToken;
  }
  return { guestToken: token! };
}

const address = (over: Record<string, unknown> = {}) => ({
  idempotencyKey: randomUUID(),
  name: 'Test Buyer',
  phone: '98765 43210',
  line1: '12 Lake View Road',
  pincode: '313001',
  city: 'Udaipur',
  stateCode: '08',
  paymentMethod: 'UPI',
  whatsappOptIn: false,
  ...over,
});

beforeAll(async () => {
  await resetDb();
  await seedAll(db, { devExtras: true });
  setStorage(storage);
  setPaymentProvider(undefined); // mock (PAYMENT_PROVIDER unset in tests)
});
afterAll(() => db.$disconnect());
beforeEach(async () => {
  await db.variant.updateMany({ data: { stock: 100 } });
});

describe('cart', () => {
  it('adds, merges identical lines, enforces stock and per-line limits', async () => {
    const owner = await guestCart([{ sku: 'JP-1KG' }, { sku: 'JP-1KG', qty: 2 }]);
    const view = await getCartView(owner);
    expect(view.lines).toHaveLength(1);
    expect(view.count).toBe(3);
    expect(view.totals!.subtotalPaise).toBe(3 * 9500);

    await expect(addToCart(owner, { variantId: await variantId('JP-1KG'), qty: 8 })).rejects.toMatchObject({ code: 'cart.qtyLimit' });
    await db.variant.update({ where: { sku: 'JP-1KG' }, data: { stock: 2 } });
    const limited = await getCartView(owner);
    expect(limited.hasIssues).toBe(true);
    expect(limited.lines[0]!.issue).toEqual({ kind: 'LIMITED', available: 2 });

    await updateCartItem(owner, { itemId: view.lines[0]!.id, qty: 0 });
    expect(await getCartCount(owner)).toBe(0);
  });

  it('rejects coming-soon products and someone else’s cart lines', async () => {
    const oil = await db.product.findUniqueOrThrow({ where: { slug: 'kachi-ghani-mustard-oil' }, include: { variants: true } });
    expect(oil.variants).toHaveLength(0);
    const a = await guestCart([{ sku: 'PS-1KG' }]);
    const b = await guestCart([{ sku: 'PS-1KG' }]);
    const line = (await getCartView(a)).lines[0]!;
    await expect(updateCartItem(b, { itemId: line.id, qty: 5 })).rejects.toMatchObject({ code: 'cart.notFound' });
  });

  it('applies a valid coupon and refuses one below its minimum order', async () => {
    const small = await guestCart([{ sku: 'PS-1KG' }]); // ₹70 < ₹299 minimum
    expect(await applyCoupon(small, { code: 'test10' })).toMatchObject({ applied: false, rejection: 'MIN_ORDER' });
    const big = await guestCart([{ sku: 'JP-1KG', qty: 4 }]); // ₹380
    expect(await applyCoupon(big, { code: 'TEST10' })).toMatchObject({ applied: true, discountPaise: 3800 });
    expect((await getCartView(big)).totals!.discountPaise).toBe(3800);
  });

  it('merges a guest cart into the user cart on login', async () => {
    const user = await makeUser('CUSTOMER', '+919800000101');
    await addToCart({ userId: user.id }, { variantId: await variantId('JP-1KG') });
    const guest = await guestCart([{ sku: 'JP-1KG' }, { sku: 'PS-1KG' }]);
    await mergeGuestCart(user.id, guest.guestToken);
    const view = await getCartView({ userId: user.id });
    expect(view.lines.map((l) => [l.label, l.qty])).toEqual([['1 kg', 2], ['1 kg', 1]]);
    expect(await getCartCount(guest)).toBe(0);
  });
});

describe('checkout quote', () => {
  it('local Udaipur: ₹30 up to ₹599, COD allowed; free delivery from the Family pack', async () => {
    const owner = await guestCart([{ sku: 'PS-1KG' }]);
    const q = await quoteCheckout(owner, { pincode: '313001', paymentMethod: 'COD' });
    expect(q.pincode!.deliveryType).toBe('LOCAL');
    expect(q.cod.allowed).toBe(true);
    expect(q.cart.totals!.deliveryFeePaise).toBe(3000);
    expect(q.cart.totals!.codFeePaise).toBe(4900);
    expect(q.cart.totals!.grandTotalPaise).toBe(7000 + 3000 + 4900);

    const fam = await guestCart([{ combo: 'family-monthly-pack' }]);
    const qf = await quoteCheckout(fam, { pincode: '400001', paymentMethod: 'UPI' });
    expect(qf.cart.totals!.deliveryFeePaise).toBe(0);
  });

  it('COD is refused outside Udaipur/Ahmedabad and over ₹3,000', async () => {
    const owner = await guestCart([{ sku: 'JP-1KG' }]);
    expect((await quoteCheckout(owner, { pincode: '302001', paymentMethod: 'COD' })).cod).toMatchObject({ allowed: false, reason: 'REGION_NOT_ALLOWED' });
    expect((await quoteCheckout(owner, { pincode: '380015', paymentMethod: 'COD' })).cod.allowed).toBe(true);
    const big = await guestCart([{ sku: 'JP-1KG', qty: 10 }, { sku: 'DK-1KG', qty: 10 }, { sku: 'BS-1KG', qty: 10 }]); // ₹3,150
    expect((await quoteCheckout(big, { pincode: '380015', paymentMethod: 'COD' })).cod).toMatchObject({ allowed: false, reason: 'OVER_LIMIT' });
  });
});

describe('place order', () => {
  it('COD order: PLACED immediately, stock reserved, invoice issued (intra-state CGST+SGST), cart converted', async () => {
    const owner = await guestCart([{ sku: 'JP-1KG', qty: 2 }, { sku: 'PS-1KG' }]);
    const before = await stockOf('JP-1KG');
    const res = await placeOrder(GUEST, owner, address({ paymentMethod: 'COD', whatsappOptIn: true }));
    expect(res.status).toBe('PLACED');
    expect(res.orderNumber).toMatch(/^VN-\d{4}-\d{6}$/);
    expect(await stockOf('JP-1KG')).toBe(before - 2);
    expect(await getCartCount(owner)).toBe(0);

    const order = await db.order.findUniqueOrThrow({ where: { id: res.orderId }, include: { items: true, invoice: true, events: true } });
    expect(order.isInterState).toBe(false);
    expect(order.igstPaise).toBe(0);
    expect(order.cgstPaise + order.sgstPaise).toBe(order.taxTotalPaise);
    expect(order.codFeePaise).toBe(4900);
    expect(order.deliveryFeePaise).toBe(3000); // ₹489 is not above the ₹599 local threshold
    expect(order.invoice!.number).toMatch(/^VN\/\d{4}-\d{2}\/00001$/);
    expect(order.events.map((e) => e.to)).toEqual(['PENDING_PAYMENT', 'PLACED']);
    expect(await db.whatsAppOptIn.count({ where: { phone: '+919876543210' } })).toBe(1);
    expect(await db.job.count({ where: { type: 'order.placed', dedupeKey: `order.placed:${order.id}` } })).toBe(1);

    const inv = await buildInvoiceData(order.id);
    expect(inv.isInterState).toBe(false);
    expect(inv.seller.fssai).toBe('12222042000293');
    expect(inv.lines.at(-1)!.description).toBe('COD charges');
    expect(inv.lines.reduce((a, l) => a + l.totalPaise, 0)).toBe(order.grandTotalPaise);
    expect(inv.totals.cgstPaise + inv.totals.sgstPaise).toBe(order.taxTotalPaise);
  });

  it('is idempotent on the idempotency key', async () => {
    const owner = await guestCart([{ sku: 'PS-1KG' }]);
    const input = address({ paymentMethod: 'COD' });
    const a = await placeOrder(GUEST, owner, input);
    const b = await placeOrder(GUEST, owner, input);
    expect(b.replayed).toBe(true);
    expect(b.orderNumber).toBe(a.orderNumber);
    expect(await db.order.count({ where: { idempotencyKey: input.idempotencyKey } })).toBe(1);
  });

  it('refuses COD outside the allowed regions and orders that would oversell', async () => {
    const owner = await guestCart([{ sku: 'PS-1KG' }]);
    await expect(placeOrder(GUEST, owner, address({ paymentMethod: 'COD', pincode: '400001', city: 'Mumbai', stateCode: '27' })))
      .rejects.toMatchObject({ code: 'checkout.codNotAllowed' });
    await db.variant.update({ where: { sku: 'PS-1KG' }, data: { stock: 0 } });
    await expect(placeOrder(GUEST, owner, address())).rejects.toMatchObject({ code: 'checkout.cartChanged' });
  });

  it('prepaid inter-state order with combo + coupon: pending → paid via mock gateway → PLACED → CONFIRMED with IGST invoice', async () => {
    const owner = await guestCart([{ combo: 'healthy-kitchen-starter-kit' }, { sku: 'JP-1KG' }]);
    await applyCoupon(owner, { code: 'TEST10' });
    const res = await placeOrder(GUEST, owner, address({ pincode: '400001', city: 'Mumbai', stateCode: '27', paymentMethod: 'UPI' }));
    expect(res.status).toBe('PENDING_PAYMENT');
    expect(res.payment).toMatchObject({ provider: 'mock', currency: 'INR', method: 'upi' });
    expect(await getCartCount(owner)).toBeGreaterThan(0); // cart kept until payment succeeds

    const access = { actor: GUEST, guestOrderIds: [res.orderId] };
    await mockPay(access, res.orderNumber, 'fail');
    expect((await db.order.findUniqueOrThrow({ where: { id: res.orderId } })).status).toBe('PENDING_PAYMENT');
    const paid = await mockPay(access, res.orderNumber, 'success');
    expect(paid.alreadyPaid).toBe(false);

    const order = await db.order.findUniqueOrThrow({ where: { id: res.orderId }, include: { items: true, invoice: true, payments: true } });
    expect(order.status).toBe('CONFIRMED'); // prepaid: PLACED on payment, then auto-confirmed (Setting shipping.autoConfirmPrepaid)
    expect(await db.job.count({ where: { dedupeKey: `shipment.create:${order.id}` } })).toBe(1);
    expect(order.isInterState).toBe(true);
    expect(order.cgstPaise + order.sgstPaise).toBe(0);
    expect(order.igstPaise).toBe(order.taxTotalPaise);
    expect(order.discountPaise).toBeGreaterThan(0);
    expect(order.items.filter((i) => i.comboId).length).toBeGreaterThan(1); // combo invoiced per component
    expect(order.items.reduce((a, i) => a + i.discountPaise, 0)).toBe(order.discountPaise);
    expect(order.payments[0]!.status).toBe('CAPTURED');
    expect(await getCartCount(owner)).toBe(0);
    expect(await db.couponRedemption.count({ where: { orderId: order.id } })).toBe(1);

    const pdf = await getInvoicePdf(access, order.number);
    expect(Buffer.from(pdf!.bytes.slice(0, 5)).toString()).toBe('%PDF-');
    expect(storage.files.size).toBeGreaterThan(0);
    expect(await getInvoicePdf({ actor: GUEST, guestOrderIds: [] }, order.number)).toBeNull();
    expect(await getOrderForCustomer({ actor: GUEST }, order.number)).toBeNull();
  });

  it('webhook payment.captured is verified and idempotent; duplicate deliveries are ignored', async () => {
    const owner = await guestCart([{ sku: 'BS-1KG' }]);
    const res = await placeOrder(GUEST, owner, address({ paymentMethod: 'CARD' }));
    const pay = res.payment!;
    const body = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_test_1', order_id: pay.providerOrderId, amount: pay.amountPaise, method: 'card' } } },
    });
    await expect(handleRazorpayWebhook(body, 'bad', 'evt_1')).rejects.toMatchObject({ code: 'webhook.badSignature' });
    expect(await handleRazorpayWebhook(body, mockWebhookSign(body), 'evt_1')).toBe('ok');
    expect(await handleRazorpayWebhook(body, mockWebhookSign(body), 'evt_1')).toBe('duplicate');
    const order = await db.order.findUniqueOrThrow({ where: { id: res.orderId } });
    expect(order.status).toBe('CONFIRMED');
    expect(order.paymentMethod).toBe('CARD');
    expect(await db.orderStatusEvent.count({ where: { orderId: order.id, to: 'PLACED' } })).toBe(1);
  });

  it('expired unpaid orders are cancelled and stock is released once', async () => {
    const owner = await guestCart([{ sku: 'DG-1KG', qty: 3 }]);
    const before = await stockOf('DG-1KG');
    const res = await placeOrder(GUEST, owner, address());
    expect(await stockOf('DG-1KG')).toBe(before - 3);
    await db.order.update({ where: { id: res.orderId }, data: { createdAt: new Date(Date.now() - 31 * 60_000) } });
    expect(await cancelExpiredPendingOrders(SYSTEM)).toBe(1);
    expect(await cancelExpiredPendingOrders(SYSTEM)).toBe(0);
    expect(await stockOf('DG-1KG')).toBe(before);
    await expect(mockPay({ actor: GUEST, guestOrderIds: [res.orderId] }, res.orderNumber, 'success')).rejects.toMatchObject({ code: 'payment.notPending' });
  });

  it('COD orders cannot be confirmed without customer confirmation unless staff override with a note', async () => {
    const staff = await makeUser('STAFF', '+919800000102');
    const actor: Actor = { kind: 'USER', userId: staff.id, role: 'STAFF' };
    const owner = await guestCart([{ sku: 'PS-1KG' }]);
    const res = await placeOrder(GUEST, owner, address({ paymentMethod: 'COD' }));
    await expect(transitionOrder(actor, { orderId: res.orderId, to: 'CONFIRMED' })).rejects.toMatchObject({ code: 'order.codNotConfirmed' });
    await expect(transitionOrder({ kind: 'GUEST' }, { orderId: res.orderId, to: 'CANCELLED' })).rejects.toThrow('Forbidden');
    await transitionOrder(actor, { orderId: res.orderId, to: 'CONFIRMED', overrideCodConfirmation: true, note: 'Confirmed by phone call' });
    expect((await db.order.findUniqueOrThrow({ where: { id: res.orderId } })).status).toBe('CONFIRMED');
  });
});
