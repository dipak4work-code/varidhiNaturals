import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '@/server/actor';
import { db } from '@/server/db';
import { JOB_HANDLERS } from '@/server/jobs/handlers';
import { runDueJobs } from '@/server/jobs/runner';
import { setPaymentProvider } from '@/server/providers/payment';
import { MOCK_COURIER_TOKEN } from '@/server/providers/shipping';
import { MemoryStorage, setStorage } from '@/server/providers/storage';
import { updateSetting } from '@/server/settings';
import { deleteAddress, listAddresses, saveAddress } from '@/server/services/address.service';
import { addToCart, getCartView, reorder } from '@/server/services/cart.service';
import { placeOrder } from '@/server/services/checkout.service';
import { linkGuestOrdersToUser, listOrdersForUser, transitionOrder } from '@/server/services/order.service';
import { mockPay } from '@/server/services/payment.service';
import { listReviewableProducts, moderateReview, submitReview } from '@/server/services/review.service';
import { handleCourierWebhook, trackOrder } from '@/server/services/shipping.service';
import { createSubscription, updateSubscription } from '@/server/services/subscription.service';
import { seedAll } from '../../prisma/seed-lib';
import { makeUser, resetDb } from './helpers';

let staff: Actor;
let admin: Actor;

const variantId = async (sku: string) => (await db.variant.findUniqueOrThrow({ where: { sku } })).id;
const statusOf = async (id: string) => (await db.order.findUniqueOrThrow({ where: { id } })).status;

const addr = (over: Record<string, unknown> = {}) => ({
  idempotencyKey: randomUUID(), name: 'Meera Shah', phone: '98290 11111', line1: '4 Fatehsagar Road',
  pincode: '400001', city: 'Mumbai', stateCode: '27', paymentMethod: 'UPI', whatsappOptIn: true, ...over,
});

/** Place + pay an order for a user (prepaid → auto-confirmed). */
async function paidOrder(userId: string, sku = 'JP-1KG', qty = 1) {
  const actor: Actor = { kind: 'USER', userId, role: 'CUSTOMER' };
  await addToCart({ userId }, { variantId: await variantId(sku), qty });
  const res = await placeOrder(actor, { userId }, addr());
  await mockPay({ actor }, res.orderNumber, 'success');
  return { ...res, actor };
}

function courier(awb: string, status: string, at: string, key = MOCK_COURIER_TOKEN) {
  const body = JSON.stringify({ awb, current_status: status, current_timestamp: at, scans: [{ date: at, activity: status, location: 'Mumbai' }] });
  return handleCourierWebhook(body, new Headers({ 'x-api-key': key }));
}

beforeAll(async () => {
  await resetDb();
  await seedAll(db, { devExtras: true });
  setStorage(new MemoryStorage());
  setPaymentProvider(undefined);
  staff = { kind: 'USER', userId: (await makeUser('STAFF', '+919800000201')).id, role: 'STAFF' };
  admin = { kind: 'USER', userId: (await makeUser('ADMIN', '+919800000202')).id, role: 'ADMIN' };
});
afterAll(() => db.$disconnect());
beforeEach(async () => {
  await db.variant.updateMany({ data: { stock: 100 } });
});

describe('shipments and tracking', () => {
  it('prepaid order: confirmed → job books courier → webhooks advance to DELIVERED and queue follow-ups', async () => {
    const user = await makeUser('CUSTOMER', '+919829011111');
    const { orderId, orderNumber } = await paidOrder(user.id);
    expect(await statusOf(orderId)).toBe('CONFIRMED');

    expect(await runDueJobs(JOB_HANDLERS)).toEqual({ ran: 2, failed: 0 }); // order.placed message + shipment.create
    const shipment = await db.shipment.findFirstOrThrow({ where: { orderId } });
    expect(shipment).toMatchObject({ provider: 'mock', status: 'AWB_ASSIGNED', courier: 'Mock Express' });
    const awb = shipment.awb!;
    // Running again does not book twice.
    await JOB_HANDLERS['shipment.create']!({ orderId }, { id: 'x', attempts: 1 });
    expect(await db.shipment.count({ where: { orderId } })).toBe(1);

    await expect(courier(awb, 'IN TRANSIT', '2026-12-10 10:00', 'wrong')).rejects.toMatchObject({ code: 'webhook.badSignature' });
    expect(await courier(awb, 'IN TRANSIT', '2026-12-10 10:00')).toBe('ok');
    expect(await courier(awb, 'IN TRANSIT', '2026-12-10 10:00')).toBe('duplicate');
    expect(await statusOf(orderId)).toBe('SHIPPED');
    const timeline = (await db.orderStatusEvent.findMany({ where: { orderId }, orderBy: { at: 'asc' } })).map((e) => e.to);
    expect(timeline).toEqual(['PENDING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED']);

    await courier(awb, 'Out For Delivery', '2026-12-12 08:00');
    await courier(awb, 'DELIVERED', '2026-12-12 14:00');
    expect(await courier(awb, 'IN TRANSIT', '2026-12-11 09:00')).toBe('ok'); // late scan: ignored for status
    expect(await statusOf(orderId)).toBe('DELIVERED');
    expect(await db.job.count({ where: { dedupeKey: { in: [`review.request:${orderId}`, `reorder.reminder:${orderId}`] } } })).toBe(2);
    expect(await courier('UNKNOWN123', 'DELIVERED', 'x')).toBe('ignored');

    // Public tracking: needs the matching phone, returns no address.
    const view = await trackOrder({ orderNumber: orderNumber.toLowerCase(), phone: '+91 98290 11111' });
    expect(view).toMatchObject({ status: 'DELIVERED', city: 'Mumbai', shipment: { awb } });
    expect(JSON.stringify(view)).not.toContain('Fatehsagar');
    await expect(trackOrder({ orderNumber, phone: '9829099999' })).rejects.toMatchObject({ code: 'track.notFound' });
    await expect(trackOrder({ orderNumber: 'VN-2026-999999', phone: '9829011111' })).rejects.toMatchObject({ code: 'track.notFound' });
  });

  it('Udaipur COD order: staff confirm → local shipment without courier', async () => {
    const user = await makeUser('CUSTOMER', '+919829022222');
    const actor: Actor = { kind: 'USER', userId: user.id, role: 'CUSTOMER' };
    await addToCart({ userId: user.id }, { variantId: await variantId('PS-1KG') });
    const res = await placeOrder(actor, { userId: user.id }, addr({ paymentMethod: 'COD', pincode: '313001', city: 'Udaipur', stateCode: '08' }));
    expect(await statusOf(res.orderId)).toBe('PLACED'); // COD waits for confirmation
    await transitionOrder(staff, { orderId: res.orderId, to: 'CONFIRMED', overrideCodConfirmation: true, note: 'Called customer' });
    await runDueJobs(JOB_HANDLERS);
    expect(await db.shipment.findFirstOrThrow({ where: { orderId: res.orderId } })).toMatchObject({ provider: 'local', status: 'LOCAL_PENDING', awb: null });
  });

  it('failed jobs retry with backoff', async () => {
    const user = await makeUser('CUSTOMER', '+919829033333');
    await addToCart({ userId: user.id }, { variantId: await variantId('PS-1KG') });
    const res = await placeOrder({ kind: 'USER', userId: user.id, role: 'CUSTOMER' }, { userId: user.id }, addr({ paymentMethod: 'COD', pincode: '313001', city: 'Udaipur', stateCode: '08' }));
    await db.job.create({ data: { type: 'shipment.create', payload: { orderId: res.orderId } } }); // order still PLACED → not ready
    const r = await runDueJobs(JOB_HANDLERS);
    expect(r.failed).toBe(1);
    const job = await db.job.findFirstOrThrow({ where: { type: 'shipment.create', payload: { equals: { orderId: res.orderId } } } });
    expect(job).toMatchObject({ status: 'PENDING', attempts: 1 });
    expect(job.runAt.getTime()).toBeGreaterThan(Date.now());
    expect(job.lastError).toContain('shipment.orderNotReady');
  });
});

describe('account', () => {
  it('lists orders and reorders at today’s prices, skipping out-of-stock items', async () => {
    const user = await makeUser('CUSTOMER', '+919829044444');
    const { orderNumber, actor } = await paidOrder(user.id, 'DG-1KG', 2);
    expect((await listOrdersForUser(actor)).map((o) => o.number)).toEqual([orderNumber]);
    expect(await listOrdersForUser({ kind: 'GUEST' })).toEqual([]);

    expect(await reorder({ kind: 'USER', userId: user.id }, orderNumber)).toEqual({ added: 1, skipped: [] });
    expect((await getCartView({ userId: user.id })).lines.map((l) => [l.label, l.qty])).toEqual([['1 kg', 2]]);

    await db.cart.updateMany({ where: { userId: user.id }, data: { convertedAt: new Date() } });
    await db.variant.update({ where: { sku: 'DG-1KG' }, data: { stock: 0 } });
    const r = await reorder({ kind: 'USER', userId: user.id }, orderNumber);
    expect(r.added).toBe(0);
    expect(r.skipped[0]!.nameEn).toContain('Desi Gud');

    const other = await makeUser('CUSTOMER', '+919829044445');
    await expect(reorder({ kind: 'USER', userId: other.id }, orderNumber)).rejects.toMatchObject({ code: 'notFound' });
  });

  it('links earlier guest orders with the same phone after login', async () => {
    await addToCart({ guestToken: null }, { variantId: await variantId('PS-1KG') }).then(async ({ newGuestToken }) => {
      await placeOrder({ kind: 'GUEST' }, { guestToken: newGuestToken }, addr({ phone: '9829088888', paymentMethod: 'COD', pincode: '313001', city: 'Udaipur', stateCode: '08' }));
    });
    const user = await makeUser('CUSTOMER', '+919829088888');
    expect(await linkGuestOrdersToUser(user.id)).toBe(1);
    expect(await listOrdersForUser({ kind: 'USER', userId: user.id, role: 'CUSTOMER' })).toHaveLength(1);
    expect(await linkGuestOrdersToUser(user.id)).toBe(0);
  });

  it('manages addresses: first is default, default moves, other users cannot touch them', async () => {
    const user = await makeUser('CUSTOMER', '+919829055555');
    const actor: Actor = { kind: 'USER', userId: user.id, role: 'CUSTOMER' };
    const base = { name: 'Meera', phone: '9829055555', line1: '1 Lake Road', pincode: '313001', city: 'Udaipur', stateCode: '08' };
    const a = await saveAddress(actor, base);
    const b = await saveAddress(actor, { ...base, line1: '2 Hill Road', isDefault: true });
    expect(a.isDefault).toBe(true);
    let list = await listAddresses(actor);
    expect(list.map((x) => [x.line1, x.isDefault])).toEqual([['2 Hill Road', true], ['1 Lake Road', false]]);
    await expect(saveAddress(actor, { ...base, pincode: '12' })).rejects.toMatchObject({ code: 'address.invalid', details: { fields: ['pincode'] } });

    const intruder: Actor = { kind: 'USER', userId: (await makeUser('CUSTOMER', '+919829055556')).id, role: 'CUSTOMER' };
    await expect(deleteAddress(intruder, b.id)).rejects.toThrow('address');
    await deleteAddress(actor, b.id);
    list = await listAddresses(actor);
    expect(list.map((x) => [x.line1, x.isDefault])).toEqual([['1 Lake Road', true]]);
    expect(list[0]!.state).toBe('Rajasthan');
  });
});

describe('reviews', () => {
  it('verified buyers only, pending until approved, one per product, banned claims cannot be approved', async () => {
    const user = await makeUser('CUSTOMER', '+919829066666');
    const actor: Actor = { kind: 'USER', userId: user.id, role: 'CUSTOMER' };
    const review = { productSlug: 'jaggery-powder', rating: 5, text: 'Lovely taste in my morning tea.', authorName: 'Meera' };
    await expect(submitReview(actor, review)).rejects.toMatchObject({ code: 'review.notVerified' });

    const { orderId } = await paidOrder(user.id);
    await expect(submitReview(actor, review)).rejects.toMatchObject({ code: 'review.notVerified' }); // not delivered yet
    await db.order.update({ where: { id: orderId }, data: { status: 'DELIVERED' } });
    expect((await listReviewableProducts(actor)).map((p) => p.slug)).toEqual(['jaggery-powder']);

    const r = await submitReview(actor, review);
    expect(r).toMatchObject({ status: 'PENDING', city: 'Mumbai', orderId });
    await expect(submitReview(actor, review)).rejects.toMatchObject({ code: 'review.duplicate' });
    expect(await listReviewableProducts(actor)).toEqual([]);

    await expect(moderateReview(actor, { reviewId: r.id, decision: 'APPROVED' })).rejects.toThrow('Forbidden');
    await db.review.update({ where: { id: r.id }, data: { text: 'Totally organic and sugar-free!' } });
    await expect(moderateReview(staff, { reviewId: r.id, decision: 'APPROVED' })).rejects.toMatchObject({ code: 'review.bannedClaim' });
    await db.review.update({ where: { id: r.id }, data: { text: review.text } });
    expect((await moderateReview(staff, { reviewId: r.id, decision: 'APPROVED' })).status).toBe('APPROVED');
  });
});

describe('subscriptions (feature flag)', () => {
  it('are refused while disabled, and support skip/pause/resume/cancel when enabled', async () => {
    const user = await makeUser('CUSTOMER', '+919829077777');
    const actor: Actor = { kind: 'USER', userId: user.id, role: 'CUSTOMER' };
    const address = await saveAddress(actor, { name: 'Meera', phone: '9829077777', line1: '1 Lake Road', pincode: '313001', city: 'Udaipur', stateCode: '08' });
    const input = { variantId: await variantId('JP-1KG'), qty: 1, intervalDays: 30, addressId: address.id };
    await expect(createSubscription(actor, input)).rejects.toMatchObject({ code: 'subscription.disabled' });

    const features = (await db.setting.findUniqueOrThrow({ where: { key: 'features' } })).value as Record<string, boolean>;
    await updateSetting(admin, 'features', { ...features, subscriptions: true });
    try {
      const now = new Date('2026-12-10T00:00:00Z');
      const sub = await createSubscription(actor, input, now);
      expect(sub.nextRunAt.toISOString()).toBe('2027-01-09T00:00:00.000Z');
      await expect(createSubscription(actor, { ...input, intervalDays: 7 })).rejects.toMatchObject({ code: 'subscription.badInterval' });
      expect((await updateSubscription(actor, { id: sub.id, action: 'skip' })).nextRunAt.toISOString()).toBe('2027-02-08T00:00:00.000Z');
      expect((await updateSubscription(actor, { id: sub.id, action: 'pause' })).status).toBe('PAUSED');
      expect((await updateSubscription(actor, { id: sub.id, action: 'resume' })).status).toBe('ACTIVE');
      expect((await updateSubscription(actor, { id: sub.id, action: 'cancel' })).status).toBe('CANCELLED');
      await expect(updateSubscription(actor, { id: sub.id, action: 'resume' })).rejects.toMatchObject({ code: 'subscription.cancelled' });
      await expect(deleteAddress(actor, address.id)).rejects.toMatchObject({ code: 'address.inUse' });
    } finally {
      await updateSetting(admin, 'features', { ...features, subscriptions: false });
    }
  });
});

