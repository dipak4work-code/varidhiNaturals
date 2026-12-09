import { getLocale } from 'next-intl/server';
import { getOfferStrip } from '@/server/services/cms.service';

/** Offer strip text comes from Setting `offerStrip` (admin-editable). */
export async function OfferStrip() {
  const [messages, locale] = await Promise.all([getOfferStrip(), getLocale()]);
  if (messages.length === 0) return null;
  return (
    <div className="bg-leaf-900 text-paper">
      <ul className="container-page flex min-h-9 flex-wrap items-center justify-center gap-x-6 gap-y-0.5 py-1.5 text-center text-sm font-semibold">
        {messages.map((m, i) => (
          <li key={i} className={i > 0 ? 'hidden md:block' : undefined}>
            {locale === 'hi' ? m.hi : m.en}
          </li>
        ))}
      </ul>
    </div>
  );
}
