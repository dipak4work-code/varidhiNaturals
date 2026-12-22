'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Price } from '@/components/ui/Price';
import { cn } from '@/components/ui/cn';
import { discountPercent, formatPaise, pricePer100g } from '@/lib/money';
import { AddToCartButton } from './AddToCartButton';

export interface PurchaseVariant {
  id: string;
  label: string;
  weightGrams: number;
  pricePaise: number;
  mrpPaise: number;
  stock: number;
}

/**
 * Size selector (buttons), price block, optional subscribe-and-save toggle and Add button.
 * On mobile, a sticky add-to-cart bar appears once the main button scrolls out of view.
 */
export function ProductPurchase({
  name,
  variants,
  subscription,
  introductory = false,
}: {
  name: string;
  variants: PurchaseVariant[];
  subscription: { enabled: boolean; discountPercent: number; intervalsDays: number[] };
  /** Setting features.introductoryPrice: label a below-MRP price as the launch offer. */
  introductory?: boolean;
}) {
  const t = useTranslations('product');
  const tc = useTranslations('common');
  const [selectedId, setSelectedId] = useState(variants[0]!.id);
  const [subscribe, setSubscribe] = useState(false);
  const [interval, setIntervalDays] = useState(subscription.intervalsDays[0] ?? 30);
  const [showSticky, setShowSticky] = useState(false);
  const mainRef = useRef<HTMLDivElement>(null);
  const v = variants.find((x) => x.id === selectedId) ?? variants[0]!;
  const off = discountPercent(v.mrpPaise, v.pricePaise);
  const out = v.stock <= 0;

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setShowSticky(!entry!.isIntersecting && entry!.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const item = subscribe ? { variantId: v.id, subscribeDays: interval } : { variantId: v.id };

  return (
    <div className="space-y-5">
      {variants.length > 1 ? (
        <fieldset>
          <legend className="font-heading font-semibold text-ink">{t('chooseSize')}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {variants.map((x) => (
              <label
                key={x.id}
                className={cn(
                  'inline-flex min-h-11 cursor-pointer items-center rounded-pill border-2 px-5 font-heading font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-saffron-500',
                  x.id === v.id ? 'border-leaf-900 bg-leaf-900 text-paper' : 'border-line bg-paper text-ink hover:border-leaf-900',
                )}
              >
                <input type="radio" name="variant" value={x.id} checked={x.id === v.id} onChange={() => setSelectedId(x.id)} className="sr-only" />
                {x.label}
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="font-heading font-semibold text-ink">{v.label}</p>
      )}

      <div>
        {introductory && off > 0 ? (
          <p className="mb-2 w-fit rounded-pill bg-lime-500 px-3 py-1 text-sm font-semibold text-leaf-950">{t('introductoryPrice')}</p>
        ) : null}
        <Price pricePaise={v.pricePaise} mrpPaise={v.mrpPaise} size="lg" />
        <p className="mt-1 text-[0.95rem] text-ink-muted">
          {t('inclTaxes')}
          {off > 0 ? (
            <>
              {' · '}
              <span className="font-semibold text-leaf-900">{t('saveVsMrp', { amount: formatPaise(v.mrpPaise - v.pricePaise), percent: off })}</span>
            </>
          ) : null}
        </p>
        <p className="text-[0.95rem] text-ink-muted">{tc('perHundredGrams', { price: formatPaise(pricePer100g(v.pricePaise, v.weightGrams)) })} · {tc('inclGst')}</p>
      </div>

      {subscription.enabled ? (
        <div className="rounded-card border border-line bg-paper p-4">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
            <input type="checkbox" checked={subscribe} onChange={(e) => setSubscribe(e.target.checked)} className="size-5 accent-[#1F4D0B]" />
            {t('subscribe', { percent: subscription.discountPercent })}
          </label>
          {subscribe ? (
            <div className="mt-2 flex flex-wrap items-center gap-2 pl-8">
              {subscription.intervalsDays.map((d) => (
                <button key={d} type="button" onClick={() => setIntervalDays(d)} aria-pressed={d === interval} className={cn('min-h-11 rounded-pill border-2 px-4 font-semibold', d === interval ? 'border-leaf-900 text-leaf-900' : 'border-line text-ink-muted')}>
                  {d}
                </button>
              ))}
              <p className="w-full text-sm text-ink-muted">{t('subscribeHint', { days: interval })}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      <div ref={mainRef}>
        <AddToCartButton item={item} size="lg" className="w-full md:w-auto md:min-w-64" disabled={out} label={out ? tc('outOfStock') : tc('addToCartLong')} />
      </div>

      <div
        inert={!showSticky}
        className={cn(
          'fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-paper px-4 py-2.5 shadow-[0_-6px_20px_rgba(43,36,22,0.08)] transition-transform md:hidden',
          showSticky ? 'translate-y-0' : 'pointer-events-none translate-y-[200%]',
        )}
      >
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-ink-muted">{name} · {v.label}</p>
            <Price pricePaise={v.pricePaise} mrpPaise={v.mrpPaise} />
          </div>
          <AddToCartButton item={item} size="md" disabled={out} label={out ? tc('outOfStock') : tc('addToCart')} />
        </div>
      </div>
    </div>
  );
}
