import { getTranslations, setRequestLocale } from 'next-intl/server';
import { buttonClass } from '@/components/ui/Button';
import { displayMobile } from '@/lib/india';
import { getActor } from '@/server/auth';
import { getAccountSummary } from '@/server/services/user.service';
import { logoutAction } from '../login/actions';
import { ProfileForm } from './AccountClient';

export default async function AccountPage({ params }: PageProps<'/[locale]/account'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, ta] = await Promise.all([getTranslations('account'), getTranslations('auth')]);
  const { user } = await getAccountSummary(await getActor());
  return (
    <section className="max-w-xl space-y-8">
      <p className="text-lg">{ta('loggedInAs', { phone: displayMobile(user.phone) })}</p>
      <div>
        <h2 className="text-xl">{t('profile')}</h2>
        <div className="mt-4"><ProfileForm name={user.name ?? ''} email={user.email ?? ''} /></div>
      </div>
      <form action={logoutAction}>
        <input type="hidden" name="locale" value={locale} />
        <button className={buttonClass('outline')}>{ta('logout')}</button>
      </form>
    </section>
  );
}
