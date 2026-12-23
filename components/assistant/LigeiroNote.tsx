'use client';

import { ChevronRight, Zap } from 'lucide-react';
import { LIGEIRO_DOMAIN, type LigeiroDomain } from './domain-identity';

/**
 * Identidade única do Ligeiro: mesmo selo e nome em todas as formas.
 * A cor do selo diz a área; a urgência é dita pela ação, nunca pela identidade.
 */
export function LigeiroMark({ domain, size = 'md' }: { domain: LigeiroDomain; size?: 'sm' | 'md' }) {
  const { mark, surface } = LIGEIRO_DOMAIN[domain];
  return (
    <span data-ligeiro-mark aria-hidden="true" className={`grid shrink-0 place-items-center border ${surface} ${mark} ${size === 'sm' ? 'h-5 w-5 rounded-md' : 'h-9 w-9 rounded-xl'}`}>
      <Zap size={size === 'sm' ? 12 : 18} strokeWidth={2.4} />
    </span>
  );
}

/** Forma compacta: dentro do componente que já mostra o fato. Não é um cartão. */
export function LigeiroNote({ domain, text, action, onAction }: { domain: LigeiroDomain; text: string; action?: string; onAction?: () => void }) {
  const { mark } = LIGEIRO_DOMAIN[domain];
  return (
    <div data-ligeiro-note className="mt-2 flex items-start gap-2 text-[11px] leading-snug">
      <LigeiroMark domain={domain} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="text-zinc-300"><span className={`mr-1.5 font-black ${mark}`}>Ligeiro</span>{text}</p>
        {action && onAction && <button type="button" onClick={onAction} className={`flex min-h-9 items-center gap-0.5 font-black ${mark}`}>{action}<ChevronRight size={13} aria-hidden="true" /></button>}
      </div>
    </div>
  );
}

/**
 * Formas contextual e prioritária: diagnóstico e a ação correspondente, num alvo só.
 * `priority` é a primeira decisão da tela; `contextual` acompanha uma seção.
 */
export function LigeiroInsight({ domain, variant = 'contextual', context, title, detail, action, attention = false, onAction }: {
  domain: LigeiroDomain; variant?: 'contextual' | 'priority'; context: string; title: string; detail: string; action: string; attention?: boolean; onAction: () => void;
}) {
  const { mark, surface } = LIGEIRO_DOMAIN[domain];
  const priority = variant === 'priority';
  return (
    <button type="button" data-ligeiro-insight={variant} onClick={onAction} className={`block w-full rounded-2xl border text-left active:scale-[.99] ${surface} ${priority ? 'p-3.5' : 'p-3'}`}>
      <span className="flex items-center gap-2.5">
        <LigeiroMark domain={domain} />
        <span className="min-w-0 flex-1">
          <span className={`block text-xs font-black ${mark}`}>Ligeiro</span>
          <span className="block text-[11px] text-zinc-400">{context}</span>
        </span>
      </span>
      <span data-dfl-action-title className={`mt-2.5 block break-words font-black leading-snug text-zinc-50 ${priority ? 'text-base' : 'text-sm'}`}>{title}</span>
      <span data-dfl-action-description className="mt-1 block break-words text-[11px] leading-snug text-zinc-400">{detail}</span>
      <span className={`mt-2.5 flex items-center justify-between border-t border-white/10 pt-2.5 text-xs font-black ${attention ? 'text-amber-300' : mark}`}>{action}<ChevronRight size={15} aria-hidden="true" /></span>
    </button>
  );
}
