'use client';

/**
 * Analytics loaders, imported lazily by ConsentManager only once the visitor has consented (vn_consent cookie):
 * analytics → GA4 + Microsoft Clarity, marketing → Meta Pixel. Events go through `track()` in ./track.
 */
import type { Consent } from './consent';
import type { Fbq } from './track';

const GA4 = process.env.NEXT_PUBLIC_GA4_ID;
const PIXEL = process.env.NEXT_PUBLIC_META_PIXEL_ID;
const CLARITY = process.env.NEXT_PUBLIC_CLARITY_ID;

function addScript(src: string) {
  if (document.querySelector(`script[src="${src}"]`)) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

/** Load the tools allowed by consent. Safe to call repeatedly. Revoking needs a reload (scripts can't be unloaded). */
export function applyConsent(c: Consent) {
  if (c.analytics && GA4 && !window.gtag) {
    window.dataLayer = window.dataLayer ?? [];
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params -- gtag requires the arguments object
      window.dataLayer!.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', GA4);
    addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA4)}`);
  }
  if (c.analytics && CLARITY && !window.clarity) {
    const q: unknown[] = [];
    window.clarity = Object.assign((...args: unknown[]) => void q.push(args), { q });
    addScript(`https://www.clarity.ms/tag/${encodeURIComponent(CLARITY)}`);
  }
  if (c.marketing && PIXEL && !window.fbq) {
    const fbq: Fbq = Object.assign(
      (...args: unknown[]) => (fbq.callMethod ? fbq.callMethod(...args) : fbq.queue!.push(args)),
      { queue: [] as unknown[], loaded: true, version: '2.0' },
    );
    fbq.push = fbq;
    window.fbq = window._fbq = fbq;
    addScript('https://connect.facebook.net/en_US/fbevents.js');
    fbq('init', PIXEL);
    fbq('track', 'PageView');
  }
}
