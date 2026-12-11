'use client';
import {useState} from 'react';
import {FileText,ArrowLeft,AlertCircle} from 'lucide-react';
export function DeliveryFormDraftPanel({phase,savedAt,issue,canRestore,onRestore,onDiscard,onDetach,onBack}:{phase:string;savedAt:string;issue:string;canRestore:boolean;onRestore:()=>void;onDiscard:()=>void;onDetach:()=>void;onBack:()=>void}){
 const [confirmDiscard,setConfirmDiscard]=useState(false);
 return <section aria-label="Continuidade do rascunho" className="rounded-[24px] border border-zinc-800 bg-zinc-900/60 p-4 space-y-3">
  <div className="flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-500/10 text-amber-300"><FileText size={21}/></span><div><h1 className="font-heading text-lg font-black text-zinc-100">{phase==='loading'?'Preparando ficha':'Rascunho preservado'}</h1><p className="text-xs text-zinc-400">{savedAt?new Date(savedAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Continuidade neste aparelho'}</p></div></div>
  {phase==='loading'?<p role="status" className="text-xs text-zinc-400">Conferindo a cópia local…</p>:<>
   <p className="text-xs leading-relaxed text-zinc-300">{canRestore?'Recupere os campos para continuar a edição. Nenhum pedido, pagamento ou aviso será enviado. Autorizações de uso único precisam ser conferidas novamente.':'A cópia não corresponde à revisão atual ou está indisponível. Preserve-a e confira a ficha atual antes de alterar dados.'}</p>
   {issue&&<p role="alert" className="flex gap-2 rounded-xl border border-amber-500/20 p-2 text-xs text-amber-200"><AlertCircle size={15} className="shrink-0"/>{issue}</p>}
   {canRestore&&<button type="button" onClick={onRestore} className="min-h-12 w-full rounded-xl bg-emerald-500 text-sm font-black text-zinc-950">Recuperar campos</button>}
   {!canRestore&&<button type="button" onClick={onDetach} className="min-h-12 w-full rounded-xl border border-emerald-500/30 text-xs font-bold text-emerald-200">Abrir ficha atual, preservar cópia</button>}
   {confirmDiscard?<div className="rounded-xl border border-rose-500/30 p-3 space-y-2"><p className="text-xs text-rose-200">Excluir apenas esta cópia local, sem alterar pedidos no servidor?</p><button type="button" onClick={onDiscard} className="min-h-11 w-full rounded-xl bg-rose-500/10 text-xs font-bold text-rose-200">Confirmar descarte</button><button type="button" onClick={()=>setConfirmDiscard(false)} className="min-h-10 w-full rounded-xl border border-zinc-700 text-xs font-bold">Cancelar</button></div>:<button type="button" onClick={()=>setConfirmDiscard(true)} className="min-h-11 w-full rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300">Descartar rascunho</button>}
  </>}
  <button type="button" onClick={onBack} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300"><ArrowLeft size={15}/>Voltar sem alterar a cópia</button>
 </section>;
}
