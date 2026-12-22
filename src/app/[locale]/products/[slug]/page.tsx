import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Breadcrumbs } from '@/components/storefront/Breadcrumbs';
import { Gallery, type GalleryImage } from '@/components/storefront/Gallery';
import { PincodeCheck } from '@/components/storefront/PincodeCheck';
import { ProductGrid } from '@/components/storefront/ProductCard';
import { ProductPurchase } from '@/components/storefront/ProductPurchase';
import { Section, SectionHeading } from '@/components/storefront/SectionHeading';
import { Chip } from '@/components/ui/Chip';
import { JsonLd } from '@/components/ui/JsonLd';
import { Stars } from '@/components/ui/Stars';
import type { Locale } from '@/i18n/routing';
import { tr } from '@/lib/i18n-fields';
import { formatPaise } from '@/lib/money';
import { faqLd, productLd } from '@/lib/seo/jsonld';
import { alternatesFor, localePath } from '@/lib/seo/urls';
import { getProductBySlug, getProductRating, listCatalogSlugs } from '@/server/services/catalog.service';
import { getSettings } from '@/server/services/settings.service';
import { onlineCheckoutOn } from '@/server/ordering-mode';

type Faq = { qEn: string; qHi: string; aEn: string; aHi: string };

export async function generateStaticParams() {
  const { products } = await listCatalogSlugs();
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<'/[locale]/products/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const p = await getProductBySlug(slug);
  if (!p) return {};
  const name = tr(locale, p.nameEn, p.nameHi);
  const v = p.variants[0];
  const description = (tr(locale, p.shortEn, p.shortHi) ?? tr(locale, p.descriptionEn, p.descriptionHi)) + (v ? ` · ${formatPaise(v.pricePaise)}` : '');
  const front = p.images.find((i) => i.kind === 'FRONT');
  return {
    title: v ? `${name} ${v.label}` : name,
    description,
    alternates: alternatesFor(locale as Locale, `/products/${slug}`),
    openGraph: { title: name, description, images: front ? [{ url: front.url }] : undefined },
  };
}

export default async function ProductPage({ params }: PageProps<'/[locale]/products/[slug]'>) {
  const { locale: loc, slug } = await params;
  const locale = loc as Locale;
  setRequestLocale(locale);
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const [t, tn, tc, ts, rating, { store, contact, subscription, features }] = await Promise.all([
    getTranslations('product'),
    getTranslations('nav'),
    getTranslations('common'),
    getTranslations('sections'),
    getProductRating(product.id),
    getSettings('store', 'contact', 'subscription', 'features'),
  ]);

  const name = tr(locale, product.nameEn, product.nameHi);
  const altName = locale === 'hi' ? product.nameEn : product.nameHi;
  const comingSoon = product.status === 'COMING_SOON' || product.variants.length === 0;
  const images: GalleryImage[] = product.images.map((i) => ({ url: i.url, alt: tr(locale, i.altEn, i.altHi), kind: i.kind, label: i.label }));
  const faqs = (Array.isArray(product.faqs) ? product.faqs : []) as Faq[];
  const customerCare = product.customerCareText || `${contact.customerCarePhone} · ${contact.customerCareEmail}`;
  const categoryName = tr(locale, product.category.nameEn, product.category.nameHi);
  const path = `/products/${slug}`;

  const details: Array<[string, string | null]> = [
    [t('ingredients'), tr(locale, product.ingredientsEn, product.ingredientsHi)],
    [t('netQuantity'), product.netQuantityText],
    [t('mrpLabel'), product.variants.map((v) => `${v.label}: ${formatPaise(v.mrpPaise)}`).join(' · ') || null],
    [t('bestBefore'), product.bestBeforeText],
    [t('storage'), tr(locale, product.storageEn, product.storageHi)],
    [t('manufacturer'), product.manufacturerText],
    [t('origin'), product.countryOfOrigin],
    [t('customerCare'), customerCare],
    [t('fssai'), store.fssaiLicence],
    [t('hsn'), product.hsnCode],
  ];

  return (
    <>
      <Breadcrumbs
        locale={locale}
        items={[
          { name: tn('breadcrumbHome'), href: '/' },
          { name: tn('shop'), href: '/shop' },
          { name: categoryName, href: `/shop/${product.category.slug}` },
          { name, href: path },
        ]}
      />

      <div className="container-page grid gap-8 py-6 md:grid-cols-2 md:gap-12 md:py-10">
        <Gallery id="product-gallery" images={images} tinted={product.category.tint === 'salt-pink'} />

        <div className="space-y-6">
          <div>
            <h1 className="text-3xl md:text-4xl">{name}</h1>
            <p lang={locale === 'hi' ? 'en' : 'hi'} className="mt-1 text-lead text-ink-muted">{altName}</p>
            {rating.count > 0 ? (
              <p className="mt-2 flex items-center gap-2 text-[0.95rem] text-ink-muted">
                <Stars rating={rating.average} label={ts('ratingStars', { rating: rating.average.toFixed(1) })} />
                {t('ratingOutOf', { rating: rating.average.toFixed(1), count: rating.count })}
              </p>
            ) : null}
            <p className="mt-4 text-lead">{tr(locale, product.descriptionEn, product.descriptionHi)}</p>
          </div>

          {comingSoon ? (
            <div className="rounded-card bg-paper p-5">
              <Chip tone="earth">{tc('comingSoon')}</Chip>
              <p className="mt-2 text-ink-muted">{t('comingSoonBody')}</p>
            </div>
          ) : (
            <ProductPurchase
              name={name}
              variants={product.variants.map((v) => ({ id: v.id, label: v.label, weightGrams: v.weightGrams, pricePaise: v.pricePaise, mrpPaise: v.mrpPaise, stock: v.stock }))}
              subscription={{ enabled: features.subscriptions, discountPercent: subscription.discountPercent, intervalsDays: subscription.intervalsDays }}
              introductory={features.introductoryPrice}
            />
          )}

          {!comingSoon ? <PincodeCheck showPayment={onlineCheckoutOn(features)} /> : null}
        </div>
      </div>

      <div className="container-page grid gap-8 pb-6 md:grid-cols-2 md:gap-12">
        {product.howToUseEn ? (
          <section aria-labelledby="how-to-use">
            <h2 id="how-to-use" className="text-2xl">{t('howToUse')}</h2>
            <p className="mt-3 text-lead">{tr(locale, product.howToUseEn, product.howToUseHi)}</p>
          </section>
        ) : null}

        <section aria-labelledby="details" className="rounded-card border border-line bg-paper p-5 md:p-6">
          <h2 id="details" className="text-2xl">{t('details')}</h2>
          <dl className="mt-4 divide-y divide-line">
            {details.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="grid gap-1 py-2.5 sm:grid-cols-[11rem_1fr] sm:gap-4">
                <dt className="font-semibold text-ink">{k}</dt>
                <dd className="text-ink-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {product.boughtTogether.length > 0 ? (
        <Section labelledBy="fbt">
          <SectionHeading id="fbt" title={t('fbt')} />
          <ProductGrid products={product.boughtTogether.map((b) => b.relatedProduct)} />
        </Section>
      ) : null}

      <Section labelledBy="reviews" className="!pt-0">
        <SectionHeading id="reviews" title={t('reviews')} />
        {product.reviews.length === 0 ? (
          <p className="text-ink-muted">{t('noReviews')}</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {product.reviews.map((r) => (
              <li key={r.id} className="rounded-card border border-line bg-paper p-5">
                <Stars rating={r.rating} label={ts('ratingStars', { rating: r.rating })} />
                <p className="mt-2">{r.text}</p>
                <p className="mt-2 text-sm font-semibold text-ink-muted">{r.authorName}{r.city ? `, ${r.city}` : ''}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {faqs.length > 0 ? (
        <Section labelledBy="faqs" className="!pt-0">
          <SectionHeading id="faqs" title={t('faqs')} />
          <div className="divide-y divide-line rounded-card border border-line bg-paper">
            {faqs.map((f) => (
              <details key={f.qEn} className="group px-5 py-1">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {locale === 'hi' ? f.qHi : f.qEn}
                  <span aria-hidden="true" className="text-xl text-earth-600 group-open:rotate-45">+</span>
                </summary>
                <p className="pb-4 text-ink-muted">{locale === 'hi' ? f.aHi : f.aEn}</p>
              </details>
            ))}
          </div>
          <JsonLd data={faqLd(faqs.map((f) => ({ q: locale === 'hi' ? f.qHi : f.qEn, a: locale === 'hi' ? f.aHi : f.aEn })))} />
        </Section>
      ) : null}

      <JsonLd
        data={productLd({
          name,
          description: tr(locale, product.descriptionEn, product.descriptionHi),
          path: localePath(locale, path),
          images: images.map((i) => i.url),
          brand: store.brandName,
          category: categoryName,
          offers: comingSoon ? [] : product.variants.map((v) => ({ sku: v.sku, pricePaise: v.pricePaise, inStock: v.stock > 0, weightGrams: v.weightGrams })),
          rating: { value: rating.average, count: rating.count },
        })}
      />
    </>
  );
}
