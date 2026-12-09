'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState, useTransition } from 'react';
import { addToCartAction } from '@/app/[locale]/cart/actions';
import { Link } from '@/i18n/navigation';
import { buttonClass, type ButtonSize } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { track } from '@/lib/track';
import { useCart } from './CartContext';

/** Add a variant or combo to the cart via a Server Action, update the header badge, show a short confirmation. */
export function AddToCartButton({
  item,
  label,
  size = 'sm',
  className,
  disabled,
}: {
  item: { variantId: string; qty?: number; subscribeDays?: number } | { comboId: string; qty?: number };
  label?: string;
  size?: ButtonSize;
  className?: string;
  disabled?: boolean;
}) {
  const t = useTranslations('common');
  const te = useTranslations('errors');
  const { setCount } = useCart();
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(id);
  }, [note]);

  const onClick = () =>
    start(async () => {
      const res = await addToCartAction(item);
      if (res.ok) {
        setCount(res.data.count);
        const a = res.data.added;
        track({ name: 'add_to_cart', value: (a.pricePaise * a.qty) / 100, items: [{ id: a.id, name: a.name, price: a.pricePaise / 100, quantity: a.qty }] });
        setNote({ ok: true, text: t('added') });
      } else {
        const key = te.has(res.error) ? res.error : 'generic';
        setNote({ ok: false, text: te(key, (res.details ?? {}) as Record<string, string | number>) });
      }
    });

  return (
    <span className="relative inline-flex">
      <button type="button" disabled={disabled || pending} aria-busy={pending} onClick={onClick} className={buttonClass('add', size, className)}>
        <Icon name={note?.ok ? 'check' : 'plus'} size={18} />
        {label ?? t('addToCart')}
      </button>
      <span role="status" aria-live="polite" className="sr-only">{note?.text ?? ''}</span>
      {note ? (
        <span className="absolute bottom-full right-0 z-20 mb-2 flex w-64 items-center justify-between gap-2 rounded-xl bg-ink px-3 py-2 text-sm text-paper shadow-lg">
          <span>{note.text}</span>
          {note.ok ? (
            <Link href="/cart" className="shrink-0 font-semibold text-lime-500 underline underline-offset-2">
              {t('viewCart')}
            </Link>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
