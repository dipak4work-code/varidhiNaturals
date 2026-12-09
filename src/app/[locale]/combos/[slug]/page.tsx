import type { Metadata } from 'next';
import { Img } from '@/components/ui/Img';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AddToCartButton } from '@/components/storefront/AddToCartButton';
import { Breadcrumbs } from '@/components/storefront/Breadcrumbs';
import { Chip } from '@/components/ui/Chip';
import { JsonLd } from '@/components/ui/JsonLd';
import { Price } from '@/components/ui/Price';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { tr } from '@/lib/i18n-fields';
import { formatPaise } from '@/lib/money';
import { productLd } from '@/lib/seo/jsonld';
import { alternatesFor, localePath } from '@/lib/seo/urls';
import { getComboBySlug, listCatalogSlugs } from '@/server/services/catalog.service';
import { getSetting } from '@/server/services/settings.service';

export async function generateStaticParams() {
  const { combos } = await listCatalogSlugs();
  return combos.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: PageProps<'/[locale]/combos/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const c = await getComboBySlug(slug);
  if (!c) return {};
  return {
    title: tr(locale, c.nameEn, c.nameHi),
    description: `${tr(locale, c.descriptionEn, c.descriptionHi)} ${formatPaise(c.pricePaise)}`,
    alternates: alternatesFor(locale as Locale, `/combos/${slug}`),
  };
}

export default async function ComboPage({ params }: PageProps<'/[locale]/combos/[slug]'>) {
  const { locale: loc, slug } = await params;
  const locale = loc as Locale;
  setRequestLocale(locale);
  const combo = await getComboBySlug(slug);
  if (!combo) notFound();
  const [t, tc, tn, store] = await Promise.all([getTranslations('combos'), getTranslations('common'), getTranslations('nav'), getSetting('store')]);
  const name = tr(locale, combo.nameEn, combo.nameHi);
  const save = combo.compareAtPaise - combo.pricePaise;
  const path = `/combos/${slug}`;

  return (
    <>
      <Breadcrumbs locale={locale} items={[{ name: tn('breadcrumbHome'), href: '/' }, { name: tn('combos'), href: '/combos' }, { name, href: path }]} />
      <div className="container-page grid gap-8 py-6 md:grid-cols-2 md:gap-12 md:py-10">
        {/* Real combo photos are 3:2 and fill the frame; SVG placeholders sit padded in a square. */}
        {combo.imageUrl && !/\.svg($|\?)/i.test(combo.imageUrl) ? (
          <div className="relative aspect-[3/2] self-start overflow-hidden rounded-card bg-paper">
            <Img src={combo.imageUrl} alt={name} fill priority sizes="(min-width: 768px) 45vw, 100vw" className="object-cover" />
          </div>
        ) : (
          <div className="relative aspect-square rounded-card bg-paper">
            {combo.imageUrl ? <Img src={combo.imageUrl} alt={name} fill priority sizes="(min-width: 768px) 45vw, 100vw" className="object-contain p-8" /> : null}
          </div>
        )}
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {combo.badge === 'bestValue' ? <Chip tone="leaf">{tc('bestValue')}</Chip> : null}
            {combo.badge === 'seasonal' ? <Chip tone="leaf">{tc('seasonal')}</Chip> : null}
            {combo.isGiftBox ? <Chip tone="earth">{tc('giftBox')}</Chip> : null}
            {combo.freeDelivery ? <Chip>{tc('freeDelivery')}</Chip> : null}
          </div>
          <h1 className="text-3xl md:text-4xl">{name}</h1>
          <p className="text-lead">{tr(locale, combo.descriptionEn, combo.descriptionHi)}</p>
          <div>
            <Price pricePaise={combo.pricePaise} size="lg" />
            {save > 0 ? (
              <p className="mt-1 text-[0.95rem] text-ink-muted">
                {tc('boughtSeparately', { price: formatPaise(combo.compareAtPaise) })} · <span className="font-semibold text-leaf-900">{tc('youSave', { amount: formatPaise(save) })}</span>
              </p>
            ) : null}
            <p className="text-[0.95rem] text-ink-muted">{tc('inclGst')}</p>
          </div>
          <AddToCartButton item={{ comboId: combo.id }} size="lg" label={tc('addToCartLong')} className="w-full md:w-auto md:min-w-64" />
          {combo.isGiftBox ? <p className="text-ink-muted">{t('giftNote')}</p> : null}

          <section aria-labelledby="contents" className="rounded-card border border-line bg-paper p-5">
            <h2 id="contents" className="text-xl">{t('contents')}</h2>
            <ul className="mt-3 divide-y divide-line">
              {combo.items.map((it) => (
                <li key={it.id} className="flex items-center justify-between gap-4 py-2.5">
                  <Link href={`/products/${it.variant.product.slug}`} className="font-semibold text-leaf-900 hover:underline">
                    {it.qty > 1 ? `${it.qty} × ` : ''}
                    {tr(locale, it.variant.product.nameEn, it.variant.product.nameHi)} · {it.variant.label}
                  </Link>
                  <span className="text-ink-muted">{formatPaise(it.variant.pricePaise * it.qty)}</span>
                </li>
              ))}
              {combo.extraItemsEn ? <li className="py-2.5 text-ink-muted">{tr(locale, combo.extraItemsEn, combo.extraItemsHi)}</li> : null}
            </ul>
          </section>
        </div>
      </div>
      <JsonLd
        data={productLd({
          name,
          description: tr(locale, combo.descriptionEn, combo.descriptionHi),
          path: localePath(locale, path),
          images: combo.imageUrl ? [combo.imageUrl] : [],
          brand: store.brandName,
          offers: [{ sku: `COMBO-${combo.slug}`, pricePaise: combo.pricePaise, inStock: true, weightGrams: 0 }],
        })}
      />
    </>
  );
}
