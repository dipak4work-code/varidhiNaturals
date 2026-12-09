'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { tr } from '@/lib/i18n-fields';
import type { TrackingView } from '@/server/services/shipping.service';
import { trackAction } from './actions';

export function TrackForm() {
  const t = useTranslations('track');
  const to = useTranslations('order');
  const te = useTranslations('errors');
  const locale = useLocale();
  const [number, setNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [view, setView] = useState<TrackingView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fmt = (d: Date) => new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(d));

  const input = 'h-12 w-full rounded-xl border border-line bg-paper px-4 text-base focus:border-leaf-900 focus:outline-none';
  return (
    <div>
      <form
        className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            setError(null);
            const res = await trackAction(number, phone);
            if (res.ok) setView(res.data);
            else {
              setView(null);
              setError(te.has(res.error) ? te(res.error) : te('generic'));
            }
          });
        }}
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="track-number" className="font-semibold">{t('orderNumber')}</label>
          <input id="track-number" required value={number} onChange={(e) => setNumber(e.target.value.toUpperCase())} placeholder={t('orderNumberHint')} autoComplete="off" className={input} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="track-phone" className="font-semibold">{t('phone')}</label>
          <input id="track-phone" required type="tel" inputMode="numeric" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} className={input} />
        </div>
        <button type="submit" disabled={pending} className={buttonClass('primary', 'md')}>{t('submit')}</button>
      </form>
      <div aria-live="polite">
        {error ? <p role="alert" className="mt-4 font-semibold text-[#B00020]">{error}</p> : null}
        {view ? (
          <section className="mt-8 rounded-card border border-line bg-paper p-5">
            <p className="text-ink-muted">{view.number} · {t('placedOn', { date: fmt(view.placedAt) })}</p>
            <p className="mt-1 text-2xl font-heading font-semibold text-leaf-900">{to(`status.${view.status}`)}</p>
            <p className="mt-1">{t('deliveringTo', { city: view.city })}</p>
            {view.deliveryType === 'LOCAL' ? <p className="mt-3 text-ink-muted">{t('localDelivery')}</p> : null}
            {view.shipment?.awb ? (
              <div className="mt-4 rounded-xl bg-cream-100 p-4">
                <p>{t('courier')}: <strong>{view.shipment.courier}</strong></p>
                <p>{t('awb')}: <strong>{view.shipment.awb}</strong></p>
                {view.shipment.trackingUrl ? (
                  <a href={view.shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-1 font-semibold text-leaf-900 underline">
                    <Icon name="truck" size={18} /> {t('trackOnCourier')}
                  </a>
                ) : null}
              </div>
            ) : null}
            <h2 className="mt-6 text-lg">{t('timeline')}</h2>
            <ol className="mt-2 space-y-2 border-l-2 border-leaf-900/30 pl-4">
              {view.timeline.map((e, i) => (
                <li key={i}><strong>{to(`status.${e.status}`)}</strong> <span className="text-ink-muted">· {fmt(e.at)}</span></li>
              ))}
            </ol>
            <h2 className="mt-6 text-lg">{t('items')}</h2>
            <ul className="mt-2 list-disc pl-5">
              {view.items.map((i, k) => <li key={k}>{tr(locale, i.nameEn, i.nameHi)} × {i.qty}</li>)}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
