'use client';
import {AlertCircle,RefreshCw,FileCheck2} from 'lucide-react';
import type {useDeliveryCreationRecovery} from '@/hooks/useDeliveryCreationRecovery';
export function DeliveryCreationRecovery({recovery,busy}:{recovery:ReturnType<typeof useDeliveryCreationRecovery>;busy:boolean}){
 const entry=recovery.entries[0];
 if(recovery.completed&&!entry)return <section role="status" className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[.06] p-4 text-sm text-emerald-200"><FileCheck2 size={20} className="mb-2"/>{recovery.discarded?'Tentativa descartada e arquivo original preservado. Volte aos pedidos; nenhum pedido foi criado.':'Tentativa conferida. Volte aos pedidos para consultar o registro; esta ficha não criará outro pedido.'}</section>;
 if(!entry&&!recovery.issue)return null;
 const state=entry&&recovery.proof?.raw===entry.raw?recovery.proof.state:null;
 const blocked=busy||recovery.checking;
 return <section aria-label="Recuperação de cadastro" className="rounded-2xl border border-amber-500/25 bg-amber-500/[.06] p-3 space-y-3">
  <div className="flex gap-2"><AlertCircle size={18} className="shrink-0 text-amber-300"/><div className="min-w-0"><h2 className="text-sm font-black text-amber-100">Tentativa anterior a conferir</h2><p className="mt-1 text-xs leading-relaxed text-zinc-300">Antes de criar outro pedido, confira a tentativa preservada neste aparelho. Nenhum pedido ou aviso é repetido automaticamente.</p></div></div>
  {entry&&<><p className="text-xs text-zinc-300">{entry.attempt.orders.length} pedido(s) · {new Date(entry.attempt.orders[0].created_at!).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}{recovery.entries.length>1?' · Outras tentativas também preservadas':''}</p>
   <button type="button" disabled={blocked} onClick={()=>void recovery.run(entry,'inspect')} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/30 text-xs font-bold text-amber-200 disabled:opacity-40"><RefreshCw size={15}/>{recovery.checking?'Consultando…':'Conferir no servidor'}</button>
   {state==='confirmed'&&<><p role="status" className="text-xs text-emerald-200">Todos os pedidos desta tentativa foram localizados com a identidade original.</p><button type="button" disabled={blocked} onClick={()=>void recovery.run(entry,'acknowledge')} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40"><FileCheck2 size={15}/>Encerrar tentativa já confirmada</button></>}
   {state==='absent'&&<><p role="status" className="text-xs text-zinc-300">Nenhum documento foi localizado na consulta confirmada. Se o expediente continuar o mesmo, você pode repetir apenas a gravação original, com os mesmos identificadores.</p><button type="button" disabled={blocked} onClick={()=>void recovery.run(entry,'retry')} className="min-h-11 w-full rounded-xl border border-emerald-500/40 text-xs font-bold text-emerald-200 disabled:opacity-40">Confirmar nova tentativa do mesmo pedido</button>{recovery.canDiscard(entry)&&<><p className="text-xs text-zinc-300">Se não for necessário registrar esta tentativa, descarte apenas a pendência local. O arquivo original será preservado; nenhum pedido ou aviso será criado.</p><button type="button" disabled={blocked} onClick={()=>void recovery.run(entry,'discard')} className="min-h-11 w-full rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300 disabled:opacity-40">Descartar tentativa arquivada</button></>}</>}
   {(state==='conflict'||state==='uncertain')&&<p role="alert" className="text-xs text-amber-200">Resultado parcial, alterado ou não confirmado. A tentativa foi preservada. Confira os pedidos existentes; não será criado outro registro.</p>}
  </>}
  {recovery.issue&&<p role="alert" className="text-xs text-amber-200">{recovery.issue}</p>}
 </section>;
}
