import { DomainError } from '@/server/actor';
import { handleInboundWhatsApp } from '@/server/services/messaging.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Inbound WhatsApp replies (COD YES/NO buttons, STOP/START). Signature checked by the provider adapter. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 500_000) return new Response('Too large', { status: 413 });
  try {
    return Response.json(await handleInboundWhatsApp(raw, req.headers));
  } catch (e) {
    if (e instanceof DomainError && e.code === 'webhook.badSignature') return new Response('Unauthorized', { status: 401 });
    console.error('[webhook:whatsapp]', e);
    return new Response('Error', { status: 500 });
  }
}
