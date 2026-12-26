import type { ButtonHTMLAttributes, ReactNode } from 'react';

/** Botão canônico ONE: uma ação primária por tela, estados desabilitados sólidos. */
export type PremiumButtonVariant = 'primary' | 'success' | 'secondary' | 'ghost' | 'danger';
export type PremiumButtonSize = 'sm' | 'md' | 'lg';

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-2xl font-bold transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:cursor-not-allowed';

const VARIANTS: Record<PremiumButtonVariant, string> = {
  primary: 'bg-amber-500 text-zinc-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none',
  success: 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300 disabled:bg-zinc-800 disabled:text-zinc-500',
  secondary: 'border border-zinc-800 bg-zinc-900 text-zinc-100 hover:bg-zinc-800 disabled:bg-zinc-900/60 disabled:text-zinc-600',
  ghost: 'text-zinc-300 hover:bg-zinc-900 disabled:text-zinc-600',
  danger: 'border border-rose-500/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25 disabled:bg-zinc-900/60 disabled:text-zinc-600',
};

const SIZES: Record<PremiumButtonSize, string> = {
  sm: 'h-9 px-3 text-xs',
  md: 'h-12 px-4 text-sm',
  lg: 'h-14 px-5 text-base',
};

export function PremiumButton({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  icon,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: PremiumButtonVariant;
  size?: PremiumButtonSize;
  fullWidth?: boolean;
  icon?: ReactNode;
}) {
  return (
    <button
      type={type}
      className={[BASE, VARIANTS[variant], SIZES[size], fullWidth ? 'w-full' : '', className].filter(Boolean).join(' ')}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}
