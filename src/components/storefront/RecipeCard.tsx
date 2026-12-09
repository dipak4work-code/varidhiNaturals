import { Img } from '@/components/ui/Img';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { tr } from '@/lib/i18n-fields';

export function RecipeCard({ recipe }: { recipe: { slug: string; titleEn: string; titleHi: string; summaryEn: string; summaryHi: string; imageUrl: string | null; prepMinutes: number; cookMinutes: number } }) {
  const locale = useLocale();
  const t = useTranslations('common');
  return (
    <article className="relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-paper">
      <div className="relative aspect-[4/3] bg-cream-100">
        {recipe.imageUrl ? <Img src={recipe.imageUrl} alt="" fill sizes="(min-width: 768px) 30vw, 100vw" className="object-contain p-4" /> : null}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <p className="text-sm font-semibold text-earth-600">{t('minutes', { count: recipe.prepMinutes + recipe.cookMinutes })}</p>
        <h3 className="font-heading text-lg leading-snug text-ink">
          <Link href={`/recipes/${recipe.slug}`} className="after:absolute after:inset-0">{tr(locale, recipe.titleEn, recipe.titleHi)}</Link>
        </h3>
        <p className="text-[0.95rem] text-ink-muted">{tr(locale, recipe.summaryEn, recipe.summaryHi)}</p>
      </div>
    </article>
  );
}
