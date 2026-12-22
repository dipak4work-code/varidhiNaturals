import { Img } from '@/components/ui/Img';
import { useLocale, useTranslations } from 'next-intl';
import { Chip } from '@/components/ui/Chip';
import { Price } from '@/components/ui/Price';
import { cn } from '@/components/ui/cn';
import { Link } from '@/i18n/navigation';
import { tr } from '@/lib/i18n-fields';
import { discountPercent, formatPaise, pricePer100g } from '@/lib/money';
import type { ProductCardData } from '@/server/services/catalog.service';
import { getSetting } from '@/server/settings';
import { AddToCartButton } from './AddToCartButton';

/** Product card: image, discount chip, name + Hindi name, size, price, struck MRP, ₹/100 g incl. GST, Add. */
/** `headingLevel` 2 where the grid sits directly under the page h1 (shop, search); 3 inside titled sections. */
/** `introductory` (Setting features.introductoryPrice) labels a below-MRP price as the launch offer. */
export function ProductCard({ product, priority = false, headingLevel = 3, introductory = false }: { product: ProductCardData; priority?: boolean; headingLevel?: 2 | 3; introductory?: boolean }) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  const locale = useLocale();
  const t = useTranslations('common');
  const v = product.variants[0];
  const img = product.images[0];
  const comingSoon = product.status === 'COMING_SOON' || !v;
  const off = v ? discountPercent(v.mrpPaise, v.pricePaise) : 0;
  const primary = tr(locale, product.nameEn, product.nameHi);
  const secondary = locale === 'hi' ? product.nameEn.split(',')[0] : product.nameHi;
  const href = `/products/${product.slug}`;

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-paper">
      <Link href={href} className="relative block" tabIndex={-1} aria-hidden="true">
        <div className={cn('relative aspect-square', product.category.tint === 'salt-pink' ? 'bg-salt-pink/60' : 'bg-cream-100')}>
          {img ? (
            <Img src={img.url} alt="" fill sizes="(min-width: 1024px) 22vw, (min-width: 640px) 33vw, 50vw" priority={priority} className="object-contain p-4 transition-transform duration-300 group-hover:scale-[1.03]" />
          ) : null}
        </div>
        <span className="absolute left-3 top-3">
          {comingSoon ? <Chip tone="earth" className="bg-paper">{t('comingSoon')}</Chip> : off > 0 ? <Chip>{t('off', { percent: off })}</Chip> : null}
        </span>
      </Link>

      <div className="flex flex-1 flex-col gap-1 p-3.5 md:p-4">
        <H className="font-heading text-base leading-snug text-ink md:text-[1.05rem]">
          <Link href={href} className="after:absolute after:inset-0">
            {primary}
          </Link>
        </H>
        <p lang={locale === 'hi' ? 'en' : 'hi'} className="text-[0.95rem] text-ink-muted">{secondary}</p>

        {v && !comingSoon ? (
          <>
            <p className="text-[0.95rem] text-ink-muted">{v.label}</p>
            <div className="mt-auto pt-2">
              {introductory && off > 0 ? <p className="text-sm font-semibold text-earth-600">{t('introductoryPrice')}</p> : null}
              <Price pricePaise={v.pricePaise} mrpPaise={v.mrpPaise} />
              <p className="text-sm text-ink-muted">
                {t('perHundredGrams', { price: formatPaise(pricePer100g(v.pricePaise, v.weightGrams)) })} · {t('inclGst')}
              </p>
            </div>
            <div className="relative z-10 mt-3">
              <AddToCartButton item={{ variantId: v.id }} className="w-full" disabled={v.stock <= 0} label={v.stock <= 0 ? t('outOfStock') : undefined} />
            </div>
          </>
        ) : (
          <p className="mt-auto pt-2 text-[0.95rem] font-semibold text-earth-600">{t('comingSoon')}</p>
        )}
      </div>
    </article>
  );
}

export async function ProductGrid({ products, priorityCount = 0, headingLevel = 3 }: { products: ProductCardData[]; priorityCount?: number; headingLevel?: 2 | 3 }) {
  const { introductoryPrice } = await getSetting('features');
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-5 lg:grid-cols-4">
      {products.map((p, i) => (
        <li key={p.id}>
          <ProductCard product={p} priority={i < priorityCount} headingLevel={headingLevel} introductory={introductoryPrice} />
        </li>
      ))}
    </ul>
  );
}
