'use client';

import { useLocale, useTranslations } from 'next-intl';
import { track } from '@/lib/track';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { Link, useRouter } from '@/i18n/navigation';
import { useCart } from '@/components/storefront/CartContext';
import { OrderSummary } from '@/components/storefront/OrderSummary';
import { usePayment } from '@/components/storefront/usePayment';
import { buttonClass } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { Icon } from '@/components/ui/Icon';
import { tr } from '@/lib/i18n-fields';
import { formatPaise } from '@/lib/money';
import type { CheckoutQuote, PaymentChoice } from '@/server/services/checkout.service';
import { placeOrderAction, quoteAction } from './actions';

export interface CheckoutPrefill {
  name: string;
  phone: string;
  email: string;
  line1: string;
  line2: string;
  landmark: string;
  pincode: string;
  city: string;
  stateCode: string;
}

const inputCls = (bad: boolean) =>
  cn('h-12 w-full rounded-xl border bg-paper px-4 text-base focus:outline-none focus:ring-2 focus:ring-leaf-900/30', bad ? 'border-[#B00020]' : 'border-line focus:border-leaf-900');

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold">{label}</label>
      {children}
      {hint ? <p id={`${id}-hint`} className="text-sm text-ink-muted">{hint}</p> : null}
      {error ? <p id={`${id}-error`} className="text-sm text-[#B00020]">{error}</p> : null}
    </div>
  );
}

export function CheckoutForm({
  initialQuote,
  prefill,
  states,
  loggedInPhone,
  canSaveAddress,
  giftMax,
  codMaxPaise,
}: {
  initialQuote: CheckoutQuote;
  prefill: CheckoutPrefill;
  states: Array<{ code: string; name: string }>;
  loggedInPhone: string | null;
  canSaveAddress: boolean;
  giftMax: number;
  codMaxPaise: number;
}) {
  const t = useTranslations('checkout');
  const tc = useTranslations('cart');
  const te = useTranslations('errors');
  const locale = useLocale();
  const router = useRouter();
  const { setCount } = useCart();
  const { pay, sheet } = usePayment();

  const [f, setF] = useState(prefill);
  const [method, setMethod] = useState<PaymentChoice>('UPI');
  const [optIn, setOptIn] = useState(false);
  const [saveAddress, setSaveAddress] = useState(canSaveAddress);
  const [gift, setGift] = useState('');
  const [quote, setQuote] = useState(initialQuote);
  const [quoting, startQuote] = useTransition();
  const [placing, startPlace] = useTransition();
  const [stage, setStage] = useState<'idle' | 'placing' | 'paying'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [badFields, setBadFields] = useState<string[]>([]);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const autoCity = useRef<string | null>(null);

  // Analytics: begin_checkout once per visit (no-op without consent).
  useEffect(() => {
    const t0 = initialQuote.cart;
    if (!t0.totals) return;
    track({
      name: 'begin_checkout', value: t0.totals.grandTotalPaise / 100,
      items: t0.lines.map((l) => ({ id: l.itemId, name: l.nameEn, price: l.unitPricePaise / 100, quantity: l.qty })),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once on mount
  }, []);

  const set = (k: keyof CheckoutPrefill) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));

  // Re-quote when the pincode is complete or the payment method changes.
  const pin = f.pincode.trim();
  useEffect(() => {
    if (pin.length !== 6 && pin.length !== 0) return;
    startQuote(async () => {
      const res = await quoteAction({ pincode: pin, stateCode: f.stateCode, paymentMethod: method });
      if (!res.ok) return;
      setQuote(res.data);
      const pc = res.data.pincode;
      if (pc?.city || pc?.stateCode) {
        setF((p) => ({
          ...p,
          city: pc.city && (!p.city || p.city === autoCity.current) ? pc.city : p.city,
          stateCode: pc.stateCode ?? p.stateCode,
        }));
        autoCity.current = pc.city;
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stateCode only matters for unknown pincodes; re-quote on pin/method
  }, [pin, method]);

  // If COD becomes unavailable (e.g. pincode changed), fall back to UPI.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- derived correction after a new quote
    if (method === 'COD' && quote.pincode && !quote.cod.allowed) setMethod('UPI');
  }, [quote, method]);

  const totals = quote.cart.totals;
  const pc = quote.pincode;
  const errorText = (code: string, details?: Record<string, unknown>) => (te.has(code) ? te(code, (details ?? {}) as Record<string, string | number>) : te('generic'));
  const fieldErr = (k: string) => (badFields.includes(k) ? t('fieldError') : null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBadFields([]);
    startPlace(async () => {
      setStage('placing');
      const res = await placeOrderAction({
        idempotencyKey,
        locale,
        name: f.name, phone: f.phone, email: f.email,
        line1: f.line1, line2: f.line2, landmark: f.landmark,
        pincode: pin, city: f.city, stateCode: f.stateCode,
        paymentMethod: method, whatsappOptIn: optIn, giftMessage: gift, saveAddress,
      });
      if (!res.ok) {
        setStage('idle');
        setBadFields(((res.details?.fields as string[] | undefined) ?? []));
        setError(errorText(res.error, res.details));
        return;
      }
      const order = res.data;
      if (order.status === 'PLACED' || !order.payment) {
        if (order.status === 'PLACED') setCount(0);
        router.push(`/order/${order.orderNumber}`);
        return;
      }
      setStage('paying');
      const outcome = await pay(order.payment);
      if (outcome === 'paid') {
        setCount(0);
        router.push(`/order/${order.orderNumber}`);
      } else {
        router.push(`/order/${order.orderNumber}?payment=${outcome}`);
      }
    });
  };

  const payOptions: Array<{ v: PaymentChoice; label: string; hint?: string }> = [
    { v: 'UPI', label: t('upi'), hint: t('upiHint') },
    { v: 'CARD', label: t('card') },
    { v: 'NETBANKING', label: t('netbanking') },
  ];
  const codReason = quote.cod.reason ? t(`codReason.${quote.cod.reason}`, { max: formatPaise(codMaxPaise) }) : null;
  const busy = placing || stage !== 'idle';

  return (
    <form onSubmit={submit} noValidate className="mt-6 grid gap-8 lg:grid-cols-[1fr_400px]">
      <div className="space-y-8">
        {quote.blocker === 'ISSUES' ? (
          <p role="alert" className="rounded-card border border-[#B00020]/40 bg-[#B00020]/5 p-4 font-semibold text-[#B00020]">
            {t('cartIssues')} <Link href="/cart" className="underline">{t('reviewCart')}</Link>
          </p>
        ) : null}

        <fieldset className="space-y-4">
          <legend className="font-heading text-xl font-semibold">{t('contact')}</legend>
          {loggedInPhone ? (
            <p className="text-ink-muted">{t('loggedInAs', { phone: loggedInPhone })}</p>
          ) : (
            <p className="text-ink-muted">
              {t('loginPrompt')}{' '}
              <Link href={{ pathname: '/login', query: { next: '/checkout' } }} className="font-semibold text-leaf-900 underline">{t('login')}</Link>
            </p>
          )}
          <Field id="name" label={t('name')} error={fieldErr('name')}>
            <input id="name" autoComplete="name" required value={f.name} onChange={set('name')} className={inputCls(!!fieldErr('name'))} aria-invalid={!!fieldErr('name')} />
          </Field>
          <Field id="phone" label={t('phone')} hint={t('phoneHint')} error={fieldErr('phone')}>
            <input id="phone" type="tel" inputMode="numeric" autoComplete="tel-national" required value={f.phone} onChange={set('phone')} className={inputCls(!!fieldErr('phone'))} aria-invalid={!!fieldErr('phone')} aria-describedby="phone-hint" />
          </Field>
          <Field id="email" label={t('email')} error={fieldErr('email')}>
            <input id="email" type="email" autoComplete="email" value={f.email} onChange={set('email')} className={inputCls(!!fieldErr('email'))} />
          </Field>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="font-heading text-xl font-semibold">{t('address')}</legend>
          <Field id="pincode" label={t('pincode')} error={fieldErr('pincode')}>
            <input id="pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} required value={f.pincode} onChange={(e) => setF((p) => ({ ...p, pincode: e.target.value.replace(/\D/g, '') }))} className={cn(inputCls(!!fieldErr('pincode')), 'max-w-48')} />
          </Field>
          <Field id="line1" label={t('line1')} error={fieldErr('line1')}>
            <input id="line1" autoComplete="address-line1" required value={f.line1} onChange={set('line1')} className={inputCls(!!fieldErr('line1'))} />
          </Field>
          <Field id="line2" label={t('line2')}>
            <input id="line2" autoComplete="address-line2" value={f.line2} onChange={set('line2')} className={inputCls(false)} />
          </Field>
          <Field id="landmark" label={t('landmark')}>
            <input id="landmark" value={f.landmark} onChange={set('landmark')} className={inputCls(false)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="city" label={t('city')} error={fieldErr('city')}>
              <input id="city" autoComplete="address-level2" required value={f.city} onChange={set('city')} className={inputCls(!!fieldErr('city'))} />
            </Field>
            <Field id="stateCode" label={t('state')} error={fieldErr('stateCode')}>
              <select id="stateCode" autoComplete="address-level1" required value={f.stateCode} onChange={set('stateCode')} className={inputCls(!!fieldErr('stateCode'))}>
                <option value="">{t('chooseState')}</option>
                {states.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
              </select>
            </Field>
          </div>
          {canSaveAddress ? (
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} className="h-5 w-5 accent-leaf-900" />
              {t('saveAddress')}
            </label>
          ) : null}
        </fieldset>

        <section aria-labelledby="delivery-h" className="space-y-3">
          <h2 id="delivery-h" className="font-heading text-xl font-semibold">{t('delivery')}</h2>
          <div aria-live="polite">
            {quoting ? <p className="text-ink-muted">{t('checking')}</p> : !pc ? (
              <p className="text-ink-muted">{t('enterPincode')}</p>
            ) : !pc.serviceable ? (
              <p className="font-semibold text-[#B00020]">{t('notServiceable')}</p>
            ) : (
              <div className="flex items-start gap-3 rounded-card border-2 border-leaf-900 bg-paper p-4">
                <Icon name="truck" className="mt-0.5 shrink-0 text-leaf-900" />
                <div className="flex-1">
                  <p className="font-semibold">{pc.deliveryType === 'LOCAL' ? t('localOption') : t('courierOption')}</p>
                  <p className="text-ink-muted">
                    {pc.timeline ? tr(locale, pc.timeline.en, pc.timeline.hi) : null}
                    {pc.etaDays && pc.deliveryType === 'COURIER' ? ` · ${t('eta', pc.etaDays)}` : null}
                  </p>
                </div>
                <p className="font-semibold">{totals ? (totals.deliveryFeePaise ? formatPaise(totals.deliveryFeePaise) : tc('deliveryFree')) : null}</p>
              </div>
            )}
          </div>
        </section>

        <fieldset className="space-y-3">
          <legend className="font-heading text-xl font-semibold">{t('payment')}</legend>
          {payOptions.map((o) => (
            <label key={o.v} className={cn('flex min-h-14 cursor-pointer items-center gap-3 rounded-card border-2 bg-paper p-4', method === o.v ? 'border-leaf-900' : 'border-line')}>
              <input type="radio" name="pay" value={o.v} checked={method === o.v} onChange={() => setMethod(o.v)} className="h-5 w-5 accent-leaf-900" />
              <span>
                <span className="block font-semibold">{o.label}</span>
                {o.hint ? <span className="block text-sm text-ink-muted">{o.hint}</span> : null}
              </span>
            </label>
          ))}
          <label className={cn('flex min-h-14 items-center gap-3 rounded-card border-2 bg-paper p-4', method === 'COD' ? 'border-leaf-900' : 'border-line', quote.cod.allowed ? 'cursor-pointer' : 'cursor-not-allowed opacity-70')}>
            <input type="radio" name="pay" value="COD" disabled={!quote.cod.allowed} checked={method === 'COD'} onChange={() => setMethod('COD')} className="h-5 w-5 accent-leaf-900" aria-describedby="cod-note" />
            <span className="flex-1">
              <span className="block font-semibold">{t('cod')} <span className="font-normal text-ink-muted">({t('codFee', { fee: formatPaise(quote.cod.feePaise) })})</span></span>
              <span id="cod-note" className="block text-sm text-ink-muted">{quote.cod.allowed ? null : codReason ?? t('codUnavailable')}</span>
            </span>
            <Icon name="cash" className="text-ink-muted" />
          </label>
        </fieldset>

        {quote.cart.hasGiftBox ? (
          <Field id="gift" label={t('giftMessage')} hint={t('giftHint', { max: giftMax })} error={fieldErr('giftMessage')}>
            <textarea id="gift" rows={3} maxLength={giftMax} value={gift} onChange={(e) => setGift(e.target.value)} className="w-full rounded-xl border border-line bg-paper p-3 text-base focus:border-leaf-900 focus:outline-none" />
          </Field>
        ) : null}

        <label className="flex items-start gap-3">
          <input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-leaf-900" aria-describedby="wa-hint" />
          <span>
            <span className="block">{t('whatsappOptIn')}</span>
            <span id="wa-hint" className="block text-sm text-ink-muted">{t('whatsappHint')}</span>
          </span>
        </label>
      </div>

      <aside className="h-fit space-y-4 rounded-card border border-line bg-paper p-5 lg:sticky lg:top-24">
        <h2 className="font-heading text-xl font-semibold">{t('summary')}</h2>
        <ul className="space-y-2 text-[0.95rem]">
          {quote.cart.lines.map((l) => (
            <li key={l.id} className="flex justify-between gap-3">
              <span>{tr(locale, l.nameEn, l.nameHi)}{l.label ? ` · ${l.label}` : ''} × {l.qty}</span>
              <span className="tabular-nums">{formatPaise(l.lineTotalPaise)}</span>
            </li>
          ))}
        </ul>
        {totals ? (
          <OrderSummary
            f={{
              subtotalPaise: totals.subtotalPaise,
              discountPaise: totals.discountPaise,
              deliveryFeePaise: pc?.serviceable ? totals.deliveryFeePaise : null,
              codFeePaise: totals.codFeePaise,
              grandTotalPaise: totals.grandTotalPaise,
              couponCode: quote.cart.coupon?.applied ? quote.cart.coupon.code : null,
              gst: pc?.serviceable && quote.stateCode
                ? { ...totals, isInterState: quote.isInterState }
                : null,
            }}
          />
        ) : null}
        {error ? <p role="alert" className="rounded-xl bg-[#B00020]/5 p-3 text-sm font-semibold text-[#B00020]">{error}</p> : null}
        <button type="submit" disabled={busy || quoting || !quote.canPlace} className={buttonClass('add', 'lg', 'w-full')}>
          {stage === 'placing' ? t('placing') : stage === 'paying' ? t('opening') : method === 'COD' || !totals ? t('placeOrder') : t('payAmount', { amount: formatPaise(totals.grandTotalPaise) })}
        </button>
        <p className="text-sm text-ink-muted">{t('termsNote')}</p>
        <p className="flex items-center gap-2 text-sm text-ink-muted"><Icon name="shield" size={18} /> {t('secure')}</p>
      </aside>
      {sheet}
    </form>
  );
}
