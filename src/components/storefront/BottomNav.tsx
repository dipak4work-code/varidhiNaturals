'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { Icon, type IconName } from '@/components/ui/Icon';
import { cn } from '@/components/ui/cn';

const ITEMS: Array<{ href: string; key: 'home' | 'shop' | 'combos' | 'recipes' | 'account'; icon: IconName }> = [
  { href: '/', key: 'home', icon: 'home' },
  { href: '/shop', key: 'shop', icon: 'grid' },
  { href: '/combos', key: 'combos', icon: 'gift' },
  { href: '/recipes', key: 'recipes', icon: 'book' },
  { href: '/account', key: 'account', icon: 'user' },
];

/** `showAccount` is false in WhatsApp ordering mode (no customer login yet). */
export function BottomNav({ showAccount = true }: { showAccount?: boolean }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const active = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  return (
    <nav aria-label="Bottom" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className={showAccount ? 'grid grid-cols-5' : 'grid grid-cols-4'}>
        {ITEMS.filter((it) => showAccount || it.key !== 'account').map((it) => (
          <li key={it.key}>
            <Link
              href={it.href}
              aria-current={active(it.href) ? 'page' : undefined}
              className={cn(
                'flex min-h-16 flex-col items-center justify-center gap-0.5 text-[0.8rem] font-semibold',
                active(it.href) ? 'text-leaf-900' : 'text-ink-muted',
              )}
            >
              <Icon name={it.icon} size={22} />
              {t(it.key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
