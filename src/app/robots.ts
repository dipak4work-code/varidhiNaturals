import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/seo/urls';

export default function robots(): MetadataRoute.Robots {
  const isProd = process.env.VERCEL_ENV ? process.env.VERCEL_ENV === 'production' : process.env.NODE_ENV === 'production';
  return {
    // Preview deployments are never indexed.
    rules: isProd
      ? { userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/account', '/hi/account', '/cart', '/hi/cart', '/checkout', '/hi/checkout', '/order', '/hi/order', '/track', '/hi/track', '/login', '/hi/login', '/search', '/hi/search'] }
      : { userAgent: '*', disallow: '/' },
    sitemap: `${siteUrl()}/sitemap.xml`,
    host: siteUrl(),
  };
}
