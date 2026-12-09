'use client';

import {useSyncExternalStore,type ReactNode} from 'react';
import {CloudOff,RefreshCw} from 'lucide-react';
import {useAppStore} from '@/store/useAppStore';

function subscribeOnline(listener:()=>void){
 window.addEventListener('online',listener);
 window.addEventListener('offline',listener);
 return ()=>{window.removeEventListener('online',listener);window.removeEventListener('offline',listener);};
}
const onlineSnapshot=()=>navigator.onLine;
const serverSnapshot=()=>true;

/** A local empty projection is not proof of an empty remote collection. */
export function OperationEmptyState({sourceCount,children}:{sourceCount:number;children:ReactNode}){
 const syncing=useAppStore(s=>s.isSyncing);
 const failed=useAppStore(s=>s.syncError);
 const online=useSyncExternalStore(subscribeOnline,onlineSnapshot,serverSnapshot);
 if(sourceCount===0&&syncing&&online)return <div data-dfl-list-state="loading" role="status" aria-busy="true" className="space-y-3 py-2">
  <p className="px-2 text-xs text-zinc-400">Atualizando a lista…</p>
  {[0,1,2].map(i=><div key={i} aria-hidden="true" className="flex min-h-[88px] items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3 motion-safe:animate-pulse"><span className="h-11 w-11 shrink-0 rounded-xl bg-zinc-800"/><div className="flex-1 space-y-3"><div className="h-3 w-2/3 rounded bg-zinc-800"/><div className="h-2 w-1/2 rounded bg-zinc-800"/></div></div>)}
 </div>;
 return <div data-dfl-list-state={online?failed?'unconfirmed':'local-empty':'offline'}>
  {(!online||failed)&&<div role="status" className="mb-3 flex items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[.05] p-3 text-xs text-amber-200">{online?<RefreshCw size={16} className="shrink-0"/>:<CloudOff size={16} className="shrink-0"/>}<span>{online?'Atualização não confirmada. A lista reflete somente os dados locais.':'Sem conexão. A lista reflete somente os dados locais.'}</span></div>}
  {children}
  {sourceCount===0&&online&&!failed&&<p className="px-3 pb-3 text-center text-[11px] text-zinc-500">Nenhum registro disponível nesta coleção local.</p>}
 </div>;
}
