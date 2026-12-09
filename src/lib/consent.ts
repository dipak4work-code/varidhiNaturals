/** Cookie-consent state shared by the banner (client) and checkout (server). Value format: `a1m0`. */
export const CONSENT_COOKIE = 'vn_consent';
export const CONSENT_MAX_AGE_DAYS = 180;
/** Window event that reopens the cookie banner (footer "Cookie settings"). */
export const OPEN_CONSENT_EVENT = 'vn:consent-open';

export type Consent = { analytics: boolean; marketing: boolean };

export function parseConsent(value: string | undefined | null): Consent | null {
  const m = /^a([01])m([01])$/.exec(value ?? '');
  return m ? { analytics: m[1] === '1', marketing: m[2] === '1' } : null;
}

export function serializeConsent(c: Consent): string {
  return `a${c.analytics ? 1 : 0}m${c.marketing ? 1 : 0}`;
}

/** Browser only: the visitor's saved choice, or null if they have not chosen yet. */
export function readConsent(): Consent | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${CONSENT_COOKIE}=([^;]*)`));
  return parseConsent(m?.[1]);
}

/** Browser only: save the visitor's choice for 180 days. */
export function writeConsent(c: Consent) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${CONSENT_COOKIE}=${serializeConsent(c)}; Path=/; Max-Age=${CONSENT_MAX_AGE_DAYS * 86400}; SameSite=Lax${secure}`;
}

/**
 * Inline <head> script: marks <html data-consented> before first paint when a choice is saved, so the
 * server-rendered banner (data-consent-banner="first") is hidden by CSS without a flash.
 */
export const CONSENT_PREPAINT_SCRIPT = `try{if(/(?:^|; )${CONSENT_COOKIE}=a[01]m[01]/.test(document.cookie))document.documentElement.dataset.consented='1'}catch(e){}`;
