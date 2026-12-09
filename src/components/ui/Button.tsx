import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';

export type ButtonVariant = 'primary' | 'add' | 'outline' | 'ghost' | 'whatsapp';
export type ButtonSize = 'md' | 'lg' | 'sm';

/** Pill button styles; min height 44 px for touch (spec §4). Shared by <Button> and link-buttons. */
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', extra?: string): string {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-pill font-heading font-semibold transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-60 select-none',
    size === 'sm' && 'min-h-11 px-4 text-sm',
    size === 'md' && 'min-h-11 px-5 text-base',
    size === 'lg' && 'min-h-12 px-7 text-lg',
    variant === 'primary' && 'bg-leaf-900 text-paper hover:bg-leaf-950',
    variant === 'add' && 'bg-saffron-500 text-saffron-ink hover:bg-[#e87200]',
    variant === 'outline' && 'border-2 border-leaf-900 text-leaf-900 bg-transparent hover:bg-leaf-900/5',
    variant === 'ghost' && 'text-leaf-900 hover:bg-leaf-900/5',
    variant === 'whatsapp' && 'bg-[#1f7a3d] text-white hover:bg-[#17632f]',
    extra,
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...rest
}: { variant?: ButtonVariant; size?: ButtonSize; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </button>
  );
}
