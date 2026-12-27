'use client';
import {useRef,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {useOperationalDialog} from '@/hooks/useOperationalDialog';
import {SlidersHorizontal,X,ListFilter} from 'lucide-react';
import {temporalTouch} from '@/components/ui/TemporalSelectionSheet';
export function FilterTrigger({onClick,count=0,label='Filtros'}:{onClick:()=>void;count?:number;label?:string}){
 return <button type="button" aria-label={label} onClick={()=>{temporalTouch();onClick();}} className={'flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold '+(count?'border-amber-500/30 bg-amber-500/10 text-amber-200':'border-zinc-800 bg-zinc-900/60 text-zinc-300')}><SlidersHorizontal size={16}/>{label}{count>0&&<span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-amber-200">{count}</span>}</button>;
}
export function FilterSheet({title,onClose,children,preview,closeLabel='Fechar filtros',headerIcon,subtitle,tone='amber'}:{title:string;onClose:()=>void;children:ReactNode;preview?:string|null;closeLabel?:string;headerIcon?:ReactNode;subtitle?:string;tone?:'amber'|'emerald'}){
 const panel=useRef<HTMLElement>(null);
 useOperationalDialog(panel,onClose,{priority:200});
 if(typeof document==='undefined')return null;
 return createPortal(<div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/75 p-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))] backdrop-blur-sm sm:items-center" onClick={e=>{if(e.target===e.currentTarget)onClose();}}><section ref={panel} role="dialog" aria-modal="true" aria-label={title} className="dfl-bottom-sheet max-h-[85dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-[24px] border border-zinc-700 bg-zinc-950 p-4 shadow-2xl"><div className="mx-auto mb-4 h-1 w-9 rounded-full bg-zinc-700"/><header className="mb-4 flex items-center gap-3"><span className={`grid h-10 w-10 place-items-center rounded-xl ${tone==='emerald'?'bg-emerald-500/10 text-emerald-300':'bg-amber-500/10 text-amber-300'}`}>{headerIcon??<SlidersHorizontal size={20}/>}</span><div className="min-w-0 flex-1"><h2 className="text-lg font-black text-zinc-100">{title}</h2>{subtitle&&<p className="text-xs text-zinc-400">{subtitle}</p>}</div><button type="button" aria-label={closeLabel} className="dfl-icon-button" onClick={onClose}><X size={18}/></button></header><section aria-label={title} className="space-y-3">{preview!=null&&<div role="status" aria-live="polite" className="flex items-start gap-2 rounded-xl border border-zinc-800 bg-zinc-900/65 p-3"><ListFilter size={16} className="mt-0.5 shrink-0 text-sky-300"/><div className="min-w-0"><p className="text-xs font-bold text-zinc-100">{preview}</p><p className="mt-1 text-[11px] text-zinc-400">Prévia com o período e a pesquisa atuais. Só muda a lista ao aplicar.</p></div></div>}{children}</section></section></div>,document.body);
}
