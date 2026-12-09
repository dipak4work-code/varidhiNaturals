'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { usePathname, useRouter } from '@/i18n/navigation';

export function LanguageSwitch() {
  const locale = useLocale();
  const t = useTranslations('nav');
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const next = locale === 'hi' ? 'en' : 'hi';

  return (
    <button
      type="button"
      lang={next}
      onClick={() =>
        // @ts-expect-error -- pathname + params always match the current route
        router.replace({ pathname, params }, { locale: next, scroll: false })
      }
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill border border-line px-3 font-heading text-sm font-semibold text-leaf-900 hover:bg-leaf-900/5"
    >
      <span aria-hidden="true">{t('switchLanguage')}</span>
      <span className="sr-only">{t('language')}</span>
    </button>
  );
}
