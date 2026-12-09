import type { ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/**
 * Signature motif from the packaging: a rounded-top arch, left half lime, right half saffron.
 * Use at most once per screen (spec §4). Children (e.g. a pack shot) sit centred inside.
 */
export function Arch({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div className={cn('relative isolate aspect-[4/5] w-full', className)}>
      <svg viewBox="0 0 400 500" className="absolute inset-0 -z-10 h-full w-full" aria-hidden="true" preserveAspectRatio="none">
        <defs>
          <clipPath id="vn-arch">
            <path d="M0 500V200a200 200 0 0 1 400 0v300Z" />
          </clipPath>
        </defs>
        <g clipPath="url(#vn-arch)">
          <rect x="0" y="0" width="200" height="500" fill="#B9DA03" />
          <rect x="200" y="0" width="200" height="500" fill="#FB7D02" />
        </g>
      </svg>
      <div className="flex h-full items-end justify-center px-[12%] pb-[6%]">{children}</div>
    </div>
  );
}
