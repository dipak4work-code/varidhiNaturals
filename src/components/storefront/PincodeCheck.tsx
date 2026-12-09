'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, useTransition } from 'react';
import { Icon } from '@/components/ui/Icon';
import { checkPincodeAction } from '@/app/[locale]/products/actions';
import type { PincodeCheck as Result } from '@/server/services/delivery.service';

const STORAGE_KEY = 'vn_pincode';

/** `showPayment` = false hides the COD/prepaid line (WhatsApp ordering, payment settled offline). */
export function PincodeCheck({ showPayment = true }: { showPayment?: boolean }) {
  const t = useTranslations('product');
  const te = useTranslations('pincodeErrors');
  const locale = useLocale();
  const [pincode, setPincode] = useState('');
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from localStorage after hydration
    if (saved) setPincode(saved);
  }, []);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const check = () =>
    start(async () => {
      setError(null);
      const res = await checkPincodeAction(pincode);
      if (res.ok) {
        setResult(res.data);
        localStorage.setItem(STORAGE_KEY, pincode);
      } else {
        setResult(null);
        setError(te.has(res.error) ? te(res.error) : te('generic'));
      }
    });

  const place = result ? [result.city, result.pincode].filter(Boolean).join(' ') : '';

  return (
    <div className="rounded-card border border-line bg-paper p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          check();
        }}
      >
        <label htmlFor="pincode" className="flex items-center gap-2 font-heading font-semibold text-ink">
          <Icon name="pin" size={20} className="text-earth-600" />
          {t('deliveryCheck')}
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="pincode"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            placeholder={t('pincodePlaceholder')}
            value={pincode}
            onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
            aria-invalid={error ? true : undefined}
            aria-describedby="pincode-result"
            className="h-11 min-w-0 flex-1 rounded-pill border border-line bg-cream-100 px-4 text-base tracking-wider focus:border-leaf-900 focus:outline-none"
          />
          <button type="submit" disabled={pending || pincode.length !== 6} className="min-h-11 rounded-pill border-2 border-leaf-900 px-5 font-heading font-semibold text-leaf-900 disabled:opacity-50">
            {pending ? '…' : t('check')}
          </button>
        </div>
      </form>
      <div id="pincode-result" aria-live="polite" className="mt-3 space-y-1 text-[0.95rem]">
        {error ? <p className="text-[#8a3b00]">{error}</p> : null}
        {result && !result.serviceable ? <p className="text-[#8a3b00]">{t('notServiceable')}</p> : null}
        {result?.serviceable ? (
          <>
            <p className="flex items-start gap-2 font-semibold text-leaf-900">
              <Icon name="check" size={20} className="mt-0.5 shrink-0" />
              {t('deliversTo', { place })} · {result.deliveryType === 'LOCAL' ? t('localDelivery') : t('courierDelivery')}
            </p>
            {result.timeline ? <p className="pl-7 text-ink-muted">{locale === 'hi' ? result.timeline.hi : result.timeline.en}</p> : null}
            {showPayment ? <p className="pl-7 text-ink-muted">{result.codAvailable ? t('codAvailable') : t('codNotAvailable')}</p> : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
