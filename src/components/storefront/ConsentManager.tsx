'use client';

import { useEffect, useState } from 'react';
import { OPEN_CONSENT_EVENT, readConsent } from '@/lib/consent';
import { ConsentBanner } from './ConsentBanner';

/**
 * The banner is server-rendered in the static layout (so a first visit paints it immediately, not after JS loads);
 * CONSENT_PREPAINT_SCRIPT + CSS hide it before paint for visitors who already chose. After hydration a saved choice
 * removes it and loads the analytics loaders only if something was allowed. "Cookie settings" reopens it.
 */
export function ConsentManager() {
  const [open, setOpen] = useState<false | 'first' | 'settings'>('first');

  useEffect(() => {
    const saved = readConsent();
    if (saved) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the cookie is only readable on the client
      setOpen(false);
      if (saved.analytics || saved.marketing) void import('@/lib/analytics').then((m) => m.applyConsent(saved));
    }
    const reopen = () => setOpen('settings');
    window.addEventListener(OPEN_CONSENT_EVENT, reopen);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, reopen);
  }, []);

  if (!open) return null;
  return <ConsentBanner key={open} mode={open} onClose={() => setOpen(false)} />;
}
