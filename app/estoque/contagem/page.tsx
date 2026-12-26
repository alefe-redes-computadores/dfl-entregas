'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronDown, ClipboardCheck, Save, Search, SkipForward, X } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { PageHeader } from '@/components/layout/PageHeader';
import { TeamMemberPicker } from '@/components/team/TeamMemberPicker';
import { FilterSheet } from '@/components/ui/FilterSheet';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';
import { useAppStore } from '@/store/useAppStore';
import { purchaseDraftAccountKey } from '@/lib/operation/purchase-draft-authority';
import { stockProductCategory, stockCategoryOrder } from '@/lib/stock-categories';
import { formatStockQuantity } from '@/lib/stock-quantity';
import { reviewStockCountDraft, stockCountDraftState, reviewedStockCount,validPhysicalCount,validCountReason,STOCK_COUNT_SESSION_BASE } from '@/lib/operation/stockCountDraft';
import { filterStockCountProducts, purchasedStockIdsToday, type QuickStockFilter } from '@/lib/operation/stock-count-navigation';
import { PremiumEmptyState } from '@/components/ui/premium/PremiumEmptyState';

const SESSION_BASE = STOCK_COUNT_SESSION_BASE;
const zone = 'America/Sao_Paulo';
const dayKey = (value:string) => {
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(parsed) : '';
};
type CountSession = { reasons?:Record<string,string>; memberId?:string; values?:Record<string,string>; baseline?:Record<string,number>; reviewed?:Record<string,boolean>; category?:string; quickFilter?:QuickStockFilter; onlyPending?:boolean };
const readSession = (SESSION:string):CountSession => {
  if (typeof window === 'undefined') return {};
  try { const saved = JSON.parse(localStorage.getItem(SESSION)||sessionStorage.getItem(SESSION)||'{}'); return saved && typeof saved === 'object' ? saved : {}; } catch { return {}; }
};

export default function CountPage(){
  const uid=useAppStore(s=>s.user?.uid);
  if(!uid)return null;
  return <AccountCountPage key={uid} uid={uid}/>;
}
function AccountCountPage({uid}:{uid:string}) {
  const SESSION=purchaseDraftAccountKey(SESSION_BASE,uid);
  const completed=useRef(false);
  const router=useRouter();
  const stockProducts=useAppStore(s=>s.stockProducts);
  const supplies=useAppStore(s=>s.stockSupplies);
  const count=useAppStore(s=>s.countStockProducts);
  const products=useMemo(()=>stockProducts.filter(p=>p.active).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')),[stockProducts]);
  const [values,setValues]=useState<Record<string,string>>(()=>readSession(SESSION).values||{});
  const [baseline,setBaseline]=useState<Record<string,number>>(()=>readSession(SESSION).baseline||{});
  const [reviewed,setReviewed]=useState<Record<string,boolean>>(()=>readSession(SESSION).reviewed||{});
  const [category,setCategory]=useState(()=>readSession(SESSION).category||'todas');
  const [quickFilter,setQuickFilter]=useState<QuickStockFilter>(()=>readSession(SESSION).quickFilter||'todos');
  const [onlyPending,setOnlyPending]=useState(()=>Boolean(readSession(SESSION).onlyPending));
  const [query,setQuery]=useState(()=>{try{return typeof window==='undefined'?'':sessionStorage.getItem(`${SESSION}:query`)||'';}catch{return '';}});
  const members=useAppStore(s=>s.teamMembers);
  const [memberId,setMemberId]=useState(()=>readSession(SESSION).memberId||'');
  const member=members.find(m=>m.id===memberId&&m.active);
  const [reasons,setReasons]=useState<Record<string,string>>(()=>readSession(SESSION).reasons||{});
  const [reviewOpen,setReviewOpen]=useState(false);
  const [reviewAck,setReviewAck]=useState('');
  const [storageFailed,setStorageFailed]=useState(false);
  const [busy,setBusy]=useState(false);
  const refs=useRef<Record<string,HTMLInputElement|null>>({});
  const savingRef=useRef(false);
  const saveRef=useRef<HTMLButtonElement|null>(null);
  const [advanceNotice,setAdvanceNotice]=useState('');
  useEffect(()=>{setValues(v=>({...Object.fromEntries(products.map(p=>[p.id,String(p.current_quantity)])),...v}));},[products]);
  useEffect(()=>{setBaseline(v=>({...Object.fromEntries(products.map(p=>[p.id,p.current_quantity])),...v}));},[products]);
  useEffect(()=>{
    if(completed.current||useAppStore.getState().user?.uid!==uid)return;
    try {
      // O snapshot original continua explícito; os novos filtros pertencem à mesma sessão.
      const baseSnapshot = JSON.stringify({values,baseline});
      const fullSnapshot = {...JSON.parse(baseSnapshot),reviewed,reasons,memberId,category,quickFilter,onlyPending};
      localStorage.setItem(SESSION,JSON.stringify(fullSnapshot));
      sessionStorage.removeItem(SESSION);
      setStorageFailed(false);
      sessionStorage.setItem(`${SESSION}:query`,query);
    }
    catch { setStorageFailed(true); }
  },[values,baseline,reviewed,reasons,memberId,category,quickFilter,onlyPending,query,uid]);
  const review=useMemo(()=>reviewStockCountDraft(products,values,baseline),[products,values,baseline]);
  const {changed,conflicts,invalid}=review;
  const confirmedRows=useMemo(()=>reviewedStockCount(products,values,baseline,reviewed),[products,values,baseline,reviewed]);
  const missingReasons=changed.filter(p=>!validCountReason(reasons[p.id]));
  const reviewSignature=JSON.stringify([uid,memberId,changed.map(p=>[p.id,p.current_quantity,p.updated_at,values[p.id],baseline[p.id],reasons[p.id]]),Object.keys(confirmedRows).sort()]);
  const changedIds=useMemo(()=>new Set(changed.map(p=>p.id)),[changed]);
  const categories=useMemo(()=>[...new Set(products.map(p=>stockProductCategory(p.name,p.category)))].sort((a,b)=>stockCategoryOrder(a)-stockCategoryOrder(b)||a.localeCompare(b,'pt-BR')),[products]);
  const todayKey=dayKey(new Date().toISOString());
  const purchased=useMemo(()=>purchasedStockIdsToday(supplies,todayKey,dayKey),[supplies,todayKey]);
  const groups=useMemo(()=>filterStockCountProducts(products,{query,category,filter:quickFilter,onlyUnreviewed:onlyPending,reviewed:confirmedRows,purchasedTodayIds:purchased}),[products,query,category,quickFilter,onlyPending,confirmedRows,purchased]);
  const filtered=useMemo(()=>groups.flatMap(g=>g.items),[groups]);
  const reviewedCount=Object.keys(confirmedRows).length;
  const clearSession=()=>{
    try{localStorage.removeItem(SESSION);sessionStorage.removeItem(SESSION);sessionStorage.removeItem(`${SESSION}:query`);}catch{}
    setValues(Object.fromEntries(products.map(p=>[p.id,String(p.current_quantity)])));
    setBaseline(Object.fromEntries(products.map(p=>[p.id,p.current_quantity])));
    setReviewed({});setReasons({});setReviewAck('');setQuery('');setCategory('todas');setQuickFilter('todos');setOnlyPending(false);
    setAdvanceNotice('Sessão reiniciada.');
  };
  const focusItem=(id:string)=>{
    requestAnimationFrame(()=>{
      const el=refs.current[id];
      el?.focus();el?.scrollIntoView({behavior:'smooth',block:'center'});
    });
  };
  const advance=(currentId:string,skipCategory=false)=>{
    const currentIndex=filtered.findIndex(p=>p.id===currentId);
    if(currentIndex<0)return;
    const currentCategory=stockProductCategory(filtered[currentIndex].name,filtered[currentIndex].category);
    const next=filtered.slice(currentIndex+1).find(p=>!skipCategory||stockProductCategory(p.name,p.category)!==currentCategory);
    if(!skipCategory){
      const product=filtered[currentIndex];const draft=stockCountDraftState(product.current_quantity,values[product.id],baseline[product.id]);
      if(!draft.valid||draft.conflict){setAdvanceNotice('Revise a quantidade ou atualize a referência antes de conferir.');return;}
      setBaseline(prev=>({...prev,[currentId]:product.current_quantity}));setValues(prev=>({...prev,[currentId]:draft.display}));setReviewed(prev=>({...prev,[currentId]:true}));
    }
    if(next){setAdvanceNotice(skipCategory?`Categoria ${currentCategory} pulada; continue em ${next.name}.`:`Próximo: ${next.name}.`);focusItem(next.id);return;}
    setAdvanceNotice('Fim do filtro. Revise os dados e conclua a contagem.');
    requestAnimationFrame(()=>saveRef.current?.focus());
  };
  const focusNext=(id:string)=>advance(id);
  const save=async()=>{
    if(savingRef.current||useAppStore.getState().user?.uid!==uid)return;
    savingRef.current=true;setBusy(true);
    try{
      const latest=reviewStockCountDraft(products,values,baseline);
      if(latest.invalid.length)throw Error('Informe quantidades físicas válidas. Campo vazio não significa zero.');
      if(reviewAck!==reviewSignature||latest.changed.some(p=>!validCountReason(reasons[p.id])))throw Error('Revise e justifique as divergências antes de confirmar.');
      if(latest.conflicts.length)throw new Error(`${latest.conflicts.length} ${latest.conflicts.length===1?'saldo':'saldos'} mudou(aram) durante a contagem. Atualize a sessão e confira novamente.`);
      if(latest.changed.length>200)throw new Error('Confira até 200 produtos por vez para manter a contagem atômica.');
      if(latest.changed.length){
        await count(latest.changed.map(p=>{const draft=stockCountDraftState(p.current_quantity,values[p.id],baseline[p.id]);return {product_id:p.id,quantity:draft.quantity,expected_quantity:draft.expectedQuantity,reason:reasons[p.id].trim()}}),member?{id:member.id,name:member.name}:undefined);
      }
      completed.current=true;
      try{localStorage.removeItem(SESSION);sessionStorage.removeItem(SESSION);sessionStorage.removeItem(`${SESSION}:query`);}catch{}
      if(useAppStore.getState().user?.uid!==uid)return;
      toast.success(latest.changed.length?`${latest.changed.length} ${latest.changed.length===1?'saldo confirmado':'saldos confirmados'} no servidor.`:'Conferência concluída sem movimentações fictícias.');
      router.replace('/estoque');
    }catch(e){toast.error(e instanceof Error?e.message:'Não foi possível salvar a contagem.');}
    finally{savingRef.current=false;setBusy(false);}
  };
  return <div className="pb-32">
    <PageHeader title="Fechamento de estoque" subtitle="Conferência física · contagem e divergências" to="/estoque"/>
    <section className="sticky top-2 z-20 mb-3 rounded-2xl border border-sky-500/20 bg-zinc-950/95 p-3 shadow-xl backdrop-blur">
      <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-500/10 text-sky-400"><ClipboardCheck size={19}/></span><div className="min-w-0 flex-1"><p className="text-sm font-black text-zinc-100">{reviewedCount}/{products.length} revisados · {changed.length} alterações</p><p className="text-[10px] text-zinc-500">Somente saldos alterados serão gravados. Internet exigida para confirmar.</p></div><button type="button" onClick={clearSession} disabled={busy} className="grid h-10 w-10 place-items-center rounded-xl border border-zinc-800 text-zinc-500 disabled:opacity-40" aria-label="Limpar sessão"><X size={16}/></button></div>
      <div role="progressbar" aria-label="Produtos conferidos" aria-valuemin={0} aria-valuemax={products.length||1} aria-valuenow={reviewedCount} className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-800"><div className="h-full rounded-full bg-sky-400" style={{width:(products.length?reviewedCount/products.length*100:0)+'%'}}/></div>
      {storageFailed&&<p role="alert" className="mt-2 text-xs text-amber-200">Não foi possível guardar o rascunho neste aparelho. Mantenha a tela aberta.</p>}
      {!!advanceNotice&&<p role="status" className="mt-2 text-[10px] text-sky-300">{advanceNotice}</p>}
    </section>
    {conflicts.length>0&&<section role="alert" className="mb-3 rounded-2xl border border-amber-500/30 bg-amber-500/[.08] p-3 text-xs text-amber-200">{conflicts.length} {conflicts.length===1?'produto foi alterado':'produtos foram alterados'} por outra operação. Nenhum ajuste será salvo até revisar a sessão.</section>}
    <div className="mb-3"><p className="mb-2 text-xs font-bold text-zinc-400">Responsável <span className="font-normal text-zinc-600">(opcional)</span></p><TeamMemberPicker value={member?.id} onChange={value=>setMemberId(value?.id||'')}/></div>
    <div className="relative mb-2"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600" size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} inputMode="search" enterKeyHint="next" placeholder="Buscar por produto ou categoria" className="h-12 w-full rounded-2xl border border-zinc-800 bg-zinc-900 pl-12 pr-4 text-zinc-100 outline-none focus:border-sky-500"/></div>
    <div className="mb-2 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
      <div className="min-w-0"><PremiumChoicePicker label="Categoria da contagem" value={category} onChange={setCategory} options={[{value:'todas',label:'Todas categorias'},...categories.map(c=>({value:c,label:c}))]} /></div>
      <div className="min-w-0"><PremiumChoicePicker label="Filtro de saldo" value={quickFilter} onChange={value=>setQuickFilter(value as QuickStockFilter)} options={[{value:'todos',label:'Todos os saldos'},{value:'zerados',label:'Zerados'},{value:'minimo',label:'No mínimo'},{value:'alto',label:'Estoque alto'},{value:'compra_hoje',label:'Em compras de hoje'}]} /></div>
    </div>
    <div className="mb-3 flex items-center justify-between gap-2"><span role="status" className="text-[10px] text-zinc-500">{filtered.length} {filtered.length===1?'produto':'produtos'} no filtro</span><button type="button" aria-pressed={onlyPending} onClick={()=>setOnlyPending(p=>!p)} className={`min-h-10 rounded-xl border px-3 text-[10px] font-black ${onlyPending?'border-sky-500/40 bg-sky-500/10 text-sky-300':'border-zinc-800 text-zinc-400'}`}>{onlyPending?'Só não conferidos':'Mostrar não conferidos'}</button></div>
    <div className="space-y-3">{groups.map(group=><section key={group.category} aria-label={`Contagem: ${group.category}`} className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/35">
      <div className="flex items-center justify-between gap-2 bg-zinc-900/75 p-3"><div className="min-w-0"><h2 className="truncate text-xs font-black text-zinc-100">{group.category}</h2><p className="mt-1 text-[10px] text-zinc-500">{group.items.length} {group.items.length===1?'item':'itens'} neste filtro</p></div><button type="button" disabled={busy} onClick={()=>advance(group.items[0].id,true)} className="flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-sky-500/20 px-3 text-[10px] font-bold text-sky-300"><SkipForward size={14}/> Pular categoria</button></div>
      {group.items.map((p,index)=>{const changedNow=changedIds.has(p.id);const isReviewed=confirmedRows[p.id]===true;const draft=stockCountDraftState(p.current_quantity,values[p.id],baseline[p.id]);const difference=Number((draft.quantity-p.current_quantity).toFixed(4));return <div key={p.id} className={`flex flex-wrap items-center gap-2 border-t border-zinc-800/60 p-3 ${changedNow?'bg-sky-500/[.045]':''}`}><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[10px] font-black ${isReviewed?'bg-emerald-500/15 text-emerald-300':'bg-zinc-950 text-zinc-600'}`}>{isReviewed?<Check size={15}/>:index+1}</span><label className="min-w-[7.5rem] flex-1"><b className="line-clamp-2 break-words text-xs text-zinc-200">{p.name}</b><small className="text-[10px] text-zinc-500">Saldo {formatStockQuantity(p.current_quantity,p.unit)}</small></label><input ref={el=>{refs.current[p.id]=el}} aria-label={`Saldo conferido de ${p.name}`} inputMode="decimal" value={stockCountDraftState(p.current_quantity,values[p.id],baseline[p.id]).display} aria-invalid={!draft.valid} onFocus={e=>{const draft=stockCountDraftState(p.current_quantity,values[p.id],baseline[p.id]);if(!draft.touched){setBaseline(v=>({...v,[p.id]:p.current_quantity}));setValues(v=>({...v,[p.id]:String(p.current_quantity)}));}e.currentTarget.select();}} onChange={e=>{setValues(v=>({...v,[p.id]:e.target.value.slice(0,24)}));setReviewed(v=>({...v,[p.id]:false}));setReasons(v=>({...v,[p.id]:''}));}} onBlur={e=>{if(validPhysicalCount(e.target.value))setValues(v=>({...v,[p.id]:e.target.value.trim()}));}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();focusNext(p.id);}}} className="h-11 w-[88px] rounded-xl border border-zinc-700 bg-zinc-950 px-2 text-right text-sm font-black text-zinc-100 outline-none focus:border-sky-500"/><button type="button" disabled={busy} aria-label={`Conferir ${p.name} e próximo`} onClick={()=>advance(p.id)} className="grid h-11 w-9 shrink-0 place-items-center rounded-xl border border-emerald-500/20 text-emerald-300"><Check size={17}/></button><div className="ml-10 flex w-full flex-wrap items-center justify-between gap-2 text-[11px]"><span className={draft.valid?(difference===0?'text-emerald-300':'text-amber-300'):'text-red-300'}>{draft.valid?'Diferença: '+(difference>0?'+':difference<0?'−':'')+formatStockQuantity(Math.abs(difference),p.unit):'Quantidade inválida · informe zero explicitamente se for o caso'}</span>{draft.conflict&&<button type="button" disabled={busy} className="min-h-10 rounded-lg border border-amber-500/30 px-2 text-amber-200" onClick={()=>{setBaseline(v=>({...v,[p.id]:p.current_quantity}));setReviewed(v=>({...v,[p.id]:false}));setReasons(v=>({...v,[p.id]:''}));}}>Atualizar referência e reconferir</button>}</div></div>;})}
    </section>)}</div>
    {!groups.length&&<PremiumEmptyState compact role="status" title="Nenhum produto neste filtro. Remova filtros ou selecione outra categoria."/>}
    <div className="fixed inset-x-0 bottom-[82px] z-40 mx-auto w-[calc(100%-24px)] max-w-md rounded-2xl border border-zinc-800 bg-zinc-950/95 p-2 shadow-2xl backdrop-blur"><button ref={saveRef} type="button" onClick={()=>{setReviewAck('');setReviewOpen(true);}} disabled={busy||conflicts.length>0||invalid.length>0||(!changed.length&&!reviewedCount)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3.5 font-black text-zinc-950 disabled:opacity-40"><Save size={18}/>{busy?'Salvando...':'Revisar fechamento'+(changed.length?' · '+changed.length+' '+(changed.length===1?'divergência':'divergências'):'')}</button></div>
    {reviewOpen&&<FilterSheet title="Revisar fechamento" closeLabel="Voltar à contagem" onClose={()=>{if(!savingRef.current)setReviewOpen(false);}}><p className="text-xs text-zinc-300">{reviewedCount} {reviewedCount===1?'produto conferido':'produtos conferidos'} individualmente · {changed.length} {changed.length===1?'divergência':'divergências'}. Produtos não conferidos não serão declarados contados. Nenhuma venda, perda ou consumo será inferido.</p>{changed.map(p=>{const draft=stockCountDraftState(p.current_quantity,values[p.id],baseline[p.id]);return <article key={p.id} className="space-y-2 rounded-xl border border-amber-500/20 bg-zinc-900/60 p-3"><p className="text-xs font-bold text-zinc-100">{p.name}</p><p className="text-xs text-amber-200">{formatStockQuantity(p.current_quantity,p.unit)} → {formatStockQuantity(draft.quantity,p.unit)}</p><label className="block text-[11px] text-zinc-400">Justificativa da divergência<input aria-label={'Justificativa de '+p.name} maxLength={180} value={reasons[p.id]||''} onChange={e=>setReasons(v=>({...v,[p.id]:e.target.value}))} disabled={busy} className="mt-1 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100" placeholder="Motivo observado na conferência"/></label></article>;})}{missingReasons.length>0&&<p role="status" className="text-xs text-amber-300">{missingReasons.length} {missingReasons.length===1?'divergência precisa':'divergências precisam'} de justificativa.</p>}<label className="flex gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300"><input type="checkbox" className="h-5 w-5 shrink-0 accent-sky-500" checked={reviewAck===reviewSignature} disabled={busy||missingReasons.length>0||conflicts.length>0||invalid.length>0} onChange={e=>setReviewAck(e.target.checked?reviewSignature:'')}/>Conferi fisicamente os saldos alterados e as justificativas. Somente as divergências confirmadas serão lançadas.</label><button type="button" disabled={busy||reviewAck!==reviewSignature||missingReasons.length>0||conflicts.length>0||invalid.length>0} onClick={()=>void save()} className="min-h-12 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">{busy?'Aguardando servidor…':'Confirmar fechamento físico'}</button></FilterSheet>}
  </div>;
}
