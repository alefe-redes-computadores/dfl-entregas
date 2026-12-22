'use client';

import { ChevronRight, Sparkles } from 'lucide-react';
import { LIGEIRO_DOMAIN, type LigeiroDomain } from './domain-identity';

/** Interpretação do Ligeiro dentro do componente que já mostra o fato. Não é um cartão. */
export function LigeiroNote({ domain, text, action, onAction }: { domain: LigeiroDomain; text: string; action?: string; onAction?: () => void }) {
  const { mark } = LIGEIRO_DOMAIN[domain];
  return (
    <div data-ligeiro-note className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug">
      <Sparkles size={13} className={`mt-0.5 shrink-0 ${mark}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-zinc-300"><span className={`font-black ${mark}`}>Ligeiro</span> · {text}</p>
        {action && onAction && <button type="button" onClick={onAction} className={`flex min-h-9 items-center gap-0.5 font-black ${mark}`}>{action}<ChevronRight size={13} aria-hidden="true" /></button>}
      </div>
    </div>
  );
}
