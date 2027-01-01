'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useOperationalDialog} from '@/hooks/useOperationalDialog';
import {usePathname} from 'next/navigation';
import {AlertTriangle,ShieldCheck,Check,X} from 'lucide-react';
import {temporalTouch} from '@/components/ui/TemporalSelectionSheet';
import {useAppStore} from '@/store/useAppStore';
import {OPERATION_CONFIRMATION_EVENT,type ConfirmationRequest} from '@/lib/operation/operational-confirmation';

export function OperationalConfirmationHost(){
 const pathname=usePathname(),uid=useAppStore(s=>s.user?.uid);
 const active=useRef<ConfirmationRequest|null>(null),cancelButton=useRef<HTMLButtonElement>(null),panel=useRef<HTMLElement>(null);
 const [request,setRequest]=useState<ConfirmationRequest|null>(null),[reason,setReason]=useState('');
 const finish=(value:string|null)=>{const current=active.current;active.current=null;setRequest(null);current?.resolve(value);};
 useEffect(()=>{
   const open=(e:Event)=>{const detail=(e as CustomEvent<ConfirmationRequest>).detail;if(!detail||typeof detail.resolve!=='function')return;e.preventDefault();if(active.current){detail.resolve(null);return;}active.current=detail;setReason(detail.reason?.initial||'');setRequest(detail);};
   window.addEventListener(OPERATION_CONFIRMATION_EVENT,open);
   return()=>{window.removeEventListener(OPERATION_CONFIRMATION_EVENT,open);if(active.current){active.current.resolve(null);active.current=null;}setRequest(null);};
 },[pathname,uid]);
 useOperationalDialog(panel,()=>finish(null),{enabled:Boolean(request),priority:210,initialFocus:cancelButton});
 if(!request||typeof document==='undefined')return null;
 const valid=!request.reason||Boolean(reason.trim());
 return createPortal(<div className="dfl-confirm-overlay fixed inset-0 z-[210] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center">
 <section ref={panel} role="alertdialog" aria-modal="true" aria-label={request.title} className="dfl-sheet-scroll w-full max-w-md space-y-4 rounded-[28px] bg-zinc-900 p-5 shadow-2xl">
 <div><span className={'grid h-14 w-14 place-items-center rounded-full '+(request.danger?'bg-amber-500/10 text-amber-300':'bg-sky-500/10 text-sky-300')}>{request.danger?<AlertTriangle size={24} aria-hidden="true"/>:<ShieldCheck size={24} aria-hidden="true"/>}</span><h2 className="mt-4 font-heading text-lg font-black text-zinc-50">{request.title}</h2><p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-zinc-400">{request.description}</p></div>
 {request.reason&&<label className="block space-y-2 text-xs font-bold text-zinc-300">{request.reason.label}<textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={request.reason.maxLength||300} rows={3} className="w-full rounded-2xl border border-zinc-700 bg-transparent p-3 text-base text-zinc-100"/></label>}
 <div className="grid gap-2"><button type="button" ref={cancelButton} onClick={()=>finish(null)} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-sky-500/15 text-sm font-bold text-sky-300"><X size={16} aria-hidden="true"/>Cancelar</button><button type="button" disabled={!valid} onClick={()=>{temporalTouch();finish(request.reason?reason.trim():'confirmed');}} className={'flex min-h-12 items-center justify-center gap-2 rounded-2xl text-sm font-black disabled:opacity-40 '+(request.danger?'bg-rose-500/15 text-rose-300':'bg-emerald-500 text-zinc-950')}><Check size={17} aria-hidden="true"/>{request.confirmLabel}</button></div>
 </section></div>,document.body);
}
