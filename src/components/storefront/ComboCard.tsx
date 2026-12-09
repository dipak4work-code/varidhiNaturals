import { Img } from '@/components/ui/Img';
import { useLocale, useTranslations } from 'next-intl';
import { Chip } from '@/components/ui/Chip';
import { Price } from '@/components/ui/Price';
import { Link } from '@/i18n/navigation';
import { tr } from '@/lib/i18n-fields';
import { formatPaise } from '@/lib/money';
import type { ComboData } from '@/server/services/catalog.service';
import { AddToCartButton } from './AddToCartButton';

/** "Compare at" is the sum of component website prices, shown as "Bought separately", never as a struck MRP. */
export function ComboCard({ combo }: { combo: ComboData }) {
  const locale = useLocale();
  const t = useTranslations('common');
  const save = combo.compareAtPaise - combo.pricePaise;
  const href = `/combos/${combo.slug}`;
  const badge = combo.badge === 'bestValue' ? t('bestValue') : combo.badge === 'seasonal' ? t('seasonal') : null;

  // Real combo photos are 3:2 lifestyle shots: shown full-width above the text. SVG placeholders keep the side layout.
  const photo = !!combo.imageUrl && !/\.svg($|\?)/i.test(combo.imageUrl);

  return (
    <article className={`relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-paper ${photo ? '' : 'sm:flex-row'}`}>
      <div className={photo ? 'relative aspect-[3/2] bg-cream-100' : 'relative aspect-[4/3] bg-cream-100 sm:aspect-auto sm:w-2/5'}>
        {combo.imageUrl ? (
          <Img
            src={combo.imageUrl}
            alt=""
            fill
            sizes={photo ? '(min-width: 1024px) 45vw, (min-width: 640px) 50vw, 100vw' : '(min-width: 640px) 20vw, 100vw'}
            className={photo ? 'object-cover' : 'object-contain p-4'}
          />
        ) : null}
        <span className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {badge ? <Chip tone="leaf">{badge}</Chip> : null}
          {combo.freeDelivery ? <Chip>{t('freeDelivery')}</Chip> : null}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="font-heading text-lg leading-snug text-ink">
          <Link href={href} className="after:absolute after:inset-0">{tr(locale, combo.nameEn, combo.nameHi)}</Link>
        </h3>
        <ul className="text-[0.95rem] text-ink-muted">
          {combo.items.map((it) => (
            <li key={it.id}>
              {it.qty > 1 ? `${it.qty} × ` : ''}
              {tr(locale, it.variant.product.nameEn, it.variant.product.nameHi).split(',')[0]} {it.variant.label}
            </li>
          ))}
          {combo.extraItemsEn ? <li>{tr(locale, combo.extraItemsEn, combo.extraItemsHi)}</li> : null}
        </ul>
        <div className="mt-auto pt-2">
          <Price pricePaise={combo.pricePaise} />
          {save > 0 ? (
            <p className="text-sm text-ink-muted">
              {t('boughtSeparately', { price: formatPaise(combo.compareAtPaise) })} · <span className="font-semibold text-leaf-900">{t('youSave', { amount: formatPaise(save) })}</span>
            </p>
          ) : null}
        </div>
        <div className="relative z-10 mt-2">
          <AddToCartButton item={{ comboId: combo.id }} label={t('addToCartLong')} className="w-full sm:w-auto" />
        </div>
      </div>
    </article>
  );
}
