import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { JsonLd } from '@/components/ui/JsonLd';
import { Prose } from '@/components/ui/Prose';
import type { Locale } from '@/i18n/routing';
import { tr } from '@/lib/i18n-fields';
import { extractFaq } from '@/lib/markdown';
import { faqLd } from '@/lib/seo/jsonld';
import { alternatesFor } from '@/lib/seo/urls';
import { getPage } from '@/server/services/cms.service';
import { Breadcrumbs } from './Breadcrumbs';

/** Metadata for a `Page` record served at `path`. */
export async function cmsMetadata(locale: string, slug: string, path: string): Promise<Metadata> {
  const page = await getPage(slug);
  if (!page) return {};
  const body = tr(locale, page.bodyEn, page.bodyHi).replace(/^>.*$/gm, '').replace(/[#*>\[\]()_-]/g, ' ').replace(/\s+/g, ' ').trim();
  return { title: tr(locale, page.titleEn, page.titleHi), description: body.slice(0, 155), alternates: alternatesFor(locale as Locale, path) };
}

/** Renders a CMS `Page` (Markdown body, admin-editable) with breadcrumbs; optional extra content below. */
export async function CmsPage({ locale, slug, path, crumbs = [], faqSchema = false, children }: {
  locale: Locale; slug: string; path: string; crumbs?: Array<{ name: string; href: string }>; faqSchema?: boolean; children?: ReactNode;
}) {
  const page = await getPage(slug);
  if (!page) notFound();
  const [tn, tp, format] = await Promise.all([getTranslations('nav'), getTranslations('pages'), getFormatter()]);
  const title = tr(locale, page.titleEn, page.titleHi);
  const body = tr(locale, page.bodyEn, page.bodyHi);
  return (
    <>
      <Breadcrumbs locale={locale} items={[{ name: tn('breadcrumbHome'), href: '/' }, ...crumbs, { name: title, href: path }]} />
      <article className="container-page max-w-3xl pb-14 pt-3">
        <h1 className="text-3xl md:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-ink-muted">{tp('lastUpdated', { date: format.dateTime(page.updatedAt, { dateStyle: 'long' }) })}</p>
        <Prose markdown={body} className="mt-6" />
        {children}
      </article>
      {faqSchema ? <JsonLd data={faqLd(extractFaq(body))} /> : null}
    </>
  );
}
