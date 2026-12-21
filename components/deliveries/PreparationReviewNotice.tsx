'use client';
import { AlertTriangle, CheckCircle2, LoaderCircle } from 'lucide-react';
import type { Delivery } from '@/types';

type Props={
  review:NonNullable<Delivery['preparation_review']>;
  busy:boolean;
  onAcknowledge:()=>void;
};

/** Operational review, not a new readiness or print authority. */
export function PreparationReviewNotice({review,busy,onAcknowledge}:Props) {
  if(review.acknowledged_at)return null;
  const details=[
    review.added>0 ? review.added===1?'1 linha nova':review.added+' linhas novas' : '',
    review.removed>0 ? review.removed===1?'1 linha removida':review.removed+' linhas removidas' : '',
  ].filter(Boolean).join(' · ');
  return <section aria-label="Revisão de preparo" className="rounded-[24px] border border-amber-500/30 bg-amber-500/[.06] p-4">
    <div className="flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-200"><AlertTriangle size={20} aria-hidden="true"/></span>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-black text-amber-200">Pedido atualizado</h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-300">Confira a composição atual com a cozinha antes do despacho.</p>
        {details&&<p className="mt-1 text-[11px] text-zinc-400">{details}</p>}
      </div>
    </div>
    <button type="button" disabled={busy} onClick={onAcknowledge} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 text-xs font-black text-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-50">
      {busy?<LoaderCircle size={16} className="animate-spin" aria-hidden="true"/>:<CheckCircle2 size={16} aria-hidden="true"/>}
      {busy?'Confirmando…':'Confirmar revisão conferida'}
    </button>
  </section>;
}
