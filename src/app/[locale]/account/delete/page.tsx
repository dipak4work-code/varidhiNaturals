import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getActor } from '@/server/auth';
import { getAccountSummary } from '@/server/services/user.service';
import { DeleteRequestForm } from '../AccountClient';

/** DPDP: account deletion request; staff process it in the Phase 2 admin. */
export default async function DeleteAccountPage({ params }: PageProps<'/[locale]/account/delete'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('account');
  const { deletion } = await getAccountSummary(await getActor());
  const fmt = new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
  return (
    <section className="max-w-xl">
      <h2 className="text-xl">{t('deleteTitle')}</h2>
      <p className="mt-3">{t('deleteBody')}</p>
      <div className="mt-5">
        {deletion ? <p role="status" className="rounded-card bg-cream-100 p-4 font-semibold">{t('deleteRequested', { date: fmt.format(deletion.requestedAt) })}</p> : <DeleteRequestForm />}
      </div>
    </section>
  );
}
