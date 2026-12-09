import { DomainError } from '@/server/actor';
import { handleCourierWebhook } from '@/server/services/shipping.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Shiprocket tracking webhook. Path deliberately avoids the words "shiprocket"/"sr"/"kr", which Shiprocket rejects.
 * Authenticated by the `x-api-key` token configured in the Shiprocket panel (SHIPROCKET_WEBHOOK_TOKEN).
 * Shiprocket expects a 200 for accepted deliveries.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 500_000) return new Response('Too large', { status: 413 });
  try {
    return Response.json({ result: await handleCourierWebhook(raw, req.headers) });
  } catch (e) {
    if (e instanceof DomainError && e.code === 'webhook.badSignature') return new Response('Unauthorized', { status: 401 });
    console.error('[webhook:courier]', e);
    return new Response('Error', { status: 500 });
  }
}
