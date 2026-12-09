import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, nextHeaderRules, securityHeaders } from '@/lib/security-headers';
import { clientIp } from '@/server/auth';

describe('clientIp', () => {
  it('prefers x-real-ip (set by Vercel / our Caddy), ignoring a spoofed X-Forwarded-For', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '1.1.1.1, 9.9.9.9', 'x-real-ip': '9.9.9.9' }))).toBe('9.9.9.9');
  });
  it('otherwise uses the last hop (appended by our proxy), not the client-supplied first one', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '1.1.1.1, 9.9.9.9' }))).toBe('9.9.9.9');
    expect(clientIp(new Headers())).toBeUndefined();
  });
});

describe('security headers', () => {
  it('production CSP locks down framing, plugins and base, and allows only known third parties', () => {
    const csp = contentSecurityPolicy({ dev: false, imageOrigins: ['https://img.example.com'] });
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain('upgrade-insecure-requests');
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toMatch(/img-src [^;]*https:\/\/img\.example\.com/);
    expect(csp).toMatch(/script-src [^;]*https:\/\/checkout\.razorpay\.com/);
    expect(csp).not.toMatch(/script-src [^;]*\s\*(\s|;|$)/); // no wildcard script source
  });
  it('dev allows eval/websockets for HMR and skips HSTS', () => {
    expect(contentSecurityPolicy({ dev: true })).toContain("'unsafe-eval'");
    expect(securityHeaders({ dev: true }).some((h) => h.key === 'Strict-Transport-Security')).toBe(false);
    expect(securityHeaders({ dev: false }).find((h) => h.key === 'Strict-Transport-Security')?.value).toMatch(/max-age=63072000/);
  });

  it('CSP is scoped to documents, not hashed static assets', () => {
    const rules = nextHeaderRules({ dev: false });
    const csp = rules.find((r) => r.headers.some((h) => h.key === 'Content-Security-Policy'))!;
    expect(csp.source).toContain('(?!_next/static|_next/image)');
    expect(rules[0]!.headers.some((h) => h.key === 'Content-Security-Policy')).toBe(false);
  });
});
