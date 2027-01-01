import type { HTMLAttributes } from 'react';

/** Cartão canônico ONE: superfície única, sem cartão dentro de cartão. */
export type PremiumCardTone = 'default' | 'attention' | 'success' | 'intelligence';

const TONES: Record<PremiumCardTone, string> = {
  default: 'border-zinc-800/70 bg-zinc-900/45',
  attention: 'border-amber-500/25 bg-amber-500/[.04]',
  success: 'border-emerald-500/25 bg-emerald-500/[.04]',
  intelligence: 'border-violet-400/25 bg-violet-500/[.05]',
};

export function PremiumCard({
  tone = 'default',
  interactive = false,
  className = '',
  ...rest
}: HTMLAttributes<HTMLDivElement> & { tone?: PremiumCardTone; interactive?: boolean }) {
  return (
    <div
      className={[
        'rounded-2xl border p-3',
        TONES[tone],
        interactive ? 'transition-colors hover:border-zinc-700 active:scale-[0.99]' : '',
        className,
      ].filter(Boolean).join(' ')}
      {...rest}
    />
  );
}
