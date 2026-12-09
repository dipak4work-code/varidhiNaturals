import { Img } from '@/components/ui/Img';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Arch } from '@/components/storefront/Arch';
import { CategoryTiles } from '@/components/storefront/CategoryTiles';
import { ComboCard } from '@/components/storefront/ComboCard';
import { ProductGrid } from '@/components/storefront/ProductCard';
import { RecipeCard } from '@/components/storefront/RecipeCard';
import { Section, SectionHeading } from '@/components/storefront/SectionHeading';
import { SwapGuide, type SwapRow } from '@/components/storefront/SwapGuide';
import { TrustRow } from '@/components/storefront/TrustRow';
import { whatsappHref } from '@/components/storefront/WhatsAppFab';
import { buttonClass } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { JsonLd } from '@/components/ui/JsonLd';
import { Stars } from '@/components/ui/Stars';
import { Link } from '@/i18n/navigation';
import { tr } from '@/lib/i18n-fields';
import { organizationLd } from '@/lib/seo/jsonld';
import { listCategories, listCombos, listProducts } from '@/server/services/catalog.service';
import { getBanners, getHomeSections, getPage } from '@/server/services/cms.service';
import { listRecentReviews, listRecipes } from '@/server/services/content.service';
import { getSettings } from '@/server/services/settings.service';

/** Home is driven by Banner (hero) and HomeSection rows (order, visibility, titles, config) — all admin-editable. */
export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tw, tc, ts, [hero], sections, { contact, store }] = await Promise.all([
    getTranslations('home'),
    getTranslations('whatsapp'),
    getTranslations('common'),
    getTranslations('sections'),
    getBanners('home_hero'),
    getHomeSections(),
    getSettings('contact', 'store'),
  ]);
  const keys = new Set(sections.map((s) => s.type));
  const [categories, products, combos, recipes, reviews, story] = await Promise.all([
    keys.has('categories') ? listCategories() : [],
    keys.has('productGrid') ? listProducts({}) : [],
    keys.has('combos') ? listCombos() : [],
    keys.has('recipes') ? listRecipes() : [],
    keys.has('reviews') ? listRecentReviews(6) : [],
    keys.has('story') ? getPage('our-story') : null,
  ]);

  const hi = locale === 'hi';
  const waHref = whatsappHref(contact.whatsappNumber, tw('prefill'));
  const title = hero ? (hi ? hero.titleHi : hero.titleEn) : t('heroTitle');
  const subtitle = hero ? (hi ? hero.subtitleHi : hero.subtitleEn) : t('heroBody');

  const render = (s: (typeof sections)[number]): ReactNode => {
    const heading = tr(locale, s.titleEn, s.titleHi) ?? '';
    const id = `home-${s.key}`;
    switch (s.type) {
      case 'trust':
        return <TrustRow key={s.key} />;
      case 'categories':
        return categories.length ? (
          <Section key={s.key} labelledBy={id}>
            <SectionHeading id={id} title={heading} />
            <CategoryTiles categories={categories} />
          </Section>
        ) : null;
      case 'productGrid':
        return products.length ? (
          <Section key={s.key} labelledBy={id} className="!pt-0">
            <SectionHeading id={id} title={heading} href="/shop" linkLabel={tc('viewAll')} />
            <ProductGrid products={products} />
          </Section>
        ) : null;
      case 'swapGuide': {
        const rows = ((s.config as { rows?: SwapRow[] })?.rows ?? []).filter((r) => r.fromEn && r.toEn);
        return rows.length ? (
          <Section key={s.key} labelledBy={id} className="!pt-0">
            <SectionHeading id={id} title={heading} />
            <SwapGuide rows={rows} />
          </Section>
        ) : null;
      }
      case 'combos':
        return combos.length ? (
          <Section key={s.key} labelledBy={id} className="!pt-0">
            <SectionHeading id={id} title={heading} href="/combos" linkLabel={tc('viewAll')} />
            <ul className="grid gap-4 md:grid-cols-2 md:gap-5">
              {combos.slice(0, 4).map((c) => <li key={c.id}><ComboCard combo={c} /></li>)}
            </ul>
          </Section>
        ) : null;
      case 'story': {
        if (!story) return null;
        const firstPara = tr(locale, story.bodyEn, story.bodyHi).split(/\n\s*\n/).find((p) => p.trim() && !p.startsWith('>') && !p.startsWith('#')) ?? '';
        return (
          <section key={s.key} aria-labelledby={id} className="bg-paper">
            <div className="container-page grid gap-6 py-12 md:grid-cols-[1fr_2fr] md:items-center">
              <h2 id={id} className="text-2xl md:text-3xl">{heading}</h2>
              <div>
                <p className="text-lead">{firstPara.replace(/[*_]/g, '')}</p>
                <Link href="/our-story" className={buttonClass('outline', 'md', 'mt-5')}>{ts('storyCta')}</Link>
              </div>
            </div>
          </section>
        );
      }
      case 'reviews':
        // Only real, moderated reviews are ever shown; the section hides until there are some.
        return reviews.length ? (
          <Section key={s.key} labelledBy={id}>
            <SectionHeading id={id} title={heading} />
            <ul className="grid gap-4 md:grid-cols-3">
              {reviews.map((r) => (
                <li key={r.id} className="rounded-card border border-line bg-paper p-5">
                  <Stars rating={r.rating} label={ts('ratingStars', { rating: r.rating })} />
                  <p className="mt-2">{r.text}</p>
                  <p className="mt-2 text-sm font-semibold text-ink-muted">
                    {r.authorName}{r.city ? `, ${r.city}` : ''} · <Link href={`/products/${r.product.slug}`} className="underline">{tr(locale, r.product.nameEn, r.product.nameHi)}</Link>
                  </p>
                </li>
              ))}
            </ul>
          </Section>
        ) : null;
      case 'recipes':
        return recipes.length ? (
          <Section key={s.key} labelledBy={id}>
            <SectionHeading id={id} title={heading} href="/recipes" linkLabel={tc('viewAll')} />
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 md:gap-5">
              {recipes.slice(0, 3).map((r) => <li key={r.id}><RecipeCard recipe={r} /></li>)}
            </ul>
          </Section>
        ) : null;
      case 'whatsappBand':
        return (
          <section key={s.key} aria-labelledby={id} className="bg-leaf-900 text-paper">
            <div className="container-page flex flex-col items-start gap-5 py-10 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 id={id} className="text-2xl text-paper md:text-3xl">{heading || ts('whatsappBandTitle')}</h2>
                <p className="mt-2 max-w-xl text-lead text-paper/90">{ts('whatsappBandBody')}</p>
              </div>
              <a href={waHref} target="_blank" rel="noopener noreferrer" className={buttonClass('add', 'lg')}>
                <Icon name="whatsapp" size={22} />
                {tw('orderOnWhatsapp')}
              </a>
            </div>
          </section>
        );
      default:
        return null;
    }
  };

  return (
    <>
      <section className="container-page grid items-center gap-8 py-8 md:grid-cols-2 md:py-14">
        <div>
          <h1 className="mt-3 text-[2.1rem] md:text-5xl">{title}</h1>
          {subtitle ? <p className="mt-4 max-w-xl text-lead text-ink-muted">{subtitle}</p> : null}
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={hero?.ctaHref ?? '/shop'} className={buttonClass('primary', 'lg')}>
              {hero ? (hi ? hero.ctaLabelHi : hero.ctaLabelEn) ?? t('shopNow') : t('shopNow')}
            </Link>
            <a href={waHref} target="_blank" rel="noopener noreferrer" className={buttonClass('outline', 'lg')}>
              <Icon name="whatsapp" size={22} />
              {tw('orderOnWhatsapp')}
            </a>
          </div>
        </div>
        <div className="mx-auto w-full max-w-[19rem] md:max-w-sm">
          <Arch>
            {hero?.imageUrl ? <Img src={hero.imageUrl} alt="" width={320} height={400} priority className="h-auto w-[78%] drop-shadow-xl" /> : null}
          </Arch>
        </div>
      </section>

      {sections.map(render)}

      <JsonLd
        data={organizationLd({
          brandName: store.brandName,
          legalName: store.legalName,
          addressLines: store.addressLines,
          city: store.city,
          pincode: store.pincode,
          state: store.state,
          phone: contact.customerCarePhone,
          email: contact.customerCareEmail,
          logoPath: '/images/logo-stacked.png',
        })}
      />
    </>
  );
}
