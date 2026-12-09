import 'server-only';
import { createHash } from 'node:crypto';

const sha = (v: string) => createHash('sha256').update(v.trim().toLowerCase()).digest('hex');

export interface PurchaseEvent {
  eventId: string; // = order number; the browser Pixel uses the same id so Meta de-duplicates
  eventTime: Date;
  url: string;
  phoneE164: string;
  email: string | null;
  valuePaise: number;
  contentIds: string[];
}

export type CapiSender = (body: unknown) => Promise<void>;

/** Build the Conversions API payload. User data is hashed (SHA-256) as Meta requires. */
export function purchasePayload(e: PurchaseEvent) {
  return {
    data: [
      {
        event_name: 'Purchase',
        event_time: Math.floor(e.eventTime.getTime() / 1000),
        event_id: e.eventId,
        action_source: 'website',
        event_source_url: e.url,
        user_data: {
          ph: [sha(e.phoneE164.replace(/^\+/, ''))],
          ...(e.email ? { em: [sha(e.email)] } : {}),
          country: [sha('in')],
        },
        custom_data: { currency: 'INR', value: e.valuePaise / 100, content_ids: e.contentIds, content_type: 'product' },
      },
    ],
  };
}

let sender: CapiSender | undefined;
/** Live sender: Graph API. Returns null when not configured (then nothing is sent). */
export function getCapiSender(): CapiSender | null {
  if (sender) return sender;
  const pixel = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  const token = process.env.META_CAPI_TOKEN;
  if (!pixel || !token) return null;
  return async (body) => {
    const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(pixel)}/events?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Meta CAPI failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  };
}
export function setCapiSender(s: CapiSender | undefined) {
  sender = s;
}
