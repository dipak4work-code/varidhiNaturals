'use client';

/** Analytics events. A no-op for every tool that is not loaded (nothing loads without cookie consent). */
type Gtag = (...args: unknown[]) => void;
export type Fbq = ((...args: unknown[]) => void) & { queue?: unknown[]; loaded?: boolean; version?: string; callMethod?: (...a: unknown[]) => void; push?: unknown };
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
    fbq?: Fbq;
    _fbq?: Fbq;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

type Item = { id: string; name?: string; price?: number; quantity: number };
export type TrackEvent =
  | { name: 'add_to_cart'; value: number; items: Item[] }
  | { name: 'begin_checkout'; value: number; items: Item[] }
  | { name: 'purchase'; value: number; items: Item[]; orderNumber: string };

const META_NAME = { add_to_cart: 'AddToCart', begin_checkout: 'InitiateCheckout', purchase: 'Purchase' } as const;

/** Values are in rupees (not paise). The purchase event's ID is the order number, matching the server-side CAPI event. */
export function track(e: TrackEvent) {
  if (typeof window === 'undefined') return;
  const items = e.items.map((i) => ({ item_id: i.id, item_name: i.name, price: i.price, quantity: i.quantity }));
  window.gtag?.('event', e.name, { currency: 'INR', value: e.value, items, ...(e.name === 'purchase' ? { transaction_id: e.orderNumber } : {}) });
  window.fbq?.(
    'track', META_NAME[e.name],
    { currency: 'INR', value: e.value, content_type: 'product', content_ids: e.items.map((i) => i.id), num_items: e.items.reduce((n, i) => n + i.quantity, 0) },
    e.name === 'purchase' ? { eventID: e.orderNumber } : undefined,
  );
}
