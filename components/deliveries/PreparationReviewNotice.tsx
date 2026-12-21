'use client';
import { useState } from 'react';
import { AlertTriangle, CheckCircle2, LoaderCircle, Plus, Minus } from 'lucide-react';
import type { Delivery } from '@/types';
import { preparationReviewTasks } from '@/lib/preparation-checklist';
import { PremiumButton, PremiumCard } from '@/components/ui/premium';

type Props={
  review:NonNullable<Delivery['preparation_review']>;
  busy:boolean;
  onAcknowledge:(selected:readonly string[])=>void;
};

/** Operational review, not a new readiness or print authority. */
export function PreparationReviewNotice({review,busy,onAcknowledge}:Props) {
  return review.acknowledged_at?null:<ReviewTasks key={review.event_id} review={review} busy={busy} onAcknowledge={onAcknowledge}/>;
}
function ReviewTasks({review,busy,onAcknowledge}:Props){
  const [selected,setSelected]=useState<string[]>([]);
  const tasks=preparationReviewTasks(review);
  const complete=tasks.every(task=>selected.includes(task.id));
  const details=[
    review.added>0 ? review.added===1?'1 linha nova':review.added+' linhas novas' : '',
    review.removed>0 ? review.removed===1?'1 linha removida':review.removed+' linhas removidas' : '',
  ].filter(Boolean).join(' · ');
  return <PremiumCard role="region" aria-label="Revisão de preparo" tone="attention">
    <div className="flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-200"><AlertTriangle size={20} aria-hidden="true"/></span>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-black text-amber-200">Pedido atualizado</h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-300">Confira somente o que mudou. Os itens já conferidos são preservados.</p>
        {details&&<p className="mt-1 text-[11px] text-zinc-400">{details}</p>}
      </div>
    </div>
    <ul className="mt-3 space-y-1.5">{tasks.map(task=><li key={task.id}><label className="flex min-h-11 items-start gap-2.5 rounded-xl border border-zinc-700/75 bg-zinc-950/30 p-2.5 text-xs text-zinc-100">
      <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-amber-400" checked={selected.includes(task.id)} disabled={busy} onChange={event=>setSelected(previous=>event.target.checked?[...previous,task.id]:previous.filter(id=>id!==task.id))}/>
      <span className="min-w-0 flex-1 break-words"><span className={'flex items-center gap-1 text-[10px] font-bold '+(task.kind==='removed'?'text-rose-300':task.kind==='added'?'text-emerald-300':'text-amber-200')}>{task.kind==='removed'?<><Minus size={12}/>Retirar</>:task.kind==='added'?<><Plus size={12}/>Conferir agora</>:'Revisão anterior'}</span><span className="block font-semibold">{task.label}</span>{task.details?.map((detail,index)=><span key={index} className="block mt-0.5 text-[11px] text-zinc-300">{detail}</span>)}</span>
    </label></li>)}</ul>
    <PremiumButton variant="primary" fullWidth disabled={busy||!complete} onClick={()=>onAcknowledge(selected)} className="mt-3" icon={busy?<LoaderCircle size={16} className="animate-spin" aria-hidden="true"/>:<CheckCircle2 size={16} aria-hidden="true"/>}>
      {busy?'Confirmando…':'Confirmar revisão conferida'}
    </PremiumButton>
  </PremiumCard>;
}
