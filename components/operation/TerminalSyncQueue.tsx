'use client';
import {useRef,useState} from 'react';
import {RefreshCw,ChevronRight} from 'lucide-react';
import type {Delivery} from '@/types';
import {refreshTerminalProjection} from '@/lib/integration/client/terminalSync';
import {useAppStore} from '@/store/useAppStore';
import {retryTerminalSync} from '@/lib/integration/client/terminalSync';
import {toast} from '@/lib/operational-toast';
export function TerminalSyncQueue({items,navigate}:{items:Delivery[];navigate:(href:string)=>void}){
 const lock=useRef(false);const [busy,setBusy]=useState<string|null>(null);const [feedback,setFeedback]=useState<Record<string,string>>({});
 const initData=useAppStore(s=>s.initData);
 const retry=async(d:Delivery)=>{if(lock.current||!d.completed_at)return;lock.current=true;setBusy(d.id);
 try{const result=await retryTerminalSync(d.id,d.completed_at);setFeedback(v=>({...v,[d.id]:result.message}));if(result.status==='resolved'){await refreshTerminalProjection(d.id,d.completed_at);await initData();toast.success(result.message);}else toast.info(result.message);}catch(error){setFeedback(v=>({...v,[d.id]:error instanceof Error?error.message:'Falha na consulta'}));}finally{lock.current=false;setBusy(null);}};
 return <div className="space-y-2 rounded-xl border border-amber-500/20 bg-zinc-950/60 p-2">{items.map(d=><article key={d.id} className="space-y-2 rounded-lg border border-zinc-800 p-3"><div className="text-xs font-bold text-zinc-100">{d.customer_name||'Pedido do Site'} · #{String(d.external_order_id||d.id).slice(-8)}</div><p className="text-xs text-zinc-400">{d.completed_at?'Baixa: '+new Date(d.completed_at).toLocaleString('pt-BR'):'Horário indisponível'}</p>{feedback[d.id]&&<p role="status" className="text-xs text-amber-200">{feedback[d.id]}</p>}<button type="button" disabled={busy!==null||!d.completed_at} onClick={()=>void retry(d)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-500/10 text-xs font-bold text-amber-200 disabled:opacity-50"><RefreshCw size={15} className={busy===d.id?'animate-spin':''}/>{busy===d.id?'Conferindo…':'Tentar sincronizar agora'}</button><button type="button" onClick={()=>navigate('/entregas/details?id='+encodeURIComponent(d.id))} className="flex min-h-10 w-full items-center justify-between px-2 text-xs text-zinc-300">Abrir pedido<ChevronRight size={15}/></button></article>)}</div>;
}
