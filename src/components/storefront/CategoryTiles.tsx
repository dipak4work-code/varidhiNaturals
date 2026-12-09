import { useLocale } from 'next-intl';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/components/ui/cn';
import { Link } from '@/i18n/navigation';
import { tr } from '@/lib/i18n-fields';

const TINT: Record<string, string> = {
  'lime-500': 'bg-lime-500/30',
  'saffron-500': 'bg-saffron-500/20',
  'salt-pink': 'bg-salt-pink',
  'earth-600': 'bg-earth-600/15',
};

/** Shop-by-category tiles. Plain rounded tiles (the arch motif is reserved for the hero). */
export function CategoryTiles({ categories }: { categories: Array<{ slug: string; nameEn: string; nameHi: string; tint: string | null }> }) {
  const locale = useLocale();
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
      {categories.map((c) => (
        <li key={c.slug}>
          <Link
            href={`/shop/${c.slug}`}
            className={cn('flex min-h-24 items-center justify-between rounded-card px-5 py-4 font-heading text-lg font-semibold text-leaf-950 transition-transform hover:-translate-y-0.5', TINT[c.tint ?? ''] ?? 'bg-paper')}
          >
            <span>
              {tr(locale, c.nameEn, c.nameHi)}
              <span lang={locale === 'hi' ? 'en' : 'hi'} className="block font-body text-[0.95rem] font-semibold text-ink-muted">
                {locale === 'hi' ? c.nameEn : c.nameHi}
              </span>
            </span>
            <Icon name="chevronRight" size={20} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
