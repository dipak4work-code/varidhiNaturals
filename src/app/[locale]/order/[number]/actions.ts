'use server';

import { headers } from 'next/headers';
import { toFailure, type ActionResult } from '@/server/action-result';
import { clientIp } from '@/server/auth';
import { rateLimit } from '@/server/rate-limit';
import { confirmOnlinePayment, mockPay, startOnlinePayment, type CheckoutPayment } from '@/server/services/payment.service';
import { getOrderAccess } from '@/server/web-cookies';

export async function startPaymentAction(orderNumber: string): Promise<ActionResult<CheckoutPayment>> {
  try {
    // Each start creates a gateway order, so cap it per IP.
    const ip = clientIp(await headers()) ?? 'unknown';
    if (!(await rateLimit(`payment:start:ip:${ip}`, 20, 600))) return { ok: false, error: 'rateLimited' };
    return { ok: true, data: await startOnlinePayment(await getOrderAccess(), orderNumber) };
  } catch (e) {
    return toFailure(e, 'payment.start');
  }
}

/** Razorpay Checkout success handler → server-side signature verification. */
export async function confirmPaymentAction(input: {
  orderNumber: string;
  providerOrderId: string;
  providerPaymentId: string;
  signature: string;
}): Promise<ActionResult<{ orderNumber: string }>> {
  try {
    const res = await confirmOnlinePayment(await getOrderAccess(), input);
    return { ok: true, data: { orderNumber: res.orderNumber } };
  } catch (e) {
    return toFailure(e, 'payment.confirm');
  }
}

/** Dev only: the mock gateway sheet's Pay / Fail buttons. Refused unless PAYMENT_PROVIDER=mock. */
export async function mockPayAction(orderNumber: string, outcome: 'success' | 'fail'): Promise<ActionResult<{ failed: boolean }>> {
  try {
    const res = await mockPay(await getOrderAccess(), orderNumber, outcome);
    return { ok: true, data: { failed: res.failed } };
  } catch (e) {
    return toFailure(e, 'payment.mock');
  }
}
