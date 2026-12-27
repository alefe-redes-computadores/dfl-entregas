'use client';

import { CheckCircle2, ChevronRight, UserRound, Zap } from 'lucide-react';
import type { CustomerReviewCase } from '@/lib/customer-review-cases';

/** Desenho 06: um caso por vez, com a razão da correspondência e a decisão. */
export function CustomerReviewCard({ item, position, total, onShowAll, onReview, onDifferent, onLater, onIdentify }: {
  item: CustomerReviewCase; position: number; total: number;
  onShowAll: () => void; onReview: () => void; onDifferent: () => void; onLater: () => void; onIdentify: (customerId: string) => void;
}) {
  const incomplete = item.members.find(row => !row.phoneEnd) || item.members[item.members.length - 1];
  return (
    <div data-customer-review-case className="space-y-3">
      <section className="rounded-3xl bg-violet-500/[.09] p-4">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-violet-300"><Zap size={15} aria-hidden="true" />Ligeiro</p>
        <h2 className="mt-3 text-2xl font-black text-zinc-50">{total} {total === 1 ? 'possível duplicidade' : 'possíveis duplicidades'}</h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-300">Encontramos informações semelhantes em alguns cadastros. Confira antes de unificar.</p>
      </section>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-zinc-400">Caso {position} de {total}</p>
        <button type="button" onClick={onShowAll} className="flex min-h-11 items-center gap-1 text-xs font-semibold text-zinc-200">Ver todos os casos<ChevronRight size={15} aria-hidden="true" /></button>
      </div>
      <div role="progressbar" aria-label="Posição na revisão" aria-valuemin={1} aria-valuemax={total} aria-valuenow={position} className="h-1 overflow-hidden rounded-full bg-zinc-800"><div className="h-full rounded-full bg-violet-400" style={{ width: `${Math.max(4, (position / total) * 100)}%` }} /></div>
      {item.members.map((row, index) => (
        <section key={row.customer.id} className="rounded-3xl bg-zinc-900/70 p-4">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-500/10 text-emerald-300"><UserRound size={20} aria-hidden="true" /></span>
            <div className="min-w-0"><p className="truncate text-sm font-bold text-zinc-50">{row.customer.name}</p>{row.customer.createdAt && <p className="text-xs text-zinc-500">{index === 0 ? 'Cadastro mais antigo' : index === item.members.length - 1 ? 'Cadastro mais recente' : 'Outro cadastro'}</p>}</div>
          </div>
          <dl className="mt-3 space-y-2 border-t border-zinc-800 pt-3 text-xs">
            <div className="flex justify-between gap-3"><dt className="text-zinc-400">Telefone</dt><dd className="text-zinc-100">{row.phoneEnd ? `Final ${row.phoneEnd}` : 'Não informado'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-zinc-400">Pedidos vinculados</dt><dd className="font-bold tabular-nums text-zinc-50">{row.orders}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-zinc-400">Endereços</dt><dd className="text-zinc-100">{row.addresses} {row.addresses === 1 ? 'cadastrado' : 'cadastrados'}</dd></div>
          </dl>
        </section>
      ))}
      <section className="rounded-3xl bg-emerald-500/[.08] p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-emerald-300"><CheckCircle2 size={17} aria-hidden="true" />{item.kind === 'identity' ? 'Por que parecem duplicados?' : 'Por que conferir?'}</p>
        <p className="mt-2 text-xs text-zinc-100">{item.reason}</p>
        <p className="mt-2 text-xs text-zinc-400">{item.kind === 'identity' ? 'Confira os endereços e os históricos antes de decidir.' : 'Complete a identificação antes de unificar.'}</p>
      </section>
      <button type="button" onClick={() => (item.kind === 'identity' ? onReview() : onIdentify(incomplete.customer.id))} className="min-h-12 w-full rounded-2xl bg-emerald-400 text-sm font-bold text-zinc-950">{item.kind === 'identity' ? 'Revisar e unificar cadastros' : 'Completar identificação'}</button>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onDifferent} className="min-h-12 rounded-2xl border border-zinc-800 text-xs font-semibold text-zinc-200">São diferentes</button>
        <button type="button" onClick={onLater} disabled={total < 2} className="min-h-12 rounded-2xl border border-zinc-800 text-xs font-semibold text-zinc-200 disabled:opacity-40">Revisar depois</button>
      </div>
    </div>
  );
}
