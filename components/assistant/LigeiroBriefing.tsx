'use client';

import { ChevronRight, Clock3, MapPin, Sparkles } from 'lucide-react';
import { LIGEIRO_DOMAIN, type LigeiroDomain } from './domain-identity';

export type LigeiroBriefingItem = {
  id: string;
  /** `attention` pede uma conferência; `context` só informa. A cor segue o significado, não a área. */
  kind: 'attention' | 'context';
  title: string;
  detail: string;
  action?: string;
  onAction?: () => void;
};

/** Várias leituras do Ligeiro no mesmo momento da operação: um cabeçalho, uma lista, sem cartões. */
export function LigeiroBriefing({ domain, when, items, more }: { domain: LigeiroDomain; when: string; items: LigeiroBriefingItem[]; more?: string }) {
  if (!items.length) return null;
  const { mark } = LIGEIRO_DOMAIN[domain];
  const ordered = [...items].sort((a, b) => Number(a.kind === 'context') - Number(b.kind === 'context'));
  return (
    <section data-ligeiro-briefing aria-label={`Ligeiro · ${when}`} className="mt-4">
      <p className="flex items-center gap-2 text-[12px]">
        <Sparkles size={15} className={`shrink-0 ${mark}`} aria-hidden="true" />
        <span className={`font-black ${mark}`}>Ligeiro</span>
        <span className="ml-auto text-[11px] text-zinc-500">{when}</span>
      </p>
      <ul className="divide-y divide-zinc-800 border-b border-zinc-800">
        {ordered.map(item => {
          const Icon = item.kind === 'attention' ? MapPin : Clock3;
          return (
            <li key={item.id} data-ligeiro-kind={item.kind} className="flex items-start gap-2 py-3">
              <Icon size={15} className={`mt-0.5 shrink-0 ${item.kind === 'attention' ? 'text-amber-400' : mark}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="break-words text-[13px] font-black leading-snug text-zinc-100">{item.title}</p>
                <p className="mt-1 break-words text-[11px] leading-snug text-zinc-400">{item.detail}</p>
                {item.action && item.onAction && <button type="button" onClick={item.onAction} className={`flex min-h-9 items-center gap-0.5 text-[11px] font-black ${mark}`}>{item.action}<ChevronRight size={13} aria-hidden="true" /></button>}
              </div>
            </li>
          );
        })}
      </ul>
      {more && <p className="pt-2 text-[11px] text-zinc-500">{more}</p>}
    </section>
  );
}
