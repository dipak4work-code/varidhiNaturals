import { DomainError } from '@/server/actor';
import { handleRazorpayWebhook } from '@/server/services/payment.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Razorpay webhook (payment.captured, payment.failed, refund.processed).
 * No Origin/CSRF check: authenticity comes from the HMAC signature over the raw body.
 * 2xx = processed or duplicate; 5xx makes Razorpay retry.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 1_000_000) return new Response('Too large', { status: 413 });
  try {
    const result = await handleRazorpayWebhook(raw, req.headers.get('x-razorpay-signature'), req.headers.get('x-razorpay-event-id'));
    return Response.json({ result });
  } catch (e) {
    if (e instanceof DomainError && e.code === 'webhook.badSignature') return new Response('Invalid signature', { status: 400 });
    console.error('[webhook:razorpay]', e);
    return new Response('Error', { status: 500 });
  }
}
