'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {usePathname} from 'next/navigation';
import {Info,X} from 'lucide-react';
import {useAppStore} from '@/store/useAppStore';
import {useOperationalDialog} from '@/hooks/useOperationalDialog';
import {FEEDBACK_DETAILS_EVENT,FEEDBACK_HISTORY_EVENT,setFeedbackOwner,readFeedbackDetails,openFeedbackDetail,type FeedbackDetail} from '@/lib/operational-toast';
export function FeedbackDetailsHost(){
 const uid=useAppStore(s=>s.user?.uid),privacy=useAppStore(s=>s.isPrivacyMode),pathname=usePathname();
 const [entry,setEntry]=useState<{detail:FeedbackDetail;path:string;privacy:boolean}|null>(null);
 const detail=entry?.path===pathname&&entry.privacy===privacy?entry.detail:null;
 const setDetail=(value:FeedbackDetail|null)=>setEntry(value?{detail:value,path:pathname,privacy}:null);
 const panel=useRef<HTMLElement>(null),close=useRef<HTMLButtonElement>(null);
 const visible=Boolean(uid&&!privacy&&detail?.owner===uid);
 useEffect(()=>{setFeedbackOwner(privacy?null:uid||null);return()=>setFeedbackOwner(null);},[uid,privacy]);
 useEffect(()=>{setDetail(null);const open=(event:Event)=>{const value=(event as CustomEvent<FeedbackDetail>).detail;if(uid&&!privacy&&value?.owner===uid&&useAppStore.getState().user?.uid===uid)setDetail(value);};
 window.addEventListener(FEEDBACK_DETAILS_EVENT,open);return()=>window.removeEventListener(FEEDBACK_DETAILS_EVENT,open);},[uid,pathname,privacy]);
 useOperationalDialog(panel,()=>setDetail(null),{enabled:visible,priority:220,initialFocus:close});
 if(!visible||!detail||typeof document==='undefined')return null;
 return createPortal(<div className="fixed inset-0 z-[220] flex items-end justify-center bg-black/75 p-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:items-center" onClick={e=>{if(e.target===e.currentTarget)setDetail(null);}}>
  <section ref={panel} role="dialog" aria-modal="true" aria-label="Detalhes da operação" className="dfl-sheet-scroll w-full max-w-md space-y-3 rounded-[24px] border border-zinc-700 bg-zinc-950 p-4 shadow-2xl">
   <header className="flex items-center gap-3"><Info size={22} className="shrink-0 text-sky-300"/><h2 className="min-w-0 flex-1 text-base font-black">Detalhes da operação</h2><button ref={close} aria-label="Fechar detalhes" type="button" className="dfl-icon-button" onClick={()=>setDetail(null)}><X size={18}/></button></header>
   <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3"><h3 className="whitespace-pre-wrap break-words text-sm font-bold">{detail.title}</h3><p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-400">{detail.summary}</p></div>
   {detail.rows.length>0&&<div className="space-y-2">{detail.rows.map((row,i)=><article key={i} className="rounded-xl border border-zinc-800 p-3"><h3 className="text-xs font-bold">{privacy?'Registro '+(i+1):row.label}</h3><p className="mt-1 break-words text-xs text-zinc-400">{row.detail}</p></article>)}</div>}
   <button type="button" onClick={()=>setDetail(null)} className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-bold">Entendi</button>
  </section></div>,document.body);
}

/** Recent full feedback is kept only during the authenticated session, never as a second notification stream. */
export function RecentFeedbackDetails(){
 const uid=useAppStore(s=>s.user?.uid),privacy=useAppStore(s=>s.isPrivacyMode);
 const [items,setItems]=useState<readonly FeedbackDetail[]>([]);
 useEffect(()=>{const refresh=()=>setItems(privacy?[]:readFeedbackDetails(uid));refresh();window.addEventListener(FEEDBACK_HISTORY_EVENT,refresh);return()=>window.removeEventListener(FEEDBACK_HISTORY_EVENT,refresh);},[uid,privacy]);
 const visible=privacy?[]:items.filter(item=>item.owner===uid);
 if(!visible.length)return null;
 return <section aria-label="Detalhes recentes desta sessão" className="space-y-2 rounded-2xl border border-zinc-800 p-3"><h3 className="text-xs font-black text-zinc-300">Detalhes recentes · nesta sessão</h3>{visible.map((item,i)=><button key={i} type="button" onClick={()=>openFeedbackDetail(item)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-zinc-800 p-2 text-left text-xs font-bold text-zinc-200"><span className="min-w-0 flex-1 truncate">{item.title}</span><span className="shrink-0 text-sky-300">Detalhes</span></button>)}</section>;
}
