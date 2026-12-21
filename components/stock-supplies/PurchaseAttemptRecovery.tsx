'use client';
import {useEffect,useRef,useState} from 'react';
import {AlertCircle,ArrowRight,FileCheck2,RefreshCw} from 'lucide-react';
import {doc,getDocFromServer} from 'firebase/firestore';
import {useRouter} from 'next/navigation';
import {auth,db} from '@/lib/firebase';
import {useAppStore} from '@/store/useAppStore';
import {FilterSheet} from '@/components/ui/FilterSheet';
import {archiveConfirmedPurchaseAttempt,readPurchaseAttempt,type PurchaseAttempt} from '@/lib/operation/purchase-draft-authority';
import {toast} from '@/lib/operational-toast';
import {money,SUPPLY_STATUS_LABELS} from '@/lib/stock-supply';
import type {StockSupply} from '@/types';

export function PurchaseAttemptRecovery({uid,attemptKey,draftKeys,conflictId,busy,onRecovered}:{uid:string;attemptKey:string;draftKeys:string[];conflictId:string;busy:boolean;onRecovered:()=>void}){
 const router=useRouter();
 const [attempt,setAttempt]=useState<PurchaseAttempt|null>(null);
 const [issue,setIssue]=useState('');
 const [open,setOpen]=useState(false);
 const [checking,setChecking]=useState(false);
 const [remote,setRemote]=useState<StockSupply|null>(null);
 const [ack,setAck]=useState(false);
 const lock=useRef(false);
 const sameAccount=()=>auth.currentUser?.uid===uid&&useAppStore.getState().user?.uid===uid;
 useEffect(()=>{
  try{setAttempt(readPurchaseAttempt(localStorage,attemptKey));setIssue('');}
  catch(error){setIssue(error instanceof Error?error.message:'Não foi possível ler a tentativa anterior.');}
 },[attemptKey,conflictId,busy]);
 const verify=async()=>{
  if(lock.current||busy||!sameAccount())return;
  lock.current=true;setChecking(true);setOpen(true);setAck(false);setRemote(null);setIssue('');
  try{
   const observed=readPurchaseAttempt(localStorage,attemptKey);
   if(!observed)throw Error('Não há tentativa pendente neste aparelho.');
   setAttempt(observed);
   const snap=await getDocFromServer(doc(db,'stock_supplies',observed.id));
   if(!sameAccount())return;
   if(!snap.exists()){setIssue('Nenhuma compra foi localizada no servidor com esta identidade. Continue pelo mesmo rascunho; a tentativa será reutilizada.');return;}
   setRemote({...snap.data(),id:snap.id} as StockSupply);
  }catch(error){if(sameAccount())setIssue(error instanceof Error?error.message:'Não foi possível consultar o servidor.');}
  finally{lock.current=false;setChecking(false);}
 };
 const recover=async()=>{
  if(!ack||!remote||!attempt||lock.current||busy||!sameAccount())return;
  lock.current=true;setChecking(true);
  try{
   const snap=await getDocFromServer(doc(db,'stock_supplies',attempt.id));
   if(!sameAccount())return;
   if(!snap.exists())throw Error('Compra não localizada. A tentativa e o rascunho foram preservados.');
   const current={...snap.data(),id:snap.id} as StockSupply;
   if(current.updated_at!==remote.updated_at){setRemote(current);setAck(false);throw Error('A compra mudou. Confira os dados atualizados antes de concluir a recuperação.');}
   archiveConfirmedPurchaseAttempt(localStorage,attemptKey,current.id,draftKeys,new Date().toISOString());
   onRecovered();setOpen(false);
   toast.success('Compra localizada. Rascunho anterior preservado no aparelho.');
   router.replace('/abastecimentos/detalhes?id='+encodeURIComponent(current.id));
  }catch(error){if(sameAccount())toast.error(error instanceof Error?error.message:'Não foi possível concluir a recuperação.');}
  finally{lock.current=false;setChecking(false);}
 };
 if(!attempt&&!issue&&!conflictId)return null;
 return <section className="mb-3 rounded-2xl border border-amber-500/25 bg-amber-500/[.06] p-3">
  <div className="flex gap-2"><AlertCircle size={18} className="mt-0.5 shrink-0 text-amber-300"/><div className="min-w-0 flex-1"><h2 className="text-xs font-black text-amber-100">Compra anterior a conferir</h2><p className="mt-1 text-[11px] leading-relaxed text-zinc-300">Existe uma tentativa preservada neste aparelho. Consulte o servidor antes de iniciar outra compra.</p>{issue&&!open&&<p role="alert" className="mt-2 text-[11px] text-amber-200">{issue}</p>}</div></div>
  <button type="button" disabled={busy||checking} onClick={()=>void verify()} className="mt-3 flex min-h-11 w-full items-center justify-between rounded-xl border border-amber-500/30 px-3 text-xs font-bold text-amber-200 disabled:opacity-50"><span className="flex items-center gap-2"><RefreshCw size={15}/>Conferir tentativa anterior</span><ArrowRight size={16}/></button>
  {open&&<FilterSheet title="Recuperar compra" closeLabel="Fechar recuperação" onClose={()=>{if(!lock.current)setOpen(false);}}>
   {checking&&<p role="status" className="text-xs text-zinc-300">Consultando o servidor…</p>}
   {issue&&<p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">{issue}</p>}
   {remote&&<><div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3"><h3 className="flex items-center gap-2 text-sm font-black text-emerald-200"><FileCheck2 size={17}/>Compra encontrada</h3><p className="mt-2 truncate text-xs text-zinc-200">{remote.supplier||'Fornecedor não informado'}</p><p className="mt-1 text-xs text-zinc-400">{SUPPLY_STATUS_LABELS[remote.status]||'Estado não informado'} · {remote.items?.length||0} {(remote.items?.length||0)===1?'item':'itens'}</p><p className="mt-2 text-xl font-black text-zinc-100">{money(remote.total_amount)}</p></div>
    <button type="button" disabled={checking} className="min-h-11 w-full rounded-xl border border-zinc-700 text-xs font-bold" onClick={()=>{setOpen(false);router.push('/abastecimentos/detalhes?id='+encodeURIComponent(remote.id));}}>Abrir compra sem encerrar rascunho</button>
    <label className="flex gap-3 rounded-xl border border-zinc-800 p-3 text-xs leading-relaxed text-zinc-300"><input type="checkbox" checked={ack} disabled={checking} onChange={event=>setAck(event.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-500"/>Conferi o registro. Quero encerrar esta tentativa, preservar uma cópia local do rascunho e abrir a compra existente. Nenhuma nova compra será criada.</label>
    <button type="button" disabled={!ack||checking||busy} onClick={()=>void recover()} className="min-h-11 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">Concluir recuperação</button></>}
  </FilterSheet>}
 </section>;
}
