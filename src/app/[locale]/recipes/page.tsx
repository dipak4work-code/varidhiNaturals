import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Breadcrumbs } from '@/components/storefront/Breadcrumbs';
import { RecipeCard } from '@/components/storefront/RecipeCard';
import type { Locale } from '@/i18n/routing';
import { alternatesFor } from '@/lib/seo/urls';
import { listRecipes } from '@/server/services/content.service';

export async function generateMetadata({ params }: PageProps<'/[locale]/recipes'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'recipes' });
  return { title: t('title'), description: t('metaDescription'), alternates: alternatesFor(locale as Locale, '/recipes') };
}

export default async function RecipesPage({ params }: PageProps<'/[locale]/recipes'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tn, recipes] = await Promise.all([getTranslations('recipes'), getTranslations('nav'), listRecipes()]);
  return (
    <>
      <Breadcrumbs locale={locale as Locale} items={[{ name: tn('breadcrumbHome'), href: '/' }, { name: tn('recipes'), href: '/recipes' }]} />
      <div className="container-page pb-12 pt-3">
        <h1 className="text-3xl md:text-4xl">{t('title')}</h1>
        <p className="mt-2 max-w-2xl text-lead text-ink-muted">{t('intro')}</p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 md:gap-5">
          {recipes.map((r) => <li key={r.id}><RecipeCard recipe={r} /></li>)}
        </ul>
      </div>
    </>
  );
}
