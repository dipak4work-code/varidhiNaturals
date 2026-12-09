import { useLocale, useTranslations } from 'next-intl';
import { Icon } from '@/components/ui/Icon';
import { Link } from '@/i18n/navigation';

export interface SwapRow {
  fromEn: string;
  fromHi: string;
  toEn: string;
  toHi: string;
  product: string;
}

/** Swap-guide card: "Instead of X → Use Y". Rows come from HomeSection.config (admin-editable). */
export function SwapGuide({ rows }: { rows: SwapRow[] }) {
  const locale = useLocale();
  const t = useTranslations('sections');
  const hi = locale === 'hi';
  return (
    <div className="overflow-hidden rounded-card border border-line bg-paper">
      <div className="grid grid-cols-[1fr_auto_1fr] gap-x-3 border-b border-line bg-cream-100 px-4 py-3 font-heading text-sm font-semibold uppercase tracking-wider text-earth-600 md:px-6">
        <span>{t('swapFrom')}</span>
        <span aria-hidden="true" />
        <span>{t('swapTo')}</span>
      </div>
      <ul>
        {rows.map((r) => (
          <li key={r.product + r.fromEn} className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-3 border-b border-line px-4 py-4 last:border-b-0 md:px-6">
            <span className="text-ink-muted">{hi ? r.fromHi : r.fromEn}</span>
            <Icon name="chevronRight" size={20} className="text-saffron-500" />
            <Link href={`/products/${r.product}`} className="font-semibold text-leaf-900 underline-offset-4 hover:underline">
              {hi ? r.toHi : r.toEn}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
