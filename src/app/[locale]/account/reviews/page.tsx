import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { buttonClass } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { tr } from '@/lib/i18n-fields';
import { getActor } from '@/server/auth';
import { listReviewableProducts } from '@/server/services/review.service';
import { getSettings } from '@/server/settings';

export default async function ReviewsPage({ params }: PageProps<'/[locale]/account/reviews'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { features } = await getSettings('features');
  if (!features.reviews) notFound();
  const t = await getTranslations('account');
  const products = await listReviewableProducts(await getActor());
  return (
    <section>
      <h2 className="text-xl">{t('toReview')}</h2>
      {products.length === 0 ? <p className="mt-3 text-ink-muted">{t('noReviewable')}</p> : (
        <ul className="mt-4 space-y-3">
          {products.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-paper p-4">
              <span className="font-semibold">{tr(locale, p.nameEn, p.nameHi)}</span>
              <Link href={`/account/reviews/${p.slug}`} className={buttonClass('primary', 'sm')}>{t('writeReview')}</Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
