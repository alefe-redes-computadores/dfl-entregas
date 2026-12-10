'use client';
import {useEffect,useState} from 'react';
import {ClipboardCheck,ChevronRight} from 'lucide-react';
import {useAppStore} from '@/store/useAppStore';
import {purchaseDraftAccountKey} from '@/lib/operation/purchase-draft-authority';
import {reviewedStockCount,reviewStockCountDraft,STOCK_COUNT_SESSION_BASE} from '@/lib/operation/stockCountDraft';
import type {StockProduct} from '@/types';
export function StockCountResume({products,onOpen}:{products:StockProduct[];onOpen:()=>void}){
 const uid=useAppStore(s=>s.user?.uid);
 const [progress,setProgress]=useState<{uid:string;count:number;draft:boolean}|null>(null);
 useEffect(()=>{
  if(!uid){setProgress(null);return;}
  try{
   const key=purchaseDraftAccountKey(STOCK_COUNT_SESSION_BASE,uid);
   const raw=localStorage.getItem(key)||sessionStorage.getItem(key);
   const parsed=raw?JSON.parse(raw):{};
   const count=Object.keys(reviewedStockCount(products,parsed?.values||{},parsed?.baseline||{},parsed?.reviewed||{})).length;
   const review=reviewStockCountDraft(products,parsed?.values||{},parsed?.baseline||{});
   setProgress({uid,count,draft:Boolean(raw&&(count>0||review.changed.length||review.conflicts.length||review.invalid.length))});
  }catch{setProgress(null);}
 },[uid,products]);
 const state=progress?.uid===uid?progress:null;
 return <section aria-label="Fechamento de estoque" className="rounded-2xl border border-sky-500/20 bg-zinc-900/45 p-3">
 <button type="button" onClick={onOpen} className="flex min-h-11 w-full items-center gap-3 text-left"><ClipboardCheck size={19} className="shrink-0 text-sky-300"/><span className="min-w-0 flex-1"><strong className="block text-xs text-zinc-100">Fechamento de estoque</strong><span className="mt-1 block text-[11px] text-zinc-400">{state?.draft?state.count+' de '+products.length+' produtos conferidos · neste aparelho':'Conferência física dos saldos'}</span></span><ChevronRight size={16} className="text-zinc-500"/></button>
 {state?.draft&&<div role="progressbar" aria-label="Progresso da contagem local" aria-valuemin={0} aria-valuemax={products.length||1} aria-valuenow={state.count} className="my-2 h-1.5 rounded-full bg-zinc-800"><div className="h-full rounded-full bg-sky-400" style={{width:(products.length?state.count/products.length*100:0)+'%'}}/></div>}
 <button type="button" onClick={onOpen} className="mt-2 min-h-11 w-full rounded-xl border border-sky-500/25 bg-sky-500/10 text-xs font-bold text-sky-200">{state?.draft?'Continuar conferência':'Iniciar conferência'}</button></section>;
}
