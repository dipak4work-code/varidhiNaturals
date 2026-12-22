import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Icon } from '@/components/ui/Icon';
import { CartCountBadge } from './CartContext';
import { LanguageSwitch } from './LanguageSwitch';
import { Logo } from './Logo';
import { isWhatsAppOrdering } from '@/server/ordering-mode';

const NAV = [
  { href: '/shop', key: 'shop' },
  { href: '/combos', key: 'combos' },
  { href: '/recipes', key: 'recipes' },
  { href: '/our-story', key: 'ourStory' },
  { href: '/bulk-orders', key: 'bulk' },
] as const;

/**
 * Static-friendly header: no per-user data is read here, so pages stay cacheable.
 * The cart count badge loads client-side (CartContext).
 */
export async function Header() {
  const t = await getTranslations('nav');
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur supports-[backdrop-filter]:bg-paper/85">
      <div className="container-page flex h-16 items-center gap-3 md:h-[4.5rem]">
        <Link href="/" className="shrink-0">
          <Logo className="h-11 w-auto md:h-14" decorative />
          <span className="sr-only">Varidhi Naturals, {t('home')}</span>
        </Link>

        <nav aria-label="Main" className="ml-4 hidden shrink-0 lg:block xl:ml-6">
          <ul className="flex items-center gap-0.5 xl:gap-1">
            {NAV.map((n) => (
              <li key={n.key}>
                <Link href={n.href} className="whitespace-nowrap rounded-pill px-2.5 py-2 font-heading text-[0.95rem] font-semibold text-ink hover:bg-leaf-900/5 hover:text-leaf-900 xl:px-3">
                  {t(n.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <form action="/search" role="search" className="ml-auto hidden md:block lg:hidden xl:block">
          <label className="relative block">
            <span className="sr-only">{t('search')}</span>
            <Icon name="search" size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              name="q"
              placeholder={t('searchPlaceholder')}
              className="h-11 w-56 rounded-pill border border-line bg-cream-100 pl-10 pr-4 text-base placeholder:text-ink-muted focus:border-leaf-900 focus:outline-none"
            />
          </label>
        </form>

        <div className="ml-auto flex shrink-0 items-center gap-1 md:ml-2 lg:ml-auto xl:ml-2">
          <Link href="/search" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill text-leaf-900 hover:bg-leaf-900/5 md:hidden lg:inline-flex xl:hidden" aria-label={t('search')}>
            <Icon name="search" />
          </Link>
          <LanguageSwitch />
          {!isWhatsAppOrdering() ? (
            <Link href="/account" className="hidden min-h-11 min-w-11 items-center justify-center rounded-pill text-leaf-900 hover:bg-leaf-900/5 md:inline-flex" aria-label={t('account')}>
              <Icon name="user" />
            </Link>
          ) : null}
          <Link href="/cart" className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill text-leaf-900 hover:bg-leaf-900/5">
            <Icon name="cart" />
            <span className="sr-only">{t('cart')}</span>
            <CartCountBadge />
          </Link>
        </div>
      </div>
    </header>
  );
}
