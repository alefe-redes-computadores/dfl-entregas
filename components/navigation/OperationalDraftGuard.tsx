'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { OPERATIONAL_LEAVE_REQUEST, requestOperationalLeave } from '@/lib/native/navigation';

/** Draft changes remain in the mounted form until the operator explicitly leaves.
 * Save paths bypass this guard only after their existing confirmed write.
 */
export function useOperationalDraftGuard(fallback:string,busy:boolean,options?:{label?:string;dirty?:boolean;onDiscard?:()=>boolean;onSaveDraft?:()=>boolean}) {
  const router=useRouter();
  const [dirty,setDirty]=useState(false);
  const [open,setOpen]=useState(false);
  const proceedRef=useRef<(()=>void)|null>(null);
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
  const discard=()=>{if(busy||options?.onDiscard?.()===false)return;const proceed=proceedRef.current;proceedRef.current=null;setOpen(false);dirtyRef.current=false;setDirty(false);proceed?.();};
  const saveAndLeave=()=>{if(busy||!options?.onSaveDraft?.())return;const proceed=proceedRef.current;proceedRef.current=null;setOpen(false);dirtyRef.current=false;setDirty(false);proceed?.();};
  const dialog=open&&typeof document!=='undefined'?createPortal(
    <div className="fixed inset-0 z-[190] flex items-end justify-center bg-black/80 p-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center">
      <section role="dialog" aria-modal="true" aria-label={options?.label||"Pedido não salvo"} className="w-full max-w-md rounded-[24px] border border-amber-500/25 bg-zinc-950 p-5 shadow-2xl">
        <h2 className="font-heading text-lg font-black text-zinc-100">{busy?'Salvamento em andamento':'Sair sem salvar?'}</h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">{busy?'Aguarde a confirmação antes de sair.':'As alterações ainda não foram salvas. Se continuar editando, os dados permanecem nesta tela.'}</p>
        <div className="mt-5 grid gap-2"><button type="button" onClick={cancel} className="min-h-12 rounded-xl bg-emerald-500 text-sm font-black text-zinc-950">Continuar editando</button>{options?.onSaveDraft&&<button type="button" disabled={busy} onClick={saveAndLeave} className="min-h-12 rounded-xl border border-emerald-500/30 text-xs font-bold text-emerald-200 disabled:opacity-40">Salvar rascunho e sair</button>}<button type="button" disabled={busy} onClick={discard} className="min-h-12 rounded-xl border border-rose-500/25 text-xs font-bold text-rose-300 disabled:opacity-40">Descartar e sair</button></div>
      </section>
    </div>,document.body):null;
  return {dirty:currentDirty||busy,markDirty,requestLeave,dialog};
}
