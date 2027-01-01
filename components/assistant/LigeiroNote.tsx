'use client';

import { ArrowRight, ChevronRight, Zap } from 'lucide-react';
import { LIGEIRO_DOMAIN, type LigeiroDomain } from './domain-identity';

/**
 * Identidade única do Ligeiro: mesmo selo e nome em todas as formas.
 * A cor do selo diz a área; a urgência é dita pela ação, nunca pela identidade.
 */
export function LigeiroMark({ domain, size = 'md' }: { domain: LigeiroDomain; size?: 'sm' | 'md' }) {
  const { mark, tile } = LIGEIRO_DOMAIN[domain];
  return (
    <span data-ligeiro-mark aria-hidden="true" className={`grid shrink-0 place-items-center ${tile} ${mark} ${size === 'sm' ? 'h-5 w-5 rounded-md' : 'h-10 w-10 rounded-[14px]'}`}>
      <Zap size={size === 'sm' ? 12 : 18} strokeWidth={1.9} />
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
        <p className="text-zinc-300"><span className={`mr-1.5 font-semibold ${mark}`}>Ligeiro</span>{text}</p>
        {action && onAction && <button type="button" onClick={onAction} className={`flex min-h-9 items-center gap-0.5 font-semibold ${mark}`}>{action}<ChevronRight size={13} aria-hidden="true" /></button>}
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
    <button type="button" data-ligeiro-insight={variant} onClick={onAction} className={`block w-full rounded-[22px] text-left active:scale-[.99] ${surface} ${priority ? 'p-4' : 'p-3.5'}`}>
      <span className="flex items-center gap-3">
        <LigeiroMark domain={domain} />
        <span className="min-w-0 flex-1">
          <span className={`block text-[13px] font-semibold ${mark}`}>Ligeiro</span>
          <span className="block text-xs text-zinc-400">{context}</span>
        </span>
      </span>
      <span data-dfl-action-title className={`mt-3 block break-words font-bold leading-snug tracking-[-.01em] text-zinc-50 ${priority ? 'text-[17px]' : 'text-[15px]'}`}>{title}</span>
      <span data-dfl-action-description className="mt-1.5 block break-words text-xs leading-relaxed text-zinc-400">{detail}</span>
      <span className={`mt-3 flex items-center justify-between border-t border-white/[.07] pt-3 text-[13px] font-medium ${attention ? 'text-amber-300' : mark}`}>{action}<ArrowRight size={16} aria-hidden="true" /></span>
    </button>
  );
}
