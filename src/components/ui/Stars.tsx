import { cn } from './cn';

/** Read-only star rating; the accessible label is passed in (translated by caller). */
export function Stars({ rating, label, size = 18, className }: { rating: number; label: string; size?: number; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn('inline-flex gap-0.5 text-saffron-500', className)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={rating >= i - 0.25 ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.6}>
          <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8L12 3.5Z" />
        </svg>
      ))}
    </span>
  );
}
