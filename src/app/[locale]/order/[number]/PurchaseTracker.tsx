'use client';

import { useEffect } from 'react';
import { track, type TrackEvent } from '@/lib/track';

/** Fires the purchase event once per order per browser; event ID = order number (deduplicates with Meta CAPI). */
export function PurchaseTracker({ event }: { event: Extract<TrackEvent, { name: 'purchase' }> }) {
  useEffect(() => {
    const key = `vn_tracked_${event.orderNumber}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch {
      /* private mode: still fire once per page load */
    }
    track(event);
  }, [event]);
  return null;
}
