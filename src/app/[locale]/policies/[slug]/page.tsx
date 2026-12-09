import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CmsPage, cmsMetadata } from '@/components/storefront/CmsPage';
import type { Locale } from '@/i18n/routing';
import { getSetting } from '@/server/services/settings.service';

const POLICIES = ['shipping', 'returns', 'privacy', 'terms', 'grievance'] as const;
type Policy = (typeof POLICIES)[number];
const isPolicy = (s: string): s is Policy => (POLICIES as readonly string[]).includes(s);

export const dynamicParams = false;
export function generateStaticParams() {
  return POLICIES.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<'/[locale]/policies/[slug]'>) {
  const { locale, slug } = await params;
  return cmsMetadata(locale, slug, `/policies/${slug}`);
}

export default async function PolicyPage({ params }: PageProps<'/[locale]/policies/[slug]'>) {
  const { locale, slug } = await params;
  if (!isPolicy(slug)) notFound();
  setRequestLocale(locale);
  const [tn, tf, contact] = await Promise.all([getTranslations('nav'), getTranslations('footer'), getSetting('contact')]);
  const g = contact.grievanceOfficer;
  return (
    <CmsPage locale={locale as Locale} slug={slug} path={`/policies/${slug}`} crumbs={[{ name: tn('policies'), href: '/policies/shipping' }]}>
      {slug === 'grievance' ? (
        <section aria-labelledby="officer" className="mt-8 rounded-card border border-line bg-paper p-5">
          <h2 id="officer" className="text-xl">{tf('grievanceOfficer')}</h2>
          <p className="mt-2">
            {g.name}, {g.designation}
            <br />
            <a className="text-leaf-900 underline" href={`tel:${g.phone.replace(/\s/g, '')}`}>{g.phone}</a> ·{' '}
            <a className="text-leaf-900 underline" href={`mailto:${g.email}`}>{g.email}</a>
          </p>
        </section>
      ) : null}
    </CmsPage>
  );
}
