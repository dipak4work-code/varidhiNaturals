import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { tr } from '@/lib/i18n-fields';
import { getActor } from '@/server/auth';
import { listSubscriptions } from '@/server/services/subscription.service';
import { getSettings } from '@/server/settings';
import { SubscriptionControls } from '../AccountClient';

/** Hidden (404) while features.subscriptions is off. */
export default async function SubscriptionsPage({ params }: PageProps<'/[locale]/account/subscriptions'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { features } = await getSettings('features');
  if (!features.subscriptions) notFound();
  const t = await getTranslations('account');
  const subs = await listSubscriptions(await getActor());
  const fmt = new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
  if (!subs.length) return <p className="text-ink-muted">{t('noSubscriptions')}</p>;
  return (
    <ul className="space-y-4">
      {subs.map((s) => (
        <li key={s.id} className="rounded-card border border-line bg-paper p-5">
          <p className="font-semibold">{tr(locale, s.variant.product.nameEn, s.variant.product.nameHi)} · {s.variant.label} × {s.qty}</p>
          <p className="text-ink-muted">{t('every', { days: s.intervalDays })} · {s.status === 'PAUSED' ? t('paused') : t('nextDelivery', { date: fmt.format(s.nextRunAt) })}</p>
          <SubscriptionControls id={s.id} status={s.status} />
        </li>
      ))}
    </ul>
  );
}
