import type { ReactNode } from 'react';
import { cn } from './cn';

export function Chip({ tone = 'lime', children, className }: { tone?: 'lime' | 'leaf' | 'earth' | 'pink'; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-pill px-2.5 py-0.5 text-sm font-semibold leading-6',
        tone === 'lime' && 'bg-lime-500 text-leaf-950',
        tone === 'leaf' && 'bg-leaf-900 text-paper',
        // earth-600 text on its own tint is below 4.5:1, so the label uses ink.
        tone === 'earth' && 'bg-earth-600/12 text-ink',
        tone === 'pink' && 'bg-salt-pink text-ink',
        className,
      )}
    >
      {children}
    </span>
  );
}
