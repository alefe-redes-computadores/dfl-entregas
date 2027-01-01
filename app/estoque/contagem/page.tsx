'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, ChevronDown, MoreVertical, Pencil, Search, ShieldCheck, Zap } from 'lucide-react';
import { StockBarcodeFinder } from '@/components/stock/StockBarcodeFinder';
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
  const [editing,setEditing]=useState<{id:string;text:string}|null>(null);
  const [menuOpen,setMenuOpen]=useState(false);
  const [showCorrect,setShowCorrect]=useState(false);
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
  const reviewSignature=JSON.stringify([uid,memberId,changed.map(p=>[p.id,p.current_quantity,p.updated_at,values[p.id],baseline[p.id]]),Object.keys(confirmedRows).sort()]);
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
      // Saldo negativo nunca é confirmado sem digitar o que há na prateleira.
      if(draft.quantity>=0){setBaseline(prev=>({...prev,[currentId]:product.current_quantity}));setValues(prev=>({...prev,[currentId]:draft.display}));setReviewed(prev=>({...prev,[currentId]:true}));}
    }
    if(next){setAdvanceNotice(skipCategory?`Categoria ${currentCategory} pulada; continue em ${next.name}.`:`Próximo: ${next.name}.`);focusItem(next.id);return;}
    setAdvanceNotice('Fim do filtro. Revise os dados e conclua a contagem.');
    requestAnimationFrame(()=>saveRef.current?.focus());
  };
  // Enter num campo vazio só passa adiante: não conferido nunca vira conferido.
  const focusNext=(id:string)=>{
    const product=products.find(p=>p.id===id);if(!product)return;
    if(reviewed[id]||stockCountDraftState(product.current_quantity,values[id],baseline[id]).touched){advance(id);return;}
    const next=filtered[filtered.findIndex(p=>p.id===id)+1];if(next)focusItem(next.id);else requestAnimationFrame(()=>saveRef.current?.focus());
  };
  const restoreBlank=(id:string,current:number)=>{setValues(v=>({...v,[id]:String(current)}));setBaseline(v=>({...v,[id]:current}));setReviewed(v=>({...v,[id]:false}));setReasons(v=>({...v,[id]:''}));};
  const correct=products.filter(p=>confirmedRows[p.id]&&!changedIds.has(p.id));
  const pendingCount=Math.max(0,products.length-reviewedCount);
  const shortage=[...changed].map(p=>({p,delta:stockCountDraftState(p.current_quantity,values[p.id],baseline[p.id]).quantity-p.current_quantity})).filter(x=>x.delta<0).sort((a,b)=>a.delta/(a.p.current_quantity||1)-b.delta/(b.p.current_quantity||1))[0];
  const insight=!changed.length?'Nenhuma diferença entre o que você contou e o saldo registrado.':`Encontrei ${changed.length} ${changed.length===1?'diferença':'diferenças'} no estoque.${shortage?` Confira principalmente ${shortage.p.name}, que está abaixo do saldo registrado.`:' Os saldos contados estão acima do registrado.'}`;
  const activeFilters=[category!=='todas'?category:'',quickFilter!=='todos'?{zerados:'Zerados',minimo:'No mínimo',alto:'Estoque alto',compra_hoje:'Em compras de hoje'}[quickFilter]:''].filter(Boolean);
  const openReview=()=>{setReviewAck(reviewSignature);setShowCorrect(false);setReviewOpen(true);};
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
  return <div className="pb-36">
    <PageHeader title="Conferência" subtitle="Estoque · Hoje" to="/estoque" globalSearch={false} action={<button type="button" aria-label="Opções da conferência" onClick={()=>setMenuOpen(true)} className="grid h-11 w-11 place-items-center rounded-xl text-zinc-300"><MoreVertical size={20}/></button>}/>
    <section aria-label="Progresso da conferência" className="mb-3 rounded-2xl bg-zinc-900/70 p-4">
      <p className="flex items-baseline justify-between gap-3"><span className="text-2xl font-bold tabular-nums text-emerald-300">{reviewedCount} de {products.length}</span><span className="text-xs text-zinc-400">{reviewedCount===1?'Conferido':'Conferidos'}</span></p>
      <div role="progressbar" aria-label="Produtos conferidos" aria-valuemin={0} aria-valuemax={products.length||1} aria-valuenow={reviewedCount} className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-800"><div className="h-full rounded-full bg-emerald-400" style={{width:(products.length?reviewedCount/products.length*100:0)+'%'}}/></div>
      <p className="mt-2 flex justify-between gap-3 text-xs text-zinc-400"><span>{pendingCount} {pendingCount===1?'pendente':'pendentes'}</span><span>{changed.length} {changed.length===1?'divergência':'divergências'}</span></p>
      {storageFailed&&<p role="alert" className="mt-2 text-xs text-amber-200">Não foi possível guardar o rascunho neste aparelho. Mantenha a tela aberta.</p>}
    </section>
    {conflicts.length>0&&<section role="alert" className="mb-3 rounded-2xl bg-amber-500/[.1] p-3 text-xs text-amber-200">{conflicts.length} {conflicts.length===1?'produto foi alterado':'produtos foram alterados'} por outra operação. Nenhum ajuste será salvo até reconferir.</section>}
    <div className="mb-2 flex items-center gap-2"><div className="relative min-w-0 flex-1"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} inputMode="search" enterKeyHint="search" aria-label="Buscar produto" placeholder="Buscar produto" className="h-12 w-full rounded-2xl border-0 bg-zinc-900/70 pl-11 pr-4 text-sm text-zinc-100 outline-none focus:ring-1 focus:ring-emerald-500"/></div><StockBarcodeFinder compact products={products} onSelect={product=>{setQuery(product.name);setOnlyPending(false);setCategory('todas');setQuickFilter('todos');focusItem(product.id);}}/></div>
    <div role="group" aria-label="Situação da conferência" className="mb-3 flex flex-wrap items-center gap-2">
      <button type="button" aria-pressed={!onlyPending} onClick={()=>setOnlyPending(false)} className={`min-h-11 rounded-full px-5 text-xs font-bold ${!onlyPending?'bg-zinc-800 text-zinc-100':'text-zinc-400'}`}>Todos</button>
      <button type="button" aria-pressed={onlyPending} onClick={()=>setOnlyPending(true)} className={`min-h-11 rounded-full px-5 text-xs font-bold ${onlyPending?'bg-zinc-800 text-zinc-100':'text-zinc-400'}`}>Pendentes</button>
      {activeFilters.length>0&&<button type="button" onClick={()=>{setCategory('todas');setQuickFilter('todos');}} className="min-h-11 text-xs font-semibold text-sky-300">{activeFilters.join(' · ')} · limpar</button>}
    </div>
    {!!advanceNotice&&<p role="status" className="mb-2 text-xs text-emerald-300">{advanceNotice}</p>}
    <p className="flex justify-between border-b border-white/[.07] px-1 pb-2 text-xs text-zinc-500"><span>Produto / estoque atual</span><span>Contagem</span></p>
    {groups.map(group=><section key={group.category} aria-label={`Contagem: ${group.category}`}>
      {groups.length>1&&<div className="flex items-center justify-between gap-2 pt-3"><h2 className="min-w-0 truncate text-xs font-bold text-zinc-400">{group.category}</h2><button type="button" disabled={busy} aria-label={`Pular categoria ${group.category}`} onClick={()=>advance(group.items[0].id,true)} className="min-h-11 shrink-0 text-xs font-semibold text-zinc-500">Pular categoria</button></div>}
      <ul className="divide-y divide-white/[.07]">{group.items.map(p=>{const isReviewed=confirmedRows[p.id]===true;const draft=stockCountDraftState(p.current_quantity,values[p.id],baseline[p.id]);const difference=Number((draft.quantity-p.current_quantity).toFixed(4));const shown=reviewed[p.id]||draft.touched?stockCountDraftState(p.current_quantity,values[p.id],baseline[p.id]).display:'';const value=editing?.id===p.id?editing.text:shown;const invalidNow=value!==''&&!draft.valid;return <li key={p.id} className="py-2">
        <div className="flex items-center gap-2">
          <button type="button" disabled={busy} aria-label={`Conferir ${p.name} e próximo`} aria-pressed={isReviewed} onClick={()=>advance(p.id)} className="grid h-11 w-9 shrink-0 place-items-center">{isReviewed?<span className="grid h-5 w-5 place-items-center rounded-full border border-emerald-400 text-emerald-300"><Check size={12}/></span>:<span className="h-5 w-5 rounded-full bg-zinc-700"/>}</button>
          <p className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold leading-snug text-zinc-100">{p.name}</span><span className="block text-xs text-zinc-500">Atual: {formatStockQuantity(p.current_quantity,p.unit)}</span></p>
          <input ref={el=>{refs.current[p.id]=el}} aria-label={`Saldo conferido de ${p.name}`} inputMode="decimal" enterKeyHint="next" placeholder="–" value={value} aria-invalid={invalidNow}
            onFocus={e=>{if(!draft.touched){setBaseline(v=>({...v,[p.id]:p.current_quantity}));setValues(v=>({...v,[p.id]:String(p.current_quantity)}));}setEditing({id:p.id,text:shown});e.currentTarget.select();}}
            onChange={e=>{const text=e.target.value.slice(0,24);setEditing({id:p.id,text});setValues(v=>({...v,[p.id]:text}));setReviewed(v=>({...v,[p.id]:validPhysicalCount(text)}));setReasons(v=>({...v,[p.id]:''}));}}
            onBlur={e=>{const text=e.target.value.trim();setEditing(null);if(!text)restoreBlank(p.id,p.current_quantity);else if(validPhysicalCount(text))setValues(v=>({...v,[p.id]:text}));}}
            onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();focusNext(p.id);}}}
            className={`h-11 w-24 shrink-0 rounded-full border bg-transparent px-4 text-sm font-bold tabular-nums text-zinc-100 outline-none focus:border-emerald-400 ${invalidNow?'border-red-500':'border-zinc-700'}`}/>
          <span className="w-7 shrink-0 truncate text-xs text-zinc-500">{p.unit}</span>
        </div>
        {(invalidNow||(draft.valid&&difference!==0)||draft.conflict)&&<div className="ml-11 flex flex-wrap items-center justify-between gap-2 text-xs">{invalidNow?<span className="text-red-300">Quantidade inválida</span>:difference!==0?<span className="text-amber-300">Diferença: {difference>0?'+':'−'}{formatStockQuantity(Math.abs(difference),p.unit)}</span>:<span/>}{draft.conflict&&<button type="button" disabled={busy} className="min-h-11 font-bold text-amber-200" onClick={()=>restoreBlank(p.id,p.current_quantity)}>Atualizar referência e reconferir</button>}</div>}
      </li>;})}</ul>
    </section>)}
    {!groups.length&&<PremiumEmptyState compact role="status" title={onlyPending&&pendingCount===0?'Tudo conferido.':'Nenhum produto neste filtro.'}/>}
    <p className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-500/[.07] p-3 text-xs text-emerald-100/80"><ShieldCheck size={16} className="shrink-0 text-emerald-300"/>O estoque só será atualizado após sua confirmação.</p>
    <div className="fixed inset-x-0 bottom-[82px] z-40 mx-auto w-[calc(100%-24px)] max-w-md bg-zinc-950/95 pt-1 backdrop-blur"><button ref={saveRef} type="button" onClick={openReview} disabled={busy||conflicts.length>0||invalid.length>0||(!changed.length&&!reviewedCount)} className="min-h-12 w-full rounded-2xl bg-emerald-500 px-4 text-sm font-bold text-zinc-950 disabled:opacity-40">Revisar conferência</button></div>
    {menuOpen&&<FilterSheet title="Opções da conferência" closeLabel="Fechar opções" onClose={()=>setMenuOpen(false)}>
      <PremiumChoicePicker label="Categoria da contagem" value={category} onChange={setCategory} options={[{value:'todas',label:'Todas categorias'},...categories.map(c=>({value:c,label:c}))]} />
      <PremiumChoicePicker label="Filtro de saldo" value={quickFilter} onChange={value=>setQuickFilter(value as QuickStockFilter)} options={[{value:'todos',label:'Todos os saldos'},{value:'zerados',label:'Zerados'},{value:'minimo',label:'No mínimo'},{value:'alto',label:'Estoque alto'},{value:'compra_hoje',label:'Em compras de hoje'}]} />
      <p className="text-xs font-bold text-zinc-400">Responsável <span className="font-normal text-zinc-500">(opcional)</span></p><TeamMemberPicker value={member?.id} onChange={value=>setMemberId(value?.id||'')}/>
      <button type="button" disabled={busy} onClick={()=>{clearSession();setMenuOpen(false);}} className="min-h-11 w-full text-xs font-bold text-red-300">Recomeçar a conferência</button>
    </FilterSheet>}
    {reviewOpen&&<FilterSheet title="Revisar conferência" closeLabel="Voltar à contagem" onClose={()=>{if(!savingRef.current)setReviewOpen(false);}}>
      <dl className="grid grid-cols-3 gap-2 rounded-2xl bg-zinc-900/70 p-4">{([[reviewedCount,'Conferidos','text-zinc-100'],[correct.length,'Corretos','text-emerald-300'],[changed.length,changed.length===1?'Divergência':'Divergências','text-amber-300']] as const).map(([n,label,tone])=><div key={label}><dd className={`text-xl font-bold tabular-nums ${tone}`}>{n}</dd><dt className="text-xs text-zinc-500">{label}</dt></div>)}</dl>
      <p className="flex gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-300"><Zap size={18}/></span><span className="min-w-0 text-sm text-zinc-200"><span className="block text-xs font-semibold text-emerald-300">Ligeiro</span>{insight}</span></p>
      <ul className="divide-y divide-white/[.07]">{changed.map(p=>{const draft=stockCountDraftState(p.current_quantity,values[p.id],baseline[p.id]);const delta=Number((draft.quantity-p.current_quantity).toFixed(4));return <li key={p.id} className="py-3">
        <p className="flex items-start justify-between gap-3"><span className="min-w-0 break-words text-sm font-bold text-zinc-100">{p.name}</span><span className={`shrink-0 text-sm font-bold tabular-nums ${delta<0?'text-amber-300':'text-emerald-300'}`}>{delta>0?'+':'−'}{formatStockQuantity(Math.abs(delta),p.unit)}</span></p>
        <p className="flex items-center justify-between gap-3 text-xs text-zinc-400"><span className="flex items-center gap-2">{formatStockQuantity(p.current_quantity,p.unit)}<ArrowRight size={14}/><b className="text-zinc-100">{formatStockQuantity(draft.quantity,p.unit)}</b></span><button type="button" disabled={busy} aria-label={`Corrigir ${p.name}`} onClick={()=>{setReviewOpen(false);setQuery('');setCategory('todas');setQuickFilter('todos');setOnlyPending(false);focusItem(p.id);}} className="grid h-11 w-11 place-items-center text-zinc-400"><Pencil size={16}/></button></p>
        <input aria-label={'Justificativa de '+p.name} maxLength={180} value={reasons[p.id]||''} onChange={e=>setReasons(v=>({...v,[p.id]:e.target.value}))} disabled={busy} className="min-h-11 w-full rounded-2xl border border-zinc-800 bg-zinc-900/60 px-4 text-sm text-zinc-100 outline-none focus:border-emerald-400" placeholder="Motivo da diferença (obrigatório)"/>
      </li>;})}</ul>
      {correct.length>0&&<div><button type="button" aria-expanded={showCorrect} onClick={()=>setShowCorrect(v=>!v)} className="flex min-h-11 w-full items-center gap-2 text-left text-xs text-zinc-300"><Check size={16} className="text-emerald-300"/><span className="flex-1">{correct.length} {correct.length===1?'produto sem divergência':'produtos sem divergências'}</span><ChevronDown size={16} className={showCorrect?'rotate-180':''}/></button>{showCorrect&&<ul className="space-y-1 pl-6 text-xs text-zinc-500">{correct.map(p=><li key={p.id} className="flex justify-between gap-3"><span className="min-w-0 break-words">{p.name}</span><span className="shrink-0">{formatStockQuantity(p.current_quantity,p.unit)}</span></li>)}</ul>}</div>}
      {reviewAck!==reviewSignature&&<div role="alert" className="text-xs text-amber-300">Os saldos mudaram enquanto você revisava. <button type="button" onClick={openReview} className="min-h-11 font-bold underline">Atualizar revisão</button></div>}
      {missingReasons.length>0&&<p role="status" className="text-xs text-amber-300">{missingReasons.length} {missingReasons.length===1?'divergência precisa':'divergências precisam'} de motivo.</p>}
      <button type="button" disabled={busy||reviewAck!==reviewSignature||missingReasons.length>0||conflicts.length>0||invalid.length>0} onClick={()=>void save()} className="min-h-12 w-full rounded-2xl bg-emerald-500 text-sm font-bold text-zinc-950 disabled:opacity-40">{busy?'Aguardando servidor…':changed.length?'Confirmar ajustes de estoque':'Concluir conferência'}</button>
      <p className="text-center text-xs text-zinc-500">{changed.length?'As alterações serão registradas no histórico.':'Nenhum saldo será alterado.'}{pendingCount>0?' Produtos não conferidos não serão declarados contados.':''}</p>
    </FilterSheet>}
  </div>;
}
