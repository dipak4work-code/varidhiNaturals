import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Payment gateway behind an interface. `razorpay` talks to the Razorpay REST API (test keys only until launch);
 * `mock` simulates it for dev/tests with the same signature scheme, so the verify path is identical.
 */
export interface PaymentProvider {
  readonly name: 'razorpay' | 'mock';
  /** Public key for Checkout.js (null for mock). */
  readonly publicKeyId: string | null;
  createOrder(input: { amountPaise: number; receipt: string; notes?: Record<string, string> }): Promise<{ providerOrderId: string }>;
  /** Checkout handler signature: HMAC-SHA256(order_id|payment_id, key_secret). */
  verifyPaymentSignature(input: { providerOrderId: string; providerPaymentId: string; signature: string }): boolean;
  /** Webhook signature: HMAC-SHA256(raw body, webhook secret), header X-Razorpay-Signature. */
  verifyWebhookSignature(rawBody: string, signature: string | null): boolean;
}

const hmacHex = (secret: string, data: string) => createHmac('sha256', secret).update(data).digest('hex');

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

class RazorpayProvider implements PaymentProvider {
  readonly name = 'razorpay' as const;
  readonly publicKeyId = required('RAZORPAY_KEY_ID');
  private readonly secret = required('RAZORPAY_KEY_SECRET');

  async createOrder({ amountPaise, receipt, notes }: { amountPaise: number; receipt: string; notes?: Record<string, string> }) {
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Basic ${Buffer.from(`${this.publicKeyId}:${this.secret}`).toString('base64')}`,
      },
      body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt, notes }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Razorpay order create failed: ${res.status} ${await res.text()}`);
    const body = (await res.json()) as { id: string };
    return { providerOrderId: body.id };
  }

  verifyPaymentSignature({ providerOrderId, providerPaymentId, signature }: { providerOrderId: string; providerPaymentId: string; signature: string }) {
    return safeEqual(hmacHex(this.secret, `${providerOrderId}|${providerPaymentId}`), signature);
  }

  verifyWebhookSignature(rawBody: string, signature: string | null) {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret || !signature) return false;
    return safeEqual(hmacHex(secret, rawBody), signature);
  }
}

export const MOCK_PAYMENT_SECRET = 'mock-payment-secret';
export const MOCK_WEBHOOK_SECRET = 'mock-webhook-secret';

class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock' as const;
  readonly publicKeyId = null;
  async createOrder() {
    return { providerOrderId: `mock_order_${randomBytes(8).toString('hex')}` };
  }
  verifyPaymentSignature({ providerOrderId, providerPaymentId, signature }: { providerOrderId: string; providerPaymentId: string; signature: string }) {
    return safeEqual(mockSign(providerOrderId, providerPaymentId), signature);
  }
  verifyWebhookSignature(rawBody: string, signature: string | null) {
    return !!signature && safeEqual(hmacHex(MOCK_WEBHOOK_SECRET, rawBody), signature);
  }
}

/** What the mock "gateway" returns to the browser after a simulated successful payment. */
export const mockSign = (providerOrderId: string, providerPaymentId: string) =>
  hmacHex(MOCK_PAYMENT_SECRET, `${providerOrderId}|${providerPaymentId}`);
export const mockWebhookSign = (rawBody: string) => hmacHex(MOCK_WEBHOOK_SECRET, rawBody);

/** Mock payments are refused in production unless explicitly allowed (local `next start` smoke tests, previews). */
export function mockPaymentsAllowed(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.ALLOW_MOCK_PAYMENTS === '1';
}

let instance: PaymentProvider | undefined;
export function getPaymentProvider(): PaymentProvider {
  if (!instance) {
    if (process.env.PAYMENT_PROVIDER === 'razorpay') instance = new RazorpayProvider();
    else {
      if (!mockPaymentsAllowed()) throw new Error('PAYMENT_PROVIDER=mock is not allowed in production');
      instance = new MockPaymentProvider();
    }
  }
  return instance;
}
export function setPaymentProvider(p: PaymentProvider | undefined): void {
  instance = p;
}
