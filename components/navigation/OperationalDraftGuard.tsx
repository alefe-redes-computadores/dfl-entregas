'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TriangleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { OPERATIONAL_LEAVE_REQUEST, requestOperationalLeave } from '@/lib/native/navigation';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';

/** Draft changes remain in the mounted form until the operator explicitly leaves.
 * Save paths bypass this guard only after their existing confirmed write.
 */
export function useOperationalDraftGuard(fallback:string,busy:boolean,options?:{label?:string;dirty?:boolean;onDiscard?:()=>boolean;onSaveDraft?:()=>boolean}) {
  const router=useRouter();
  const [dirty,setDirty]=useState(false);
  const [open,setOpen]=useState(false);
  const proceedRef=useRef<(()=>void)|null>(null);
  const dialogRef=useRef<HTMLElement>(null);
  const dirtyRef=useRef(false);
  const controlled=typeof options?.dirty==='boolean';
  const currentDirty=controlled?Boolean(options?.dirty):dirty;
  if(controlled)dirtyRef.current=currentDirty;
  useEffect(()=>{window.dispatchEvent(new Event('dfl:operation-form-state'));return()=>{window.queueMicrotask(()=>window.dispatchEvent(new Event('dfl:operation-form-state')));};},[currentDirty,busy]);
  const markDirty=()=>{dirtyRef.current=true;setDirty(true);};
  const requestLeave=(href=fallback)=>requestOperationalLeave(()=>router.replace(href));
  useEffect(()=>{
    const protect=(event:Event,proceed:()=>void)=>{
      if(!dirtyRef.current&&!busy)return;
      event.preventDefault();
      proceedRef.current=proceed;setOpen(true);
    };
    const explicit=(event:Event)=>{
      const proceed=(event as CustomEvent<{proceed?:()=>void}>).detail?.proceed;
      if(typeof proceed==='function')protect(event,proceed);
    };
    const native=(event:Event)=>protect(event,()=>router.replace(fallback));
    window.addEventListener(OPERATIONAL_LEAVE_REQUEST,explicit);
    window.addEventListener('dfl:native-back-request',native);
    return ()=>{window.removeEventListener(OPERATIONAL_LEAVE_REQUEST,explicit);window.removeEventListener('dfl:native-back-request',native);};
  },[busy,fallback,router]);
  const cancel=()=>{proceedRef.current=null;setOpen(false);};
  useOperationalDialog(dialogRef, cancel, { enabled: open, priority: 190 });
  const discard=()=>{if(busy||options?.onDiscard?.()===false)return;const proceed=proceedRef.current;proceedRef.current=null;setOpen(false);dirtyRef.current=false;setDirty(false);proceed?.();};
  const saveAndLeave=()=>{if(busy||!options?.onSaveDraft?.())return;const proceed=proceedRef.current;proceedRef.current=null;setOpen(false);dirtyRef.current=false;setDirty(false);proceed?.();};
  const dialog=open&&typeof document!=='undefined'?createPortal(
    <div className="fixed inset-0 z-[190] flex items-end justify-center bg-black/80 p-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center">
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-label={options?.label||"Pedido não salvo"} className="w-full max-w-md rounded-[28px] bg-zinc-900 p-5 shadow-2xl">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-amber-500/10 text-amber-300"><TriangleAlert size={24} aria-hidden="true" /></span>
        <h2 className="mt-4 font-heading text-lg font-black text-zinc-50">{busy?'Salvamento em andamento':'Descartar alterações?'}</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">{busy?'Aguarde a confirmação antes de sair.':'As alterações ainda não foram salvas. Você pode continuar editando ou confirmar o descarte.'}</p>
        <div className="mt-5 grid gap-2"><button type="button" onClick={cancel} className="min-h-12 rounded-2xl bg-sky-500/15 text-sm font-black text-sky-300">Continuar editando</button>{options?.onSaveDraft&&<button type="button" disabled={busy} onClick={saveAndLeave} className="min-h-12 rounded-2xl bg-emerald-500/15 text-sm font-bold text-emerald-300 disabled:opacity-40">Salvar rascunho e sair</button>}<button type="button" disabled={busy} onClick={discard} className="min-h-12 rounded-2xl bg-rose-500/10 text-sm font-bold text-rose-300 disabled:opacity-40">Descartar alterações</button></div>
      </section>
    </div>,document.body):null;
  return {dirty:currentDirty||busy,markDirty,requestLeave,dialog};
}
