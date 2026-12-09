'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { useRouter } from '@/i18n/navigation';
import { Icon } from '@/components/ui/Icon';
import { buttonClass } from '@/components/ui/Button';
import { useCart } from '@/components/storefront/CartContext';
import { formatPaise } from '@/lib/money';
import { applyCouponAction, removeCouponAction, updateCartItemAction } from './actions';

function useErrorText() {
  const te = useTranslations('errors');
  return (error: string, details?: Record<string, unknown>) => (te.has(error) ? te(error, (details ?? {}) as Record<string, string | number>) : te('generic'));
}

/** Quantity stepper + remove for one cart line. Re-renders the server page after each change. */
export function QtyControls({ itemId, qty, name, max }: { itemId: string; qty: number; name: string; max: number }) {
  const t = useTranslations('cart');
  const errorText = useErrorText();
  const router = useRouter();
  const { setCount } = useCart();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const set = (n: number) =>
    start(async () => {
      setError(null);
      const res = await updateCartItemAction(itemId, n);
      if (res.ok) {
        setCount(res.data.count);
        router.refresh();
      } else setError(errorText(res.error, res.details));
    });

  const btn = 'inline-flex h-11 w-11 items-center justify-center text-leaf-900 disabled:opacity-40';
  return (
    <div>
      <div className="flex items-center gap-3">
        <div className="inline-flex items-center rounded-pill border border-line bg-paper" aria-busy={pending}>
          <button type="button" className={btn} onClick={() => set(qty - 1)} disabled={pending || qty <= 1} aria-label={t('decrease', { name })}>
            <Icon name="minus" size={18} />
          </button>
          <span className="min-w-8 text-center font-semibold tabular-nums" aria-label={t('qtyOf', { name })}>{qty}</span>
          <button type="button" className={btn} onClick={() => set(qty + 1)} disabled={pending || qty >= max} aria-label={t('increase', { name })}>
            <Icon name="plus" size={18} />
          </button>
        </div>
        <button type="button" onClick={() => set(0)} disabled={pending} className="min-h-11 px-2 text-sm font-semibold text-earth-600 underline underline-offset-2">
          {t('remove')}
        </button>
      </div>
      {error ? <p role="alert" className="mt-1 text-sm text-[#B00020]">{error}</p> : null}
    </div>
  );
}

export function CouponForm({ applied }: { applied: { code: string; discountPaise: number } | null }) {
  const t = useTranslations('cart');
  const errorText = useErrorText();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (applied) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-leaf-900/30 bg-lime-500/15 px-4 py-3">
        <p className="font-semibold text-leaf-900">{t('couponApplied', { code: applied.code, amount: formatPaise(applied.discountPaise) })}</p>
        <button
          type="button"
          disabled={pending}
          className="min-h-11 text-sm font-semibold text-earth-600 underline underline-offset-2"
          onClick={() => start(async () => { await removeCouponAction(); router.refresh(); })}
        >
          {t('removeCoupon')}
        </button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setMsg(null);
          const res = await applyCouponAction(code);
          if (!res.ok) return setMsg(errorText(res.error, res.details));
          if (res.data.applied) return router.refresh();
          const r = res.data.rejection ?? 'NOT_FOUND';
          setMsg(t(`couponRejected.${r}`, { amount: formatPaise(res.data.minOrderPaise ?? 0) }));
        });
      }}
    >
      <label htmlFor="coupon" className="font-semibold">{t('coupon')}</label>
      <div className="flex gap-2">
        <input
          id="coupon"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder={t('couponPlaceholder')}
          autoComplete="off"
          maxLength={30}
          className="h-11 min-w-0 flex-1 rounded-pill border border-line bg-paper px-4 uppercase focus:border-leaf-900 focus:outline-none"
        />
        <button type="submit" disabled={pending || code.trim().length < 2} className={buttonClass('outline', 'sm')}>{t('apply')}</button>
      </div>
      {msg ? <p role="alert" className="text-sm text-[#B00020]">{msg}</p> : null}
    </form>
  );
}
