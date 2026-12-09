import { Link } from '@/i18n/navigation';
import { JsonLd } from '@/components/ui/JsonLd';
import { breadcrumbLd } from '@/lib/seo/jsonld';
import { localePath } from '@/lib/seo/urls';
import type { Locale } from '@/i18n/routing';

/** Visible breadcrumb trail + BreadcrumbList JSON-LD. Last item is the current page. */
export function Breadcrumbs({ items, locale }: { items: Array<{ name: string; href: string }>; locale: Locale }) {
  return (
    <nav aria-label="Breadcrumb" className="container-page pt-4 text-[0.95rem] text-ink-muted">
      <ol className="flex flex-wrap items-center gap-x-2">
        {items.map((it, i) => (
          <li key={it.href} className="flex items-center gap-x-2">
            {i > 0 ? <span aria-hidden="true">/</span> : null}
            {i === items.length - 1 ? (
              <span aria-current="page" className="text-ink">{it.name}</span>
            ) : (
              <Link href={it.href} className="hover:text-leaf-900 hover:underline">{it.name}</Link>
            )}
          </li>
        ))}
      </ol>
      <JsonLd data={breadcrumbLd(items.map((it) => ({ name: it.name, path: localePath(locale, it.href) })))} />
    </nav>
  );
}
