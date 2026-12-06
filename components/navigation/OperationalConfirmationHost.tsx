'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {usePathname} from 'next/navigation';
import {AlertTriangle,ShieldCheck,Check,X} from 'lucide-react';
import {temporalTouch} from '@/components/ui/TemporalSelectionSheet';
import {useAppStore} from '@/store/useAppStore';
import {OPERATION_CONFIRMATION_EVENT,type ConfirmationRequest} from '@/lib/operation/operational-confirmation';

export function OperationalConfirmationHost(){
 const pathname=usePathname(),uid=useAppStore(s=>s.user?.uid);
 const active=useRef<ConfirmationRequest|null>(null),cancelButton=useRef<HTMLButtonElement>(null),returnFocus=useRef<HTMLElement|null>(null);
 const [request,setRequest]=useState<ConfirmationRequest|null>(null),[reason,setReason]=useState('');
 const finish=(value:string|null)=>{const current=active.current;active.current=null;setRequest(null);current?.resolve(value);returnFocus.current?.focus({preventScroll:true});returnFocus.current=null;};
 useEffect(()=>{
   const open=(e:Event)=>{const detail=(e as CustomEvent<ConfirmationRequest>).detail;if(!detail||typeof detail.resolve!=='function')return;e.preventDefault();if(active.current){detail.resolve(null);return;}returnFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null;active.current=detail;setReason(detail.reason?.initial||'');setRequest(detail);};
   const back=(e:Event)=>{if(!active.current)return;e.preventDefault();finish(null);};
   const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&active.current){e.preventDefault();e.stopPropagation();finish(null);}};
   window.addEventListener(OPERATION_CONFIRMATION_EVENT,open);window.addEventListener('dfl:native-back-request',back);window.addEventListener('keydown',key);
   return()=>{window.removeEventListener(OPERATION_CONFIRMATION_EVENT,open);window.removeEventListener('dfl:native-back-request',back);window.removeEventListener('keydown',key);if(active.current){active.current.resolve(null);active.current=null;}setRequest(null);};
 },[pathname,uid]);
 useEffect(()=>{if(request)cancelButton.current?.focus({preventScroll:true});},[request]);
 if(!request||typeof document==='undefined')return null;
 const valid=!request.reason||Boolean(reason.trim());
 return createPortal(<div className="dfl-confirm-overlay fixed inset-0 z-[210] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center">
 <section role="alertdialog" aria-modal="true" aria-label={request.title} className="dfl-sheet-scroll w-full max-w-md space-y-4 rounded-[24px] border border-zinc-700 bg-zinc-950 p-5 shadow-2xl" onKeyDown={e=>{if(e.key!=='Tab')return;const items=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]),textarea'));const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}}>
 <div className="flex items-start gap-3"><span className={'grid h-11 w-11 shrink-0 place-items-center rounded-xl '+(request.danger?'bg-rose-500/10 text-rose-300':'bg-emerald-500/10 text-emerald-300')}>{request.danger?<AlertTriangle size={21}/>:<ShieldCheck size={21}/>}</span><div><h2 className="font-heading text-lg font-black text-zinc-100">{request.title}</h2><p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-zinc-400">{request.description}</p></div></div>
 {request.reason&&<label className="block space-y-2 text-xs font-bold text-zinc-300">{request.reason.label}<textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={request.reason.maxLength||300} rows={3} className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-base text-zinc-100"/></label>}
 <div className="grid gap-2"><button type="button" disabled={!valid} onClick={()=>{temporalTouch();finish(request.reason?reason.trim():'confirmed');}} className={'flex min-h-12 items-center justify-center gap-2 rounded-xl text-sm font-black disabled:opacity-40 '+(request.danger?'bg-rose-500 text-white':'bg-emerald-500 text-zinc-950')}><Check size={17}/>{request.confirmLabel}</button><button type="button" ref={cancelButton} onClick={()=>finish(null)} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300"><X size={16}/>Cancelar</button></div>
 </section></div>,document.body);
}
