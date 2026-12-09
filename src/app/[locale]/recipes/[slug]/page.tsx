import type { Metadata } from 'next';
import { Img } from '@/components/ui/Img';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Breadcrumbs } from '@/components/storefront/Breadcrumbs';
import { ProductGrid } from '@/components/storefront/ProductCard';
import { JsonLd } from '@/components/ui/JsonLd';
import type { Locale } from '@/i18n/routing';
import { tr, trPair } from '@/lib/i18n-fields';
import { recipeLd } from '@/lib/seo/jsonld';
import { alternatesFor, localePath } from '@/lib/seo/urls';
import { getRecipeBySlug, listRecipes } from '@/server/services/content.service';
import { getSetting } from '@/server/services/settings.service';

type Pair = { en: string; hi: string };

export async function generateStaticParams() {
  return (await listRecipes()).map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: PageProps<'/[locale]/recipes/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const r = await getRecipeBySlug(slug);
  if (!r) return {};
  return {
    title: tr(locale, r.titleEn, r.titleHi),
    description: tr(locale, r.summaryEn, r.summaryHi),
    alternates: alternatesFor(locale as Locale, `/recipes/${slug}`),
    openGraph: r.imageUrl ? { images: [{ url: r.imageUrl }] } : undefined,
  };
}

export default async function RecipePage({ params }: PageProps<'/[locale]/recipes/[slug]'>) {
  const { locale: loc, slug } = await params;
  const locale = loc as Locale;
  setRequestLocale(locale);
  const recipe = await getRecipeBySlug(slug);
  if (!recipe) notFound();
  const [t, tc, tn, store] = await Promise.all([getTranslations('recipes'), getTranslations('common'), getTranslations('nav'), getSetting('store')]);
  const title = tr(locale, recipe.titleEn, recipe.titleHi);
  const ingredients = (recipe.ingredients as Pair[]).map((i) => trPair(locale, i));
  const steps = (recipe.steps as Pair[]).map((s) => trPair(locale, s));
  const products = recipe.products.map((rp) => rp.product).filter((p) => !p.deletedAt && p.status !== 'DRAFT');
  const path = `/recipes/${slug}`;

  return (
    <>
      <Breadcrumbs locale={locale} items={[{ name: tn('breadcrumbHome'), href: '/' }, { name: tn('recipes'), href: '/recipes' }, { name: title, href: path }]} />
      <article className="container-page grid gap-8 py-6 md:grid-cols-[2fr_3fr] md:gap-12 md:py-10">
        <div className="relative aspect-[4/3] rounded-card bg-paper md:aspect-square">
          {recipe.imageUrl ? <Img src={recipe.imageUrl} alt={title} fill priority sizes="(min-width: 768px) 40vw, 100vw" className="object-contain p-6" /> : null}
        </div>
        <div>
          <h1 className="text-3xl md:text-4xl">{title}</h1>
          <p className="mt-3 text-lead text-ink-muted">{tr(locale, recipe.summaryEn, recipe.summaryHi)}</p>
          <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-[0.95rem]">
            <div className="flex gap-1.5"><dt className="font-semibold">{t('prep')}:</dt><dd>{tc('minutes', { count: recipe.prepMinutes })}</dd></div>
            {recipe.cookMinutes > 0 ? <div className="flex gap-1.5"><dt className="font-semibold">{t('cook')}:</dt><dd>{tc('minutes', { count: recipe.cookMinutes })}</dd></div> : null}
            <div><dd>{tc('serves', { count: recipe.servings })}</dd></div>
          </dl>
          <section aria-labelledby="ingredients" className="mt-8">
            <h2 id="ingredients" className="text-2xl">{t('ingredients')}</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-6 text-lead marker:text-saffron-500">
              {ingredients.map((i) => <li key={i}>{i}</li>)}
            </ul>
          </section>
          <section aria-labelledby="method" className="mt-8">
            <h2 id="method" className="text-2xl">{t('method')}</h2>
            <ol className="mt-3 space-y-4">
              {steps.map((s, i) => (
                <li key={i} className="flex gap-4">
                  <span aria-hidden="true" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-leaf-900 font-heading font-bold text-paper">{i + 1}</span>
                  <p className="pt-1 text-lead">{s}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </article>
      {products.length > 0 ? (
        <section aria-labelledby="shop-ingredients" className="container-page pb-12">
          <h2 id="shop-ingredients" className="mb-5 text-2xl">{t('shopIngredients')}</h2>
          <ProductGrid products={products} />
        </section>
      ) : null}
      <JsonLd
        data={recipeLd({
          name: title,
          description: tr(locale, recipe.summaryEn, recipe.summaryHi),
          path: localePath(locale, path),
          image: recipe.imageUrl ?? '/images/products/jaggery-powder-front.svg',
          prepMinutes: recipe.prepMinutes,
          cookMinutes: recipe.cookMinutes,
          servings: recipe.servings,
          ingredients,
          steps,
          author: store.brandName,
        })}
      />
    </>
  );
}
