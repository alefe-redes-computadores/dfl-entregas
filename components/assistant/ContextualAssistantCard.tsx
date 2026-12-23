'use client';

import { ChevronRight, X } from 'lucide-react';
import { useHiddenInsightsToday } from '@/hooks/useHiddenInsightsToday';
import type { ContextualSignal } from '@/lib/operation/contextual-signals';
import { chooseContextualSignal } from '@/lib/operation/assistant-signal-priority';
import { LIGEIRO_DOMAIN, ligeiroDomain } from './domain-identity';
import { LigeiroMark } from './LigeiroNote';

/** Um único sinal por tela. Sem I/O, animação pesada, ou ações de escrita. */
export function ContextualAssistantCard({
  scope,
  signals,
  onAction,
}: {
  scope: string;
  signals: readonly ContextualSignal[];
  onAction: (target: string) => void;
}) {
  const { hiddenIds, hideForToday } = useHiddenInsightsToday();
  const visibleSignal = signals.find(item => !hiddenIds.has(item.id));
  const signal = visibleSignal ? chooseContextualSignal(signals, hiddenIds) : null;
  if (!signal) return null;
  const domain = LIGEIRO_DOMAIN[ligeiroDomain(scope)];
  const attention = signal.tone === 'amber';
  const about = signal.context ?? scope.charAt(0).toUpperCase() + scope.slice(1);
  return (
    <section aria-label={`Ligeiro — ${scope}`} className={`dfl-assistant-contextual border-b border-zinc-800/80 px-1 pb-2 ${domain.mark}`}>
      <div className="flex items-start gap-3">
        <LigeiroMark domain={ligeiroDomain(scope)} />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-zinc-400"><span className={`font-semibold ${domain.mark}`}>Ligeiro</span> · {about}</p>
          <h2 className={`mt-0.5 text-sm font-bold ${attention ? 'text-amber-200' : 'text-zinc-100'}`}>{signal.title}</h2>
          <p className="mt-0.5 text-xs leading-snug text-zinc-400">{signal.message}</p>
        </div>
        <button type="button" aria-label="Dispensar este aviso por hoje" title="Dispensar por hoje" onClick={() => hideForToday(signal.id)} className="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-zinc-500 hover:text-zinc-200"><X size={15} aria-hidden="true" /></button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 pl-[52px]">
        <span className="text-[10px] font-bold text-zinc-500">{signal.detail}</span>
        <button type="button" onClick={() => onAction(signal.target)} className="ml-auto flex min-h-9 items-center gap-1 text-[11px] font-black underline-offset-2 hover:underline" aria-label={signal.action}>
          {signal.action}<ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
