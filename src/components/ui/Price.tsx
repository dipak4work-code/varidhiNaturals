import { formatPaise } from '@/lib/money';
import { cn } from './cn';

/** Selling price with optional struck-through MRP. */
export function Price({ pricePaise, mrpPaise, size = 'md', className }: { pricePaise: number; mrpPaise?: number | null; size?: 'md' | 'lg'; className?: string }) {
  return (
    <span className={cn('inline-flex flex-wrap items-baseline gap-x-2', className)}>
      <span className={cn('font-heading font-bold text-ink', size === 'lg' ? 'text-3xl' : 'text-xl')}>{formatPaise(pricePaise)}</span>
      {mrpPaise && mrpPaise > pricePaise ? (
        <s className={cn('text-ink-muted', size === 'lg' ? 'text-lg' : 'text-[0.95rem]')} aria-label={`MRP ${formatPaise(mrpPaise)}`}>
          {formatPaise(mrpPaise)}
        </s>
      ) : null}
    </span>
  );
}
