import type { ReactNode } from 'react';

/** Estado com semântica cromática ONE. Cor vem do significado, nunca da decoração. */
export type PremiumStatusTone = 'success' | 'attention' | 'info' | 'intelligence' | 'danger' | 'neutral';

const TONES: Record<PremiumStatusTone, string> = {
  success: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  attention: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
  info: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
  intelligence: 'border-violet-400/25 bg-violet-500/10 text-violet-300',
  danger: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
  neutral: 'border-zinc-700 bg-zinc-800/60 text-zinc-300',
};

export function PremiumStatusPill({ tone = 'neutral', icon, children }: { tone?: PremiumStatusTone; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TONES[tone]}`}>
      {icon}
      {children}
    </span>
  );
}
