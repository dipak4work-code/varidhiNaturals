/**
 * Security headers for every response (applied in next.config.ts).
 *
 * CSP is a static allow-list, not nonce-based: nonces force every page to render dynamically, which would break the
 * ISR-cached storefront. Next's inline bootstrap scripts therefore need 'unsafe-inline' in script-src; the allow-list
 * still blocks scripts from any other origin, framing, plugins and <base> hijacking.
 * Third parties: Razorpay Checkout, and GA4 / Clarity / Meta Pixel (loaded only after cookie consent).
 */
export function contentSecurityPolicy(opts: { dev: boolean; imageOrigins?: string[] }): string {
  const razorpay = ['https://checkout.razorpay.com', 'https://api.razorpay.com', 'https://*.razorpay.com'];
  const google = ['https://www.googletagmanager.com', 'https://*.google-analytics.com', 'https://*.analytics.google.com'];
  const clarity = ['https://www.clarity.ms', 'https://*.clarity.ms'];
  const meta = ['https://connect.facebook.net', 'https://www.facebook.com'];
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'", ...(opts.dev ? ["'unsafe-eval'"] : []), 'https://checkout.razorpay.com', 'https://www.googletagmanager.com', ...clarity, 'https://connect.facebook.net'],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', ...(opts.imageOrigins ?? []), ...google, ...clarity, 'https://www.facebook.com', ...razorpay],
    'font-src': ["'self'", 'data:'],
    'connect-src': ["'self'", ...razorpay, ...google, ...clarity, ...meta, ...(opts.dev ? ['ws:'] : [])],
    'frame-src': [...razorpay],
    'form-action': ["'self'", 'https://api.razorpay.com'],
    'frame-ancestors': ["'none'"],
    'base-uri': ["'self'"],
    'object-src': ["'none'"],
    'worker-src': ["'self'", 'blob:'],
  };
  const csp = Object.entries(directives).map(([k, v]) => `${k} ${[...new Set(v)].join(' ')}`);
  if (!opts.dev) csp.push('upgrade-insecure-requests');
  return csp.join('; ');
}

type Header = { key: string; value: string };

/** Headers for every response. CSP is added separately for documents only (see nextHeaderRules). */
export function securityHeaders(opts: { dev: boolean; imageOrigins?: string[] }): Header[] {
  return [
    // Two years; add "preload" only after the domain is final and every subdomain serves HTTPS.
    ...(opts.dev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]),
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browsing-topics=(), payment=(self "https://checkout.razorpay.com" "https://api.razorpay.com")' },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  ];
}

/**
 * next.config `headers()` rules: base headers everywhere; CSP on everything except hashed static assets and the image
 * optimizer (CSP only applies to documents/workers, and ~1 KB per JS chunk adds up on slow 4G).
 */
export function nextHeaderRules(opts: { dev: boolean; imageOrigins?: string[] }): Array<{ source: string; headers: Header[] }> {
  return [
    { source: '/:path*', headers: securityHeaders(opts) },
    { source: '/((?!_next/static|_next/image).*)', headers: [{ key: 'Content-Security-Policy', value: contentSecurityPolicy(opts) }] },
  ];
}
