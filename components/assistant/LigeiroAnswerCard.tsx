'use client';
import { ChevronRight } from 'lucide-react';
import type { LigeiroAnswer } from '@/lib/operation/ligeiro-answers';

export function LigeiroAnswerCard({ answer, onOpen }: { answer: LigeiroAnswer; onOpen: (href: string) => void }) {
  return <section aria-label="Resposta do Ligeiro" data-ligeiro-answer className="rounded-2xl border border-amber-500/20 bg-amber-500/[.04] p-3">
    <h3 className="text-[10px] font-black text-amber-300">{answer.title}</h3>
    <p className="mt-1 text-sm font-bold leading-snug text-zinc-100 [overflow-wrap:anywhere]">{answer.headline}</p>
    {answer.rows.length > 0 && <ul className="mt-2 divide-y divide-zinc-800/80">{answer.rows.map(row => <li key={row.id}>
      <button type="button" onClick={() => onOpen(row.href)} className="flex min-h-11 w-full items-center gap-2 py-1.5 text-left">
        <span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold text-zinc-200 first-letter:uppercase">{row.title}</span><span className="block text-[11px] text-zinc-400 [overflow-wrap:anywhere]">{row.detail}</span></span>
        <ChevronRight size={15} className="shrink-0 text-zinc-500"/>
      </button></li>)}</ul>}
    <button type="button" onClick={() => onOpen(answer.href)} className="mt-2 min-h-11 w-full rounded-xl border border-zinc-800 text-xs font-bold text-amber-200">{answer.action}</button>
  </section>;
}
