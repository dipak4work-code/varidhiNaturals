import { buildProductFeed } from '@/lib/feeds';
import { siteUrl } from '@/lib/seo/urls';
import { listFeedItems } from '@/server/services/catalog.service';
import { getSettings } from '@/server/services/settings.service';

export const revalidate = 3600;

/** Google Merchant Center product feed (scheduled fetch of /feeds/google.xml). */
export async function GET() {
  const [{ store }, items] = await Promise.all([getSettings('store'), listFeedItems()]);
  const xml = buildProductFeed({ siteUrl: siteUrl(), title: store.brandName, brand: store.brandName, items, utmSource: 'google' });
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
}
