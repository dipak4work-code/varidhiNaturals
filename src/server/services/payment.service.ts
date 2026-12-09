import 'server-only';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { db, type Tx } from '../db';
import { DomainError, NotFoundError, type Actor } from '../actor';
import { audit } from '../audit';
import { sha256 } from '../auth/crypto';
import { getPaymentProvider, mockSign } from '../providers/payment';
import { canTransition, type OrderStatusValue } from '../rules/order-status';
import { getSettings } from '../settings';
import { enqueueJob } from './job-queue';
import { canViewOrder, type OrderAccess } from './order-access';
import { applyTransition } from './order.service';
import type { Prisma } from '@/generated/prisma/client';

/** What the browser needs to open Razorpay Checkout (or the mock pay sheet). */
export interface CheckoutPayment {
  provider: 'razorpay' | 'mock';
  keyId: string | null;
  providerOrderId: string;
  amountPaise: number;
  currency: 'INR';
  orderNumber: string;
  method: 'upi' | 'card' | 'netbanking' | null;
  prefill: { name: string; contact: string; email: string | null };
}

const METHOD_MAP: Record<string, 'UPI' | 'CARD' | 'NETBANKING' | 'WALLET'> = {
  upi: 'UPI', card: 'CARD', netbanking: 'NETBANKING', wallet: 'WALLET',
};
const PREFERRED: Record<string, CheckoutPayment['method']> = { UPI: 'upi', CARD: 'card', NETBANKING: 'netbanking' };

async function appendRawEvent(tx: Tx, paymentId: string, event: unknown) {
  const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, select: { rawEvents: true } });
  const list = Array.isArray(p.rawEvents) ? p.rawEvents : [];
  await tx.payment.update({ where: { id: paymentId }, data: { rawEvents: [...list, event] as Prisma.InputJsonValue } });
}

/**
 * Create (or reuse) the gateway order for an unpaid prepaid order and return Checkout params.
 * Called right after placement and again from the order page's "Pay now" retry.
 */
export async function startOnlinePayment(access: OrderAccess, orderNumber: string): Promise<CheckoutPayment> {
  const order = await db.order.findUnique({ where: { number: orderNumber }, include: { payments: { orderBy: { createdAt: 'desc' } } } });
  if (!order || !canViewOrder(access, order)) throw new NotFoundError('order');
  if (order.status !== 'PENDING_PAYMENT') throw new DomainError('payment.notPending');
  const { checkout } = await getSettings('checkout');
  if (Date.now() - order.createdAt.getTime() > checkout.pendingPaymentMinutes * 60_000) throw new DomainError('payment.expired');

  const provider = getPaymentProvider();
  let payment = order.payments.find((p) => p.provider === provider.name && p.status !== 'CAPTURED');
  if (!payment) {
    payment = await db.payment.create({ data: { orderId: order.id, provider: provider.name, amountPaise: order.grandTotalPaise } });
  }
  let providerOrderId = payment.providerOrderId;
  if (!providerOrderId) {
    ({ providerOrderId } = await provider.createOrder({
      amountPaise: order.grandTotalPaise,
      receipt: order.number,
      notes: { orderNumber: order.number },
    }));
    await db.payment.update({ where: { id: payment.id }, data: { providerOrderId } });
  }
  const addr = order.addressSnapshot as { name?: string } | null;
  return {
    provider: provider.name,
    keyId: provider.publicKeyId,
    providerOrderId,
    amountPaise: order.grandTotalPaise,
    currency: 'INR',
    orderNumber: order.number,
    method: PREFERRED[order.paymentMethod] ?? null,
    prefill: { name: addr?.name ?? '', contact: order.phone, email: order.email },
  };
}

/**
 * Record a successful payment (from the Checkout handler or the `payment.captured` webhook — whichever comes first).
 * Idempotent: a compare-and-set on the payment status means only the first caller places the order.
 */
export async function markPaid(
  actor: Actor,
  input: { providerOrderId: string; providerPaymentId: string; signature?: string; method?: string; amountPaise?: number; rawEvent?: unknown },
): Promise<{ orderNumber: string; alreadyPaid: boolean }> {
  return db.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { providerOrderId: input.providerOrderId }, include: { order: true } });
    if (!payment) throw new NotFoundError('payment');
    const order = payment.order;

    const method = input.method ? METHOD_MAP[input.method] : undefined;
    const won = await tx.payment.updateMany({
      where: { id: payment.id, status: { in: ['CREATED', 'AUTHORIZED', 'FAILED'] } },
      data: { status: 'CAPTURED', providerPaymentId: input.providerPaymentId, signature: input.signature ?? payment.signature, ...(method ? { method } : {}) },
    });
    if (input.rawEvent) await appendRawEvent(tx, payment.id, input.rawEvent);
    if (won.count === 0) return { orderNumber: order.number, alreadyPaid: true };

    await audit(actor, 'payment.captured', 'Payment', payment.id, { after: { providerPaymentId: input.providerPaymentId, amount: input.amountPaise } }, tx);

    if (input.amountPaise !== undefined && input.amountPaise !== payment.amountPaise) {
      await tx.orderStatusEvent.create({ data: { orderId: order.id, from: order.status, to: order.status, note: `Amount mismatch: paid ${input.amountPaise}, expected ${payment.amountPaise}` } });
      await enqueueJob('owner.paymentMismatch', { orderId: order.id, paymentId: payment.id }, { dedupeKey: `paymismatch:${payment.id}` }, tx);
      return { orderNumber: order.number, alreadyPaid: false };
    }

    if (order.status === 'PENDING_PAYMENT') {
      if (method) await tx.order.update({ where: { id: order.id }, data: { paymentMethod: method } });
      await applyTransition(tx, actor, order.id, 'PLACED', { note: 'Payment received' });
      const { shipping } = await getSettings('shipping');
      if (shipping.autoConfirmPrepaid) await applyTransition(tx, actor, order.id, 'CONFIRMED', { note: 'Prepaid order confirmed automatically' });
    } else if (order.status === 'CANCELLED') {
      // Paid after the order expired and stock was released: flag for refund/manual handling.
      await tx.orderStatusEvent.create({ data: { orderId: order.id, from: 'CANCELLED', to: 'CANCELLED', note: 'Payment received after expiry — refund needed' } });
      await enqueueJob('owner.latePayment', { orderId: order.id, paymentId: payment.id }, { dedupeKey: `latepay:${payment.id}` }, tx);
    }
    return { orderNumber: order.number, alreadyPaid: false };
  });
}

export const confirmInput = z.object({
  orderNumber: z.string().regex(/^VN-\d{4}-\d{6}$/),
  providerOrderId: z.string().min(1).max(64),
  providerPaymentId: z.string().min(1).max(64),
  signature: z.string().min(1).max(256),
});

/** Checkout.js success handler → verify the signature server-side, then mark paid. */
export async function confirmOnlinePayment(access: OrderAccess, raw: unknown) {
  const input = confirmInput.parse(raw);
  const order = await db.order.findUnique({ where: { number: input.orderNumber }, include: { payments: true } });
  if (!order || !canViewOrder(access, order)) throw new NotFoundError('order');
  if (!order.payments.some((p) => p.providerOrderId === input.providerOrderId)) throw new DomainError('payment.badSignature');
  if (!getPaymentProvider().verifyPaymentSignature(input)) {
    await audit(access.actor, 'payment.badSignature', 'Order', order.id, { after: { providerOrderId: input.providerOrderId } });
    throw new DomainError('payment.badSignature');
  }
  return markPaid(access.actor, input);
}

/** Record a failed attempt (order stays PENDING_PAYMENT so the customer can retry). */
async function markFailed(actor: Actor, providerOrderId: string, rawEvent: unknown) {
  await db.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { providerOrderId } });
    if (!payment) return;
    await tx.payment.updateMany({ where: { id: payment.id, status: { in: ['CREATED', 'AUTHORIZED'] } }, data: { status: 'FAILED' } });
    await appendRawEvent(tx, payment.id, rawEvent);
    await audit(actor, 'payment.failed', 'Payment', payment.id, {}, tx);
  });
}

async function recordRefund(actor: Actor, refund: { id: string; payment_id: string; amount: number }, rawEvent: unknown) {
  await db.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { providerPaymentId: refund.payment_id }, include: { order: true } });
    if (!payment) throw new NotFoundError('payment');
    const refunded = Math.min(payment.amountPaise, payment.refundedPaise + refund.amount);
    const full = refunded >= payment.amountPaise;
    await tx.payment.update({ where: { id: payment.id }, data: { refundedPaise: refunded, status: full ? 'REFUNDED' : 'PARTIALLY_REFUNDED' } });
    await appendRawEvent(tx, payment.id, rawEvent);
    await audit(actor, 'payment.refund', 'Payment', payment.id, { after: { refundId: refund.id, amount: refund.amount, refunded } }, tx);
    if (full && canTransition(payment.order.status as OrderStatusValue, 'REFUNDED')) {
      await applyTransition(tx, actor, payment.order.id, 'REFUNDED', { note: `Refund ${refund.id}` });
    }
  });
}

interface RazorpayWebhook {
  event: string;
  payload: {
    payment?: { entity: { id: string; order_id: string; amount: number; method?: string; status?: string } };
    refund?: { entity: { id: string; payment_id: string; amount: number } };
  };
}

/**
 * Razorpay webhook. Verifies the signature, de-duplicates by event id (WebhookEvent table) and processes
 * payment.captured / payment.failed / refund.processed. Throws on failure so Razorpay retries.
 */
export async function handleRazorpayWebhook(rawBody: string, signature: string | null, eventIdHeader: string | null): Promise<'ok' | 'duplicate' | 'ignored'> {
  const provider = getPaymentProvider();
  if (!provider.verifyWebhookSignature(rawBody, signature)) throw new DomainError('webhook.badSignature');
  const body = JSON.parse(rawBody) as RazorpayWebhook;
  const eventId = eventIdHeader || sha256(rawBody);
  const actor: Actor = { kind: 'WEBHOOK', provider: provider.name };

  const inserted = await db.webhookEvent.createMany({
    data: [{ provider: 'razorpay', eventId, type: body.event, payload: body as unknown as Prisma.InputJsonValue }],
    skipDuplicates: true,
  });
  const record = await db.webhookEvent.findUniqueOrThrow({ where: { provider_eventId: { provider: 'razorpay', eventId } } });
  if (inserted.count === 0 && record.processedAt) return 'duplicate';

  try {
    let result: 'ok' | 'ignored' = 'ok';
    const p = body.payload.payment?.entity;
    switch (body.event) {
      case 'payment.captured':
        if (!p) throw new Error('missing payment entity');
        await markPaid(actor, { providerOrderId: p.order_id, providerPaymentId: p.id, method: p.method, amountPaise: p.amount, rawEvent: body });
        break;
      case 'payment.failed':
        if (!p) throw new Error('missing payment entity');
        await markFailed(actor, p.order_id, body);
        break;
      case 'refund.processed': {
        const r = body.payload.refund?.entity;
        if (!r) throw new Error('missing refund entity');
        await recordRefund(actor, r, body);
        break;
      }
      default:
        result = 'ignored';
    }
    await db.webhookEvent.update({ where: { id: record.id }, data: { processedAt: new Date(), error: null } });
    return result;
  } catch (e) {
    await db.webhookEvent.update({ where: { id: record.id }, data: { error: String(e).slice(0, 1000) } });
    throw e;
  }
}

/**
 * Dev/test only (PAYMENT_PROVIDER=mock): simulate the gateway sheet. Success goes through the same
 * signature-verify path as Razorpay; failure records a FAILED attempt.
 */
export async function mockPay(access: OrderAccess, orderNumber: string, outcome: 'success' | 'fail') {
  const provider = getPaymentProvider();
  if (provider.name !== 'mock') throw new DomainError('payment.mockDisabled');
  const params = await startOnlinePayment(access, orderNumber);
  const providerPaymentId = `mock_pay_${randomBytes(6).toString('hex')}`;
  if (outcome === 'fail') {
    await markFailed(access.actor, params.providerOrderId, { event: 'mock.failed', providerPaymentId });
    return { orderNumber, alreadyPaid: false, failed: true };
  }
  const res = await confirmOnlinePayment(access, {
    orderNumber, providerOrderId: params.providerOrderId, providerPaymentId, signature: mockSign(params.providerOrderId, providerPaymentId),
  });
  return { ...res, failed: false };
}
