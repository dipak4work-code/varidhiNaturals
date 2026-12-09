'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { useRouter } from '@/i18n/navigation';
import { useCart } from '@/components/storefront/CartContext';
import { usePayment } from '@/components/storefront/usePayment';
import { buttonClass } from '@/components/ui/Button';
import { startPaymentAction } from './actions';

/** "Pay now" for an order still awaiting payment (gateway closed, failed, or gateway call failed at checkout). */
export function PayNow({ orderNumber, label }: { orderNumber: string; label: string }) {
  const te = useTranslations('errors');
  const t = useTranslations('checkout');
  const router = useRouter();
  const { setCount } = useCart();
  const { pay, sheet } = usePayment();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  const onClick = () =>
    start(async () => {
      setMsg(null);
      const res = await startPaymentAction(orderNumber);
      if (!res.ok) return setMsg(te.has(res.error) ? te(res.error) : te('generic'));
      const outcome = await pay(res.data);
      if (outcome === 'paid') setCount(0);
      else setMsg(outcome === 'failed' ? t('paymentFailed') : t('paymentCancelled'));
      router.refresh();
    });

  return (
    <div>
      <button type="button" onClick={onClick} disabled={pending} className={buttonClass('add', 'lg', 'w-full sm:w-auto')}>{label}</button>
      {msg ? <p role="alert" className="mt-2 text-sm font-semibold text-[#B00020]">{msg}</p> : null}
      {sheet}
    </div>
  );
}
