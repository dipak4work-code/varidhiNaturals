import { useTranslations } from 'next-intl';
import { Icon, type IconName } from '@/components/ui/Icon';

export function TrustRow() {
  const t = useTranslations('trust');
  const items: Array<{ icon: IconName; text: string }> = [
    { icon: 'shield', text: t('fssai') },
    { icon: 'leaf', text: t('family') },
    { icon: 'truck', text: t('delivery') },
    { icon: 'cash', text: t('cod') },
  ];
  return (
    <section aria-label={t('fssai')} className="border-y border-line bg-paper">
      <ul className="container-page grid grid-cols-2 gap-4 py-5 md:grid-cols-4">
        {items.map((x) => (
          <li key={x.icon} className="flex items-center gap-3 text-[0.95rem] font-semibold text-ink">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-lime-500/25 text-leaf-900">
              <Icon name={x.icon} size={22} />
            </span>
            {x.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
