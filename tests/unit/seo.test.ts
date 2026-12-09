import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { breadcrumbLd, productLd, recipeLd } from '@/lib/seo/jsonld';
import { alternatesFor, localePath } from '@/lib/seo/urls';

describe('seo urls', () => {
  it('as-needed locale prefixes', () => {
    expect(localePath('en', '/')).toBe('/');
    expect(localePath('hi', '/')).toBe('/hi');
    expect(localePath('hi', '/products/jaggery-powder')).toBe('/hi/products/jaggery-powder');
    expect(alternatesFor('hi', '/shop')).toEqual({ canonical: '/hi/shop', languages: { 'en-IN': '/shop', 'hi-IN': '/hi/shop', 'x-default': '/shop' } });
  });
});

describe('json-ld', () => {
  it('product offers use rupees and INR', () => {
    const ld = productLd({ name: 'Jaggery Powder', description: 'd', path: '/products/jaggery-powder', images: ['/a.svg'], brand: 'Varidhi Naturals', offers: [{ sku: 'JP-1KG', pricePaise: 18500, inStock: true, weightGrams: 1000 }] });
    expect(ld.offers[0]).toMatchObject({ price: '185.00', priceCurrency: 'INR', availability: 'https://schema.org/InStock' });
    expect(ld).not.toHaveProperty('aggregateRating');
  });

  it('recipe durations are ISO 8601', () => {
    const ld = recipeLd({ name: 'r', description: 'd', path: '/recipes/r', image: '/i.svg', prepMinutes: 5, cookMinutes: 20, servings: 4, ingredients: ['a'], steps: ['s'], author: 'V' });
    expect(ld).toMatchObject({ prepTime: 'PT5M', cookTime: 'PT20M', totalTime: 'PT25M' });
  });

  it('breadcrumbs are positioned', () => {
    expect(breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Shop', path: '/shop' }]).itemListElement[1]).toMatchObject({ position: 2, name: 'Shop' });
  });
});

describe('messages', () => {
  it('EN and HI have identical keys', () => {
    const flat = (o: object, p = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
    const en = flat(JSON.parse(readFileSync('messages/en.json', 'utf8'))).sort();
    const hi = flat(JSON.parse(readFileSync('messages/hi.json', 'utf8'))).sort();
    expect(hi).toEqual(en);
  });

  it('no key contains "." (next-intl reads dots as nesting, so such keys never resolve)', () => {
    const bad = (o: object, p = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) => [...(k.includes('.') ? [`${p}${k}`] : []), ...(v && typeof v === 'object' ? bad(v, `${p}${k}/`) : [])]);
    for (const f of ['messages/en.json', 'messages/hi.json']) expect(bad(JSON.parse(readFileSync(f, 'utf8')))).toEqual([]);
  });
});
