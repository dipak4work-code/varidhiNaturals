'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { readConsent, writeConsent, type Consent } from '@/lib/consent';

/**
 * Cookie consent (DPDP Act: no non-essential tracking without consent). Essential cookies (session, cart) need none.
 * Rendered by ConsentManager (first visit: server-rendered; or from the footer "Cookie settings" link).
 */
export function ConsentBanner({ mode, onClose }: { mode: 'first' | 'settings'; onClose: () => void }) {
  const t = useTranslations('consent');
  const [custom, setCustom] = useState(mode === 'settings');
  // Server render has no cookie access; the settings view (client-only) starts from the saved choice.
  const [choice, setChoice] = useState<Consent>(() => (mode === 'settings' ? readConsent() : null) ?? { analytics: false, marketing: false });

  const save = (c: Consent) => {
    const before = readConsent();
    writeConsent(c);
    onClose();
    // Scripts already loaded cannot be unloaded: reload when consent is withdrawn.
    if ((before?.analytics && !c.analytics) || (before?.marketing && !c.marketing)) location.reload();
    else if (c.analytics || c.marketing) void import('@/lib/analytics').then((m) => m.applyConsent(c));
  };

  return (
    <section
      role="dialog"
      aria-labelledby="consent-title"
      data-consent-banner={mode}
      className="fixed inset-x-2 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-xl rounded-card border border-ink/10 bg-paper p-4 shadow-xl md:bottom-4"
    >
      <h2 id="consent-title" className="font-heading text-base font-semibold">{t('title')}</h2>
      <p className="mt-1 text-[0.95rem] text-ink-muted">
        {t('text')} <Link href="/policies/privacy" className="underline underline-offset-2">{t('privacyLink')}</Link>
      </p>
      {custom ? (
        <div className="mt-3 space-y-2">
          {(['analytics', 'marketing'] as const).map((k) => (
            <label key={k} className="flex min-h-11 items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 accent-leaf-900"
                checked={choice[k]}
                onChange={(e) => setChoice((c) => ({ ...c, [k]: e.target.checked }))}
              />
              <span>
                <span className="block font-semibold">{t(k)}</span>
                <span className="block text-sm text-ink-muted">{t(`${k}Hint`)}</span>
              </span>
            </label>
          ))}
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {custom ? (
          <button type="button" className={buttonClass('primary', 'sm')} onClick={() => save(choice)}>{t('save')}</button>
        ) : (
          <>
            <button type="button" className={buttonClass('primary', 'sm')} onClick={() => save({ analytics: true, marketing: true })}>{t('acceptAll')}</button>
            <button type="button" className={buttonClass('outline', 'sm')} onClick={() => save({ analytics: false, marketing: false })}>{t('rejectAll')}</button>
            <button type="button" className={buttonClass('ghost', 'sm')} onClick={() => setCustom(true)}>{t('customise')}</button>
          </>
        )}
      </div>
    </section>
  );
}
