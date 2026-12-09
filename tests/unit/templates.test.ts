import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildProductFeed } from '@/lib/feeds';
import { parseConsent, serializeConsent } from '@/lib/consent';
import { scanForBannedClaims } from '@/server/rules/claims';
import { codPayload, parseCodPayload, renderTemplate, TEMPLATES, type TemplateDef } from '@/server/messaging/templates';

const all = Object.entries(TEMPLATES as Record<string, TemplateDef>);
const placeholders = (s: string) => [...s.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));

describe('WhatsApp templates', () => {
  it('names match keys and use Meta-legal characters', () => {
    for (const [key, t] of all) {
      expect(t.name).toBe(key);
      expect(t.name).toMatch(/^[a-z0-9_]{1,512}$/);
    }
  });

  it('EN and HI bodies use exactly {{1}}..{{n}} for the declared params', () => {
    for (const [, t] of all) {
      const want = t.params.map((_, i) => i + 1);
      for (const lang of ['en', 'hi'] as const) {
        expect([...new Set(placeholders(t.body[lang]))].sort(), `${t.name}/${lang}`).toEqual(want);
        expect(t.body[lang].length).toBeLessThanOrEqual(1024);
      }
      if (t.quickReplies) expect(t.quickReplies.en.length).toBe(t.quickReplies.hi.length);
    }
  });

  it('marketing templates carry an opt-out line', () => {
    for (const [, t] of all.filter(([, t]) => t.category === 'MARKETING')) {
      expect(t.body.en).toMatch(/STOP/);
      expect(t.body.hi).toMatch(/STOP/);
    }
  });

  it('contain no banned claims', () => {
    expect(scanForBannedClaims(TEMPLATES, 'templates')).toEqual([]);
  });

  it('docs/WHATSAPP-TEMPLATES.md is up to date (run pnpm docs:templates)', () => {
    const doc = readFileSync('docs/WHATSAPP-TEMPLATES.md', 'utf8');
    for (const [, t] of all) {
      expect(doc).toContain(`## \`${t.name}\``);
      expect(doc).toContain(t.body.en);
      expect(doc).toContain(t.body.hi);
    }
  });

  it('renders params and round-trips COD payloads', () => {
    expect(renderTemplate('Hi {{1}}, order {{2}}', ['Meera', 'VN-2026-000001'])).toBe('Hi Meera, order VN-2026-000001');
    expect(parseCodPayload(codPayload('YES', 'abc123'))).toEqual({ answer: 'YES', orderId: 'abc123' });
    expect(parseCodPayload(codPayload('NO', 'abc123'))).toEqual({ answer: 'NO', orderId: 'abc123' });
    expect(parseCodPayload('COD_MAYBE:x')).toBeNull();
    expect(parseCodPayload(null)).toBeNull();
  });
});

describe('consent cookie', () => {
  it('parses and serialises', () => {
    expect(parseConsent('a1m0')).toEqual({ analytics: true, marketing: false });
    expect(serializeConsent({ analytics: false, marketing: true })).toBe('a0m1');
    expect(parseConsent('yes')).toBeNull();
    expect(parseConsent(undefined)).toBeNull();
  });
});

describe('product feed', () => {
  const xml = buildProductFeed({
    siteUrl: 'https://example.in/', title: 'Varidhi Naturals', brand: 'Varidhi Naturals', utmSource: 'google',
    items: [
      { id: 'JP-1KG', groupId: 'jaggery-powder', title: 'Jaggery Powder 1 kg', description: 'Gud & "more" <b>', path: '/products/jaggery-powder', imagePath: '/images/a.jpg', mrpPaise: 25000, pricePaise: 21000, inStock: true, productType: 'Jaggery', weightGrams: 1000 },
      { id: 'combo-x', groupId: null, title: 'Combo', description: 'd', path: '/combos/x', imagePath: null, mrpPaise: 50000, pricePaise: 50000, inStock: false, productType: 'Combos', weightGrams: null },
    ],
  });

  it('emits Google/Meta fields with MRP as price and the selling price as sale_price', () => {
    expect(xml).toContain('xmlns:g="http://base.google.com/ns/1.0"');
    expect(xml).toContain('<g:price>250.00 INR</g:price>');
    expect(xml).toContain('<g:sale_price>210.00 INR</g:sale_price>');
    expect(xml).toContain('<g:link>https://example.in/products/jaggery-powder?utm_source=google&amp;utm_medium=feed</g:link>');
    expect(xml).toContain('<g:image_link>https://example.in/images/a.jpg</g:image_link>');
    expect(xml).toContain('<g:item_group_id>jaggery-powder</g:item_group_id>');
    expect(xml).toContain('<g:identifier_exists>no</g:identifier_exists>');
    expect(xml).toContain('<g:availability>out_of_stock</g:availability>');
    expect(xml).toContain('Gud &amp; &quot;more&quot; &lt;b&gt;');
  });

  it('omits sale_price when there is no discount', () => {
    const combo = xml.slice(xml.indexOf('combo-x'));
    expect(combo).toContain('<g:price>500.00 INR</g:price>');
    expect(combo).not.toContain('sale_price');
  });
});
