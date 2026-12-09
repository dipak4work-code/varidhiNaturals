import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { tr } from '@/lib/i18n-fields';
import { getActor } from '@/server/auth';
import { getReviewContext } from '@/server/services/review.service';
import { getAccountSummary } from '@/server/services/user.service';
import { getSettings } from '@/server/settings';
import { ReviewForm } from '../../AccountClient';

/** Linked from the account and (M5) from the "how was it?" WhatsApp message 7 days after delivery. */
export default async function WriteReviewPage({ params }: PageProps<'/[locale]/account/reviews/[slug]'>) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const { features } = await getSettings('features');
  if (!features.reviews) notFound();
  const actor = await getActor();
  const [ctx, summary, t] = await Promise.all([getReviewContext(actor, slug), getAccountSummary(actor), getTranslations('account')]);
  if (!ctx) notFound();
  return (
    <section className="max-w-xl">
      <h2 className="text-2xl">{t('reviewTitle', { name: tr(locale, ctx.product.nameEn, ctx.product.nameHi) })}</h2>
      <div className="mt-5">
        {ctx.existing ? <p className="text-ink-muted">{t('reviewPending')}</p>
          : !ctx.eligible ? <p className="text-ink-muted">{t('reviewNotEligible')}</p>
          : <ReviewForm productSlug={ctx.product.slug} defaultName={summary.user.name?.split(' ')[0] ?? ''} />}
      </div>
    </section>
  );
}
