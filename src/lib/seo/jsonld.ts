import { siteUrl } from './urls';

/** Schema.org builders. Values are plain JSON; rendered by <JsonLd>. Prices are rupees with 2 decimals. */
const rupees = (paise: number) => (paise / 100).toFixed(2);
const abs = (path: string) => (path.startsWith('http') ? path : `${siteUrl()}${path}`);

export function organizationLd(s: {
  brandName: string; legalName: string; addressLines: string[]; city: string; pincode: string; state: string;
  phone: string; email: string; logoPath: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: s.brandName,
    legalName: s.legalName,
    url: siteUrl(),
    logo: abs(s.logoPath),
    address: {
      '@type': 'PostalAddress',
      streetAddress: s.addressLines.join(', '),
      addressLocality: s.city,
      postalCode: s.pincode,
      addressRegion: s.state,
      addressCountry: 'IN',
    },
    contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', telephone: s.phone, email: s.email, areaServed: 'IN' },
  };
}

export function breadcrumbLd(items: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: abs(it.path) })),
  };
}

export function productLd(p: {
  name: string; description: string; path: string; images: string[]; brand: string; category?: string;
  offers: Array<{ sku: string; pricePaise: number; inStock: boolean; weightGrams: number }>;
  rating?: { value: number; count: number };
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: p.description,
    image: p.images.map(abs),
    brand: { '@type': 'Brand', name: p.brand },
    category: p.category,
    sku: p.offers[0]?.sku,
    offers: p.offers.map((o) => ({
      '@type': 'Offer',
      sku: o.sku,
      url: abs(p.path),
      priceCurrency: 'INR',
      price: rupees(o.pricePaise),
      availability: o.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
    })),
    ...(p.rating && p.rating.count > 0
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating.value.toFixed(1), reviewCount: p.rating.count } }
      : {}),
  };
}

export function recipeLd(r: {
  name: string; description: string; path: string; image: string; prepMinutes: number; cookMinutes: number;
  servings: number; ingredients: string[]; steps: string[]; author: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: r.name,
    description: r.description,
    image: [abs(r.image)],
    url: abs(r.path),
    author: { '@type': 'Organization', name: r.author },
    prepTime: `PT${r.prepMinutes}M`,
    cookTime: `PT${r.cookMinutes}M`,
    totalTime: `PT${r.prepMinutes + r.cookMinutes}M`,
    recipeYield: String(r.servings),
    recipeIngredient: r.ingredients,
    recipeInstructions: r.steps.map((text) => ({ '@type': 'HowToStep', text })),
  };
}

export function faqLd(items: Array<{ q: string; a: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}
