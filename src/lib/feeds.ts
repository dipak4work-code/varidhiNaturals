/** Pure RSS 2.0 + `g:` namespace product feed (accepted by Google Merchant Center and Meta Commerce Manager). */

export interface FeedRow {
  id: string;
  groupId: string | null;
  title: string;
  description: string;
  path: string;
  imagePath: string | null;
  mrpPaise: number;
  pricePaise: number;
  inStock: boolean;
  productType: string;
  weightGrams: number | null;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

const inr = (paise: number) => `${(paise / 100).toFixed(2)} INR`;
const abs = (base: string, p: string) => (/^https?:\/\//.test(p) ? p : `${base}${p.startsWith('/') ? '' : '/'}${p}`);

export function buildProductFeed(opts: { siteUrl: string; title: string; brand: string; items: FeedRow[]; utmSource?: string }): string {
  const base = opts.siteUrl.replace(/\/$/, '');
  const tag = (k: string, v: string | null | undefined) => (v ? `      <g:${k}>${esc(v)}</g:${k}>\n` : '');
  const items = opts.items
    .map((i) => {
      const link = abs(base, i.path) + (opts.utmSource ? `?utm_source=${encodeURIComponent(opts.utmSource)}&utm_medium=feed` : '');
      const onSale = i.mrpPaise > i.pricePaise;
      return (
        '    <item>\n' +
        tag('id', i.id) +
        tag('title', i.title.slice(0, 150)) +
        tag('description', i.description.slice(0, 5000)) +
        tag('link', link) +
        tag('image_link', i.imagePath ? abs(base, i.imagePath) : null) +
        tag('availability', i.inStock ? 'in_stock' : 'out_of_stock') +
        tag('condition', 'new') +
        tag('price', inr(onSale ? i.mrpPaise : i.pricePaise)) +
        tag('sale_price', onSale ? inr(i.pricePaise) : null) +
        tag('brand', opts.brand) +
        tag('identifier_exists', 'no') +
        tag('item_group_id', i.groupId) +
        tag('product_type', i.productType) +
        tag('shipping_weight', i.weightGrams ? `${i.weightGrams} g` : null) +
        '    </item>'
      );
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${esc(opts.title)}</title>
    <link>${esc(base)}</link>
    <description>${esc(opts.title)}</description>
${items}
  </channel>
</rss>
`;
}
