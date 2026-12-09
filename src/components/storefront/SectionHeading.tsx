import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';

export function SectionHeading({ title, eyebrow, href, linkLabel, id }: { title: string; eyebrow?: string; href?: string; linkLabel?: string; id?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4 md:mb-7">
      <div>
        {eyebrow ? <p className="font-heading text-sm font-semibold uppercase tracking-[0.14em] text-earth-600">{eyebrow}</p> : null}
        <h2 id={id} className="mt-1 text-2xl md:text-3xl">{title}</h2>
      </div>
      {href && linkLabel ? (
        <Link href={href} className="shrink-0 font-heading font-semibold text-leaf-900 underline underline-offset-4">
          {linkLabel}
        </Link>
      ) : null}
    </div>
  );
}

export function Section({ children, labelledBy, className }: { children: ReactNode; labelledBy?: string; className?: string }) {
  return (
    <section aria-labelledby={labelledBy} className={`container-page py-10 md:py-14 ${className ?? ''}`}>
      {children}
    </section>
  );
}
