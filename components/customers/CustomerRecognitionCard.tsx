'use client';

import { Check, CircleCheck, ChevronRight, Info, UserPlus, Zap } from 'lucide-react';
import type { CustomerRecognition } from '@/lib/customer-recognition';

/** Desenho GOLD 07: reconhecer antes de criar. Uma ação principal; a escolha é do dono. */
export function CustomerRecognitionCard({ typedName, sourceLabel, match, others, busy, onContinue, onReviewName, onOtherPerson }: {
  typedName: string; sourceLabel: string; match: CustomerRecognition; others: number; busy?: boolean;
  onContinue: () => void; onReviewName: () => void; onOtherPerson: () => void;
}) {
  const name = match.customer.name;
  const facts = [match.samePhone ? 'Mesmo telefone' : '', match.sameAddress ? 'Mesmo endereço' : ''].filter(Boolean);
  return <div data-customer-recognition aria-live="polite" className="space-y-3">
    <p className="text-xs text-zinc-500 dark:text-zinc-400">Cliente identificado no pedido</p>
    <div className="rounded-2xl bg-zinc-100 px-4 py-3 dark:bg-zinc-900">
      <strong className="block break-words text-base font-semibold text-zinc-900 dark:text-zinc-50">{typedName}</strong>
      <span className="mt-1 block text-xs text-zinc-500 dark:text-zinc-400">{sourceLabel}</span>
    </div>
    <section aria-label="Cliente reconhecido" className="rounded-3xl border border-emerald-500/30 bg-emerald-50 p-4 dark:bg-emerald-950/40">
      <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300"><Zap size={18} aria-hidden="true" />Ligeiro reconheceu este cliente</p>
      <div className="mt-4 flex items-center gap-3">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-lg font-semibold text-emerald-700 dark:text-emerald-300" aria-hidden="true">{name.trim().charAt(0).toLocaleUpperCase('pt-BR')}</span>
        <div className="min-w-0 flex-1"><strong className="block break-words text-lg font-semibold text-zinc-900 dark:text-zinc-50">{name}</strong><span className="text-sm text-zinc-500 dark:text-zinc-400">Cliente já cadastrado</span></div>
        <CircleCheck size={22} className="shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
      </div>
      <ul className="mt-4 space-y-3 border-t border-emerald-500/20 pt-4 text-sm text-zinc-800 dark:text-zinc-100">
        {facts.map(fact => <li key={fact} className="flex items-center gap-3"><Check size={17} className="shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />{fact}</li>)}
        {match.nameDiffers && <li className="flex items-center gap-3"><Info size={17} className="shrink-0 text-sky-500 dark:text-sky-300" aria-hidden="true" />Nome diferente no pedido</li>}
      </ul>
      <p className="mt-4 rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm leading-relaxed text-zinc-800 dark:text-zinc-100">O pedido pode ser vinculado ao cadastro existente sem criar outro cliente.</p>
      {others > 0 && <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{others === 1 ? 'Há mais 1 cadastro parecido.' : `Há mais ${others} cadastros parecidos.`}</p>}
      <button type="button" disabled={busy} onClick={onContinue} className="mt-4 min-h-12 w-full rounded-2xl bg-emerald-400 px-4 text-sm font-semibold text-zinc-950 disabled:opacity-50">Continuar com {name}</button>
      <button type="button" disabled={busy} onClick={onReviewName} className="mt-1 min-h-11 w-full text-sm text-zinc-600 dark:text-zinc-300">Revisar nome do cadastro</button>
    </section>
    <button type="button" disabled={busy} onClick={onOtherPerson} className="flex min-h-12 w-full items-center gap-3 px-1 text-left text-sm font-medium text-zinc-700 dark:text-zinc-200">
      <UserPlus size={18} className="text-zinc-400" aria-hidden="true" /><span className="flex-1">É outra pessoa</span><ChevronRight size={18} className="text-zinc-400" aria-hidden="true" />
    </button>
  </div>;
}
