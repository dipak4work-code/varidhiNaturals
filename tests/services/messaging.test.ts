import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '@/server/actor';
import { db } from '@/server/db';
import { JOB_HANDLERS } from '@/server/jobs/handlers';
import { runDueJobs } from '@/server/jobs/runner';
import { codPayload } from '@/server/messaging/templates';
import { setCapiSender } from '@/server/providers/analytics/meta-capi';
import { ConsoleEmail, setEmail } from '@/server/providers/email';
import { ConsoleWhatsApp, MOCK_WHATSAPP_SECRET, setWhatsApp } from '@/server/providers/messaging';
import { setPaymentProvider } from '@/server/providers/payment';
import { MemoryStorage, setStorage } from '@/server/providers/storage';
import { addToCart, scanAbandonedCarts } from '@/server/services/cart.service';
import { placeOrder } from '@/server/services/checkout.service';
import { handleInboundWhatsApp, hasWhatsAppOptIn } from '@/server/services/messaging.service';
import { seedAll } from '../../prisma/seed-lib';
import { makeUser, resetDb } from './helpers';

let wa: ConsoleWhatsApp;
let mail: ConsoleEmail;
let phoneSeq = 0;

const variantId = async (sku: string) => (await db.variant.findUniqueOrThrow({ where: { sku } })).id;
const statusOf = async (id: string) => (await db.order.findUniqueOrThrow({ where: { id } })).status;
const ctx = { id: 'test', attempts: 1 };

async function codOrder(opts: { optIn?: boolean; email?: string; adConsent?: boolean; method?: string } = {}) {
  const phone = `+91982903${String(++phoneSeq).padStart(4, '0')}`;
  const user = await makeUser('CUSTOMER', phone);
  const actor: Actor = { kind: 'USER', userId: user.id, role: 'CUSTOMER' };
  await addToCart({ userId: user.id }, { variantId: await variantId('JP-1KG'), qty: 1 });
  const res = await placeOrder(actor, { userId: user.id }, {
    idempotencyKey: randomUUID(), name: 'Meera Shah', phone, email: opts.email, line1: '4 Fatehsagar Road',
    pincode: '313001', city: 'Udaipur', stateCode: '08', paymentMethod: opts.method ?? 'COD', whatsappOptIn: opts.optIn ?? true, locale: 'hi',
  }, { adConsent: opts.adConsent });
  return { ...res, phone, user };
}

const inbound = (body: Record<string, unknown>, secret = MOCK_WHATSAPP_SECRET) =>
  handleInboundWhatsApp(JSON.stringify(body), new Headers({ 'x-webhook-secret': secret }));

beforeAll(async () => {
  await resetDb();
  await seedAll(db, { devExtras: true });
  setStorage(new MemoryStorage());
  setPaymentProvider(undefined);
  process.env.OWNER_ALERT_EMAIL = 'owner@example.com';
});
afterAll(async () => {
  setWhatsApp(undefined);
  setEmail(undefined);
  setCapiSender(undefined);
  await db.$disconnect();
});
beforeEach(async () => {
  wa = new ConsoleWhatsApp();
  mail = new ConsoleEmail();
  setWhatsApp(wa);
  setEmail(mail);
  await db.variant.updateMany({ data: { stock: 100 } });
  await db.job.deleteMany();
});

describe('order messages and COD confirmation', () => {
  it('COD order: Hindi cod_confirm with YES/NO buttons, customer + owner email; "हाँ जी" confirms', async () => {
    const { orderId, orderNumber, phone } = await codOrder({ email: 'meera@example.com' });
    await runDueJobs(JOB_HANDLERS);
    expect(wa.sent).toHaveLength(1);
    expect(wa.sent[0]).toMatchObject({ to: phone, template: 'cod_confirm', language: 'hi', quickReplyPayloads: [codPayload('YES', orderId), codPayload('NO', orderId)] });
    expect(wa.sent[0]!.bodyParams).toEqual(['Meera', orderNumber, expect.stringContaining('₹')]);
    expect(mail.sent.map((m) => m.to).sort()).toEqual(['meera@example.com', 'owner@example.com']);

    // Retried job does not double-send.
    await JOB_HANDLERS['order.placed']!({ orderId }, ctx);
    expect(wa.sent).toHaveLength(1);
    expect(mail.sent).toHaveLength(2);

    await expect(inbound({ from: phone, text: 'हाँ जी', id: 'wamid-1' }, 'wrong')).rejects.toMatchObject({ code: 'webhook.badSignature' });
    expect(await inbound({ from: phone, text: 'हाँ जी', id: 'wamid-1' })).toEqual({ handled: 1 });
    expect(await inbound({ from: phone, text: 'हाँ जी', id: 'wamid-1' })).toEqual({ handled: 0 }); // duplicate delivery
    expect(await statusOf(orderId)).toBe('CONFIRMED');
    expect((await db.order.findUniqueOrThrow({ where: { id: orderId } })).codConfirmedAt).not.toBeNull();

    await runDueJobs(JOB_HANDLERS); // cod_confirmed + courier booking
    expect(wa.sent.map((m) => m.template)).toEqual(['cod_confirm', 'cod_confirmed']);
    expect(await db.shipment.count({ where: { orderId } })).toBe(1);
  });

  it('NO button cancels the order, releases stock and sends order_cancelled', async () => {
    const { orderId, phone } = await codOrder();
    await runDueJobs(JOB_HANDLERS);
    const before = (await db.variant.findUniqueOrThrow({ where: { sku: 'JP-1KG' } })).stock;
    await inbound({ from: phone, payload: codPayload('NO', orderId), text: 'No, cancel' });
    expect(await statusOf(orderId)).toBe('CANCELLED');
    expect((await db.variant.findUniqueOrThrow({ where: { sku: 'JP-1KG' } })).stock).toBe(before + 1);
    await runDueJobs(JOB_HANDLERS);
    expect(wa.sent.map((m) => m.template)).toEqual(['cod_confirm', 'order_cancelled']);
  });

  it('a button for someone else’s order is ignored', async () => {
    const a = await codOrder();
    const b = await codOrder();
    await inbound({ from: b.phone, payload: codPayload('NO', a.orderId) });
    expect(await statusOf(a.orderId)).toBe('PLACED');
  });

  it('no opt-in: nothing sent, a SKIPPED_NO_OPTIN row is logged, owner is told to call', async () => {
    const { orderId } = await codOrder({ optIn: false });
    await runDueJobs(JOB_HANDLERS);
    expect(wa.sent).toHaveLength(0);
    expect(await db.messageLog.findFirst({ where: { orderId, channel: 'WHATSAPP' } })).toMatchObject({ status: 'SKIPPED_NO_OPTIN', template: 'cod_confirm' });
    expect(mail.sent[0]!.text).toMatch(/did NOT opt in/);
  });

  it('STOP revokes opt-in, START restores it', async () => {
    const { phone } = await codOrder();
    expect(await hasWhatsAppOptIn(phone)).toBe(true);
    await inbound({ from: phone, text: 'STOP' });
    expect(await hasWhatsAppOptIn(phone)).toBe(false);
    await inbound({ from: phone, text: 'बंद' });
    expect(await hasWhatsAppOptIn(phone)).toBe(false);
    await inbound({ from: phone, text: 'start' });
    expect(await hasWhatsAppOptIn(phone)).toBe(true);
  });
});

describe('follow-ups', () => {
  it('review request names an unreviewed product; reorder reminder skips when a newer order exists', async () => {
    const { orderId, user } = await codOrder();
    await db.order.update({ where: { id: orderId }, data: { status: 'DELIVERED' } });
    await JOB_HANDLERS['review.request']!({ orderId }, ctx);
    expect(wa.sent.at(-1)).toMatchObject({ template: 'review_request', urlButtonParam: 'jaggery-powder' });

    const product = await db.variant.findUniqueOrThrow({ where: { sku: 'JP-1KG' } });
    await db.review.create({ data: { userId: user.id, productId: product.productId, rating: 5, status: 'PENDING', authorName: 'Meera', text: 'Good' } });
    await db.messageLog.deleteMany({ where: { orderId } });
    const n = wa.sent.length;
    await JOB_HANDLERS['review.request']!({ orderId }, ctx);
    expect(wa.sent).toHaveLength(n); // already reviewed

    await JOB_HANDLERS['reorder.reminder']!({ orderId }, ctx);
    expect(wa.sent.at(-1)!.template).toBe('reorder_reminder');
    await db.messageLog.deleteMany({ where: { orderId } });
    await addToCart({ userId: user.id }, { variantId: await variantId('JP-1KG'), qty: 1 });
    await placeOrder({ kind: 'USER', userId: user.id, role: 'CUSTOMER' }, { userId: user.id }, {
      idempotencyKey: randomUUID(), name: 'Meera Shah', phone: user.phone, line1: '4 Fatehsagar Road',
      pincode: '313001', city: 'Udaipur', stateCode: '08', paymentMethod: 'COD', whatsappOptIn: true,
    });
    const m = wa.sent.length;
    await JOB_HANDLERS['reorder.reminder']!({ orderId }, ctx);
    expect(wa.sent).toHaveLength(m);
  });

  it('abandoned cart: signed-in idle cart is queued once per stage and messaged', async () => {
    const phone = '+919829099001';
    const user = await makeUser('CUSTOMER', phone);
    await db.whatsAppOptIn.create({ data: { phone, userId: user.id, source: 'test' } });
    await addToCart({ userId: user.id }, { variantId: await variantId('JP-1KG'), qty: 2 });
    const now = new Date(Date.now() + 2 * 3_600_000);
    expect(await scanAbandonedCarts(now)).toBe(1);
    expect(await scanAbandonedCarts(now)).toBe(0);
    await runDueJobs(JOB_HANDLERS);
    expect(wa.sent).toEqual([expect.objectContaining({ to: phone, template: 'abandoned_cart', bodyParams: ['there', expect.stringContaining('Jaggery')] })]);
    expect(await scanAbandonedCarts(new Date(Date.now() + 25 * 3_600_000))).toBe(1);
  });

  it('Meta CAPI purchase is sent only with marketing consent, event_id = order number', async () => {
    const bodies: unknown[] = [];
    setCapiSender(async (b) => void bodies.push(b));
    const yes = await codOrder({ adConsent: true });
    await codOrder({ adConsent: false });
    await runDueJobs(JOB_HANDLERS);
    expect(bodies).toHaveLength(1);
    expect(JSON.stringify(bodies[0])).toContain(yes.orderNumber);
    expect(JSON.stringify(bodies[0])).not.toContain(yes.phone); // hashed
  });
});
