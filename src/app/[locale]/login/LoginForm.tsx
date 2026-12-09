'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/Button';
import { useRouter } from '@/i18n/navigation';
import { displayMobile } from '@/lib/india';
import { sendOtpAction, verifyOtpAction } from './actions';

const inputClass =
  'mt-1.5 block h-12 w-full rounded-xl border border-line bg-paper px-4 text-lg tracking-wide focus:border-leaf-900 focus:outline-none';

export function LoginForm({ next }: { next: string }) {
  const t = useTranslations('auth');
  const te = useTranslations('errors');
  const router = useRouter();
  const [pending, start] = useTransition();
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const errorText = (key: string) => (te.has(key) ? te(key) : te('generic'));

  const send = () =>
    start(async () => {
      setError(null);
      const res = await sendOtpAction(phone);
      if (res.ok) setSentTo(res.data!.phone);
      else setError(errorText(res.error));
    });

  const verify = () =>
    start(async () => {
      setError(null);
      const res = await verifyOtpAction(sentTo!, code);
      if (res.ok) {
        router.replace(next);
        router.refresh();
      } else setError(errorText(res.error));
    });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (sentTo) verify();
        else send();
      }}
      className="mt-6 space-y-5"
    >
      {!sentTo ? (
        <label className="block">
          <span className="font-semibold">{t('phoneLabel')}</span>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 mt-0.75 -translate-y-1/2 text-lg text-ink-muted">+91</span>
            <input
              className={`${inputClass} pl-14`}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={14}
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-describedby="phone-hint"
              aria-invalid={error ? true : undefined}
            />
          </div>
          <span id="phone-hint" className="mt-1 block text-sm text-ink-muted">{t('phoneHint')}</span>
        </label>
      ) : (
        <>
          <p className="text-ink-muted">{t('codeSentTo', { phone: displayMobile(sentTo) })}</p>
          <label className="block">
            <span className="font-semibold">{t('codeLabel')}</span>
            <input
              className={`${inputClass} text-center text-2xl tracking-[0.5em]`}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              aria-invalid={error ? true : undefined}
            />
          </label>
        </>
      )}

      {error ? (
        <p role="alert" className="rounded-xl bg-saffron-500/12 px-4 py-3 font-semibold text-[#8a3b00]">
          {error}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? '…' : sentTo ? t('verify') : t('sendCode')}
      </Button>

      {sentTo ? (
        <div className="flex justify-between text-[0.95rem]">
          <button type="button" className="min-h-11 font-semibold text-leaf-900 underline" onClick={() => { setSentTo(null); setCode(''); setError(null); }}>
            {t('changeNumber')}
          </button>
          <button type="button" className="min-h-11 font-semibold text-leaf-900 underline" disabled={pending} onClick={() => { setPhone(sentTo); send(); }}>
            {t('resend')}
          </button>
        </div>
      ) : null}
    </form>
  );
}
