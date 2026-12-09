import { getTranslations } from 'next-intl/server';
import { buttonClass } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';

export default async function NotFound() {
  const t = await getTranslations('common');
  return (
    <section className="container-page py-20 text-center">
      <h1 className="text-3xl">{t('notFoundTitle')}</h1>
      <p className="mt-3 text-lead text-ink-muted">{t('notFoundBody')}</p>
      <Link href="/" className={buttonClass('primary', 'md', 'mt-8')}>
        {t('goHome')}
      </Link>
    </section>
  );
}
