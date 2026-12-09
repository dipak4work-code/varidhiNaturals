'use client';

import { OPEN_CONSENT_EVENT } from '@/lib/consent';

/** Footer link that reopens the cookie banner. */
export function CookieSettingsButton({ label }: { label: string }) {
  return (
    <button type="button" className="hover:text-lime-500" onClick={() => window.dispatchEvent(new Event(OPEN_CONSENT_EVENT))}>
      {label}
    </button>
  );
}
