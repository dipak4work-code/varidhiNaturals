'use client';

import { useTranslations } from 'next-intl';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { cartCountAction } from '@/app/[locale]/cart/actions';

/**
 * Cart item count for the header badge. Loaded client-side so the storefront layout stays free of
 * per-user reads (pages remain ISR-cacheable). A localStorage copy avoids a badge flash between pages.
 */
const KEY = 'vn_cart_count';
const CartCtx = createContext<{ count: number; setCount: (n: number) => void }>({ count: 0, setCount: () => {} });

export function CartProvider({ children }: { children: ReactNode }) {
  const [count, setCountState] = useState(0);
  const setCount = useCallback((n: number) => {
    setCountState(n);
    try {
      localStorage.setItem(KEY, String(n));
    } catch {}
  }, []);
  useEffect(() => {
    const cached = Number(localStorage.getItem(KEY) ?? 0);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from storage after mount (no SSR mismatch)
    if (cached) setCountState(cached);
    cartCountAction().then(setCount, () => {});
  }, [setCount]);
  return <CartCtx.Provider value={{ count, setCount }}>{children}</CartCtx.Provider>;
}

export const useCart = () => useContext(CartCtx);

/** Visible count is decorative; screen readers get "3 items in cart" from the sr-only text. */
export function CartCountBadge() {
  const { count } = useCart();
  const t = useTranslations('nav');
  if (!count) return null;
  return (
    <>
      <span aria-hidden="true" className="absolute right-0.5 top-0.5 min-w-5 rounded-pill bg-saffron-500 px-1 text-center text-xs font-bold leading-5 text-saffron-ink">
        {count > 99 ? '99+' : count}
      </span>
      <span className="sr-only">, {t('cartCount', { count })}</span>
    </>
  );
}
