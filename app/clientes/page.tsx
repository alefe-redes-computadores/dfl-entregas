// app/clientes/page.tsx
'use client';
import {OperationEmptyState} from '@/components/operation/OperationEmptyState';
import {useFilterDraft} from '@/hooks/useFilterDraft';
import {FilterSheet,FilterTrigger} from '@/components/ui/FilterSheet';
import {identityDisplayName} from '@/lib/customer-identity-360';
import {CreateAction} from '@/components/layout/CreateAction';
import { PageHeader } from '@/components/layout/PageHeader';
import { operationalBackTarget, withCurrentOperationalReturnTo } from '@/lib/native/navigation';

import { ProfileAvatar } from '@/components/customers/ProfileAvatar';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Crown, GitMerge, MapPin, MessageCircle, PackageOpen, Search, ShoppingBag, Smartphone, Store, Trophy, UserRound } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { buildCustomerStatsIndex, isOperationalCustomer, normalizeCustomerName } from '@/lib/customer-analytics';
import { customerDuplicateCandidates } from '@/lib/customer-duplicates';
import { customerDuplicateGroups, customerUnverifiedNameGroups } from '@/lib/customer-duplicate-groups';
import { customerPhoneMatches, customerSearchBlob, customerPhones, customerAddresses } from '@/lib/customer-contact-book';
import { OPERATION_BATCH, OPERATION_FIRST_BATCH, nextProgressiveCount, progressiveCount } from '@/lib/operation/progressiveWindow';

type Filter = 'todos'|'ifood'|'food99'|'keeta'|'loja'|'com-pedidos'|'sem-pedidos';
const money=(value:number)=>value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const phoneMask=(value?:string)=>{const digits=(value||'').replace(/\D/g,'');return digits.length===11?`(${digits.slice(0,2)}) ${digits.slice(2,7)}-${digits.slice(7)}`:value||'';};

export default function CustomersPage(){
  const router=useRouter();
  const customers=useAppStore(state=>state.customers);
  const deliveries=useAppStore(state=>state.deliveries);
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<Filter>('todos');
  const filterDraft=useFilterDraft({filter});
  const filterSheetOpen=filterDraft.open;
  const [showInternals,setShowInternals]=useState(false);
  const [visibleLimit,setVisibleLimit]=useState(OPERATION_FIRST_BATCH);
  const [compactCards,setCompactCards]=useState(true);
  const [viewRestored,setViewRestored]=useState(false);
  useEffect(()=>{
    try {
      const raw=window.sessionStorage.getItem('dfl:r78:clientes:filters');
      if(raw){const v=JSON.parse(raw) as {query?:unknown;filter?:unknown;limit?:unknown;compact?:unknown};
        if(typeof v.query==='string')setQuery(v.query.slice(0,120));
        if(['todos','com-pedidos','sem-pedidos','ifood','food99','keeta','loja'].includes(String(v.filter)))setFilter(v.filter as Filter);
        if(typeof v.limit==='number'&&v.limit>=OPERATION_FIRST_BATCH&&v.limit<=500)setVisibleLimit(v.limit);
        if(typeof v.compact==='boolean')setCompactCards(v.compact);
      }
    }catch{/* preferencias visuais opcionais */}
    setViewRestored(true);
  },[]);
  useEffect(()=>{
    if(!viewRestored)return;
    try{window.sessionStorage.setItem('dfl:r78:clientes:filters',JSON.stringify({query,filter,limit:visibleLimit,compact:compactCards}));}catch{}
  },[viewRestored,query,filter,visibleLimit,compactCards]);

  const customerStats = useMemo(() => buildCustomerStatsIndex(customers, deliveries), [customers, deliveries]);
  const items=useMemo(()=>customers.map(customer=>({customer,stats:customerStats.get(customer.id)!})),[customers,customerStats]);
  const ranked=useMemo(()=>[...items].filter(item=>item.stats.orderCount>0&&!isOperationalCustomer(item.customer)&&item.customer.exclude_from_rankings!==true&&item.customer.exclude_from_analytics!==true).sort((a,b)=>b.stats.orderCount-a.stats.orderCount||b.stats.totalValue-a.stats.totalValue),[items]);
  const selectCustomers=useCallback((filter:Filter)=>{
    const term=normalizeCustomerName(query);
    const searchedDigits=query.replace(/\D/g,'');
    return items.filter(({customer,stats})=>{
    const haystack=customerSearchBlob(customer);
    const matchesExtraPhone=customerPhoneMatches(customer,query);
    const origin=customer.origin||'ifood';
    const matchesText=!term||haystack.includes(term);
    const matchesPhone=Boolean(searchedDigits&&matchesExtraPhone);
    return (showInternals || !isOperationalCustomer(customer)) && (matchesText||matchesPhone)&&(filter==='todos'||filter===origin||(filter==='com-pedidos'&&stats.orderCount>0)||(filter==='sem-pedidos'&&stats.orderCount===0));
  });
  },[items,query,showInternals]);
  const filtered=useMemo(()=>selectCustomers(filter).sort((a,b)=>a.customer.name.localeCompare(b.customer.name,'pt-BR')),[selectCustomers,filter]);
  const draftPreview=useMemo(()=>!filterDraft.open?null:filterDraft.dirty?selectCustomers(filterDraft.value.filter).length:filtered.length,[filterDraft.open,filterDraft.dirty,filterDraft.value.filter,selectCustomers,filtered.length]);
  const renderedCustomers=useMemo(()=>filtered.slice(0,progressiveCount(filtered.length,visibleLimit)),[filtered,visibleLimit]);
  const maxOrders=ranked[0]?.stats.orderCount||1;
  const duplicateCount=useMemo(()=>{const pairs=customerDuplicateCandidates(customers,deliveries);return customerDuplicateGroups(pairs).length+customerUnverifiedNameGroups(customers,pairs).length;},[customers,deliveries]);

  return <div className="dfl-page">
    <PageHeader title="Clientes" action={<CreateAction label="Novo cliente" href="/clientes/novo" tone="sky" kind="user"/>} eyebrow="Relacionamento" to="/loja" backLabel="Voltar para Minha Loja" onBack={()=>router.replace(operationalBackTarget(window.location.pathname,window.location.search)||'/loja',{scroll:false})}/>
    <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/clientes/inteligencia',true))} className="flex min-h-14 w-full items-center justify-between rounded-2xl border border-sky-500/25 bg-gradient-to-r from-sky-500/[.08] to-violet-500/[.05] px-4 text-left"><span><strong className="block text-xs font-black text-sky-200">Inteligência de Clientes</strong><small className="mt-1 block text-[10px] text-zinc-400">Fidelidade, histórico e revisão humana</small></span><ChevronRight size={17} className="text-sky-400"/></button>
    <div className="grid grid-cols-3 gap-2"><Metric value={customers.length} label="Clientes"/><Metric value={items.filter(item=>item.stats.orderCount>0).length} label="Com pedidos"/><Metric value={deliveries.length} label="Pedidos registrados"/></div>
    {duplicateCount>0&&<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/clientes/duplicados',true))} className="flex min-h-12 items-center justify-between rounded-2xl border border-amber-500/20 bg-amber-500/[.06] px-4 text-left active:scale-[.99]"><span className="flex items-center gap-2 text-xs font-black text-amber-400"><GitMerge size={16}/>Revisar grupos de duplicados <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px]">{duplicateCount}</span></span><ChevronRight size={16} className="text-amber-500/60"/></button>}

    {ranked.length>0&&<details className="group rounded-[26px] border border-amber-500/20 bg-gradient-to-b from-amber-500/[.07] to-zinc-900/35 p-4"><summary className="mb-2 flex cursor-pointer list-none items-center justify-between focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"><div><p className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-400"><Trophy size={15}/>Quem mais pede</p><p className="mt-1 text-[11px] text-zinc-500">Pedidos válidos de todos os canais</p></div><span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-[10px] font-bold text-amber-400">Top 5 · expandir</span></summary><div className="space-y-3 pt-2">{ranked.slice(0,5).map(({customer,stats},index)=><button key={customer.id} onClick={()=>router.push(withCurrentOperationalReturnTo(`/clientes/details?id=${encodeURIComponent(customer.id)}`,true))} className="block w-full text-left"><div className="flex items-center gap-2"><span className={`flex h-6 w-6 items-center justify-center rounded-lg text-[10px] font-black ${index===0?'bg-amber-500 text-zinc-950':'bg-zinc-800 text-zinc-400'}`}>{index===0?<Crown size={12}/>:index+1}</span><span className="min-w-0 flex-1 truncate text-xs font-bold text-zinc-200">{identityDisplayName(customer)}</span><span className="text-xs font-black text-amber-400">{stats.orderCount}</span></div><div className="ml-8 mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-800"><div className="h-full rounded-full bg-gradient-to-r from-amber-600 to-amber-400" style={{width:`${Math.max(8,(stats.orderCount/maxOrders)*100)}%`}}/></div></button>)}</div></details>}

    <div className="relative"><Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500"/><input value={query} onChange={event=>{setQuery(event.target.value);setVisibleLimit(OPERATION_FIRST_BATCH);}} placeholder="Nome, qualquer telefone, rua, número ou bairro" className="dfl-search pl-11 pr-16"/>{query && <button type="button" onClick={()=>{setQuery('');setVisibleLimit(OPERATION_FIRST_BATCH);}} aria-label="Limpar busca de clientes" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-2 text-[10px] font-bold text-emerald-300">Limpar</button>}</div>
    <button type="button" aria-pressed={showInternals} onClick={()=>setShowInternals(value=>!value)} className={`mb-2 min-h-10 rounded-xl border px-3 text-xs font-bold ${showInternals?'border-violet-500/35 bg-violet-500/[.08] text-violet-300':'border-zinc-800 bg-zinc-900/40 text-zinc-400'}`}>{showInternals?'✓ Mostrar internos':'Mostrar internos'}</button>
    <FilterTrigger label="Filtros" count={Number(filter!=='todos')} onClick={filterDraft.begin}/>
    {filterSheetOpen&&<FilterSheet title="Filtrar clientes" onClose={filterDraft.cancel} preview={draftPreview===null?null:draftPreview+' cliente(s)'}><div className="flex flex-wrap gap-2">{([['todos','Todos'],['com-pedidos','Com pedidos'],['sem-pedidos','Sem pedidos'],['ifood','iFood'],['food99','99Food'],['keeta','Keeta'],['loja','Loja']] as const).map(([value,label])=><button key={value} type="button" aria-pressed={filterDraft.value.filter===value} onClick={()=>filterDraft.patch({filter:value})} className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold ${filterDraft.value.filter===value?'bg-zinc-100 text-zinc-950':'border border-zinc-800 bg-zinc-900/50 text-zinc-400'}`}>{label}</button>)}</div><div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>filterDraft.patch({filter:'todos'})} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-bold">Limpar</button><button type="button" onClick={()=>filterDraft.apply(next=>{setFilter(next.filter);setVisibleLimit(OPERATION_FIRST_BATCH);})} className="min-h-11 rounded-xl bg-amber-400 text-xs font-black text-zinc-950">Aplicar</button></div></FilterSheet>}

    <div className="flex items-center justify-between gap-2 px-1"><span className="text-[10px] text-zinc-500">Exibição de cadastros</span><button type="button" onClick={()=>setCompactCards(value=>!value)} aria-pressed={compactCards} className="min-h-10 rounded-xl border border-zinc-800 bg-zinc-900/40 px-3 text-[11px] font-bold text-zinc-300">{compactCards?"Ver indicadores em cada card":"Compactar cards"}</button></div>
    <p aria-live="polite" className="px-1 text-[10px] text-zinc-500">{filtered.length} cliente{filtered.length === 1 ? '' : 's'} encontrado{filtered.length === 1 ? '' : 's'} · {renderedCustomers.length} exibido{renderedCustomers.length === 1 ? '' : 's'}</p>
    <div className="flex flex-col gap-3">{renderedCustomers.map(({customer,stats})=>{const customerOrigin=customer.origin||'ifood';return <button key={customer.id} onClick={()=>router.push(withCurrentOperationalReturnTo(`/clientes/details?id=${encodeURIComponent(customer.id)}`,true))} className="rounded-[19px] border border-zinc-800/90 bg-zinc-900/45 p-3 text-left transition-colors hover:border-zinc-700 active:bg-zinc-800/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400"><div className="flex items-start gap-3"><ProfileAvatar value={customer.avatar} fallbackTone={customerOrigin==='ifood'?'red':customerOrigin==='food99'?'amber':customerOrigin==='keeta'?'violet':'emerald'} size={19} className="grid h-11 w-11 shrink-0 place-items-center rounded-full"/><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><p className="truncate font-bold text-zinc-100">{identityDisplayName(customer)}</p><span className="shrink-0 rounded-md bg-zinc-800/70 px-1.5 py-0.5 text-[11px] text-zinc-300">{stats.orderCount} pedido(s)</span>{customerOrigin==='ifood'?<Smartphone size={13} className="text-red-400"/>:customerOrigin==='food99'?<ShoppingBag size={13} className="text-yellow-300"/>:customerOrigin==='keeta'?<ShoppingBag size={13} className="text-violet-300"/>:<Store size={13} className="text-emerald-400"/>}</div>{isOperationalCustomer(customer)&&<span className="mt-1 inline-flex rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-black text-violet-300">DEV · Interno</span>}{customer.phone&&<p className="mt-1 flex items-center gap-1 text-xs text-emerald-400"><MessageCircle size={11}/>{phoneMask(customer.phone)}{customerPhones(customer).length>1?` · +${customerPhones(customer).length-1} telefone(s)`:''}</p>}{(customer.address||customer.neighborhood)&&<p className="mt-1 truncate text-xs text-zinc-500"><MapPin size={11} className="mr-1 inline"/>{customer.address||customer.neighborhood}{customerAddresses(customer).length>1?` · +${customerAddresses(customer).length-1} endereço(s)`:''}</p>}</div><ChevronRight size={17} className="mt-1 text-zinc-600"/></div>{!compactCards&&<div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-zinc-800/70 pt-2.5 text-center"><Small value={String(stats.orderCount)} label="Pedidos"/><Small value={money(stats.totalValue)} label="Cobrado"/><Small value={money(stats.averageTicket)} label="Ticket médio"/></div>}</button>})}{filtered.length>renderedCustomers.length&&<button type="button" onClick={()=>setVisibleLimit(current=>nextProgressiveCount(filtered.length,current))} className="flex min-h-12 w-full items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-xs font-black text-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400">Mostrar mais {Math.min(OPERATION_BATCH,filtered.length-renderedCustomers.length)} clientes · {renderedCustomers.length} de {filtered.length}</button>}{filtered.length===0&&<OperationEmptyState sourceCount={customers.length}><div className="dfl-empty"><PackageOpen className="mx-auto text-zinc-700"/><p className="mt-3 text-sm text-zinc-500">Nenhum cliente encontrado.</p></div></OperationEmptyState>}</div>
  </div>;
}

function Metric({value,label}:{value:number;label:string}){return <div className="rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3"><p className="text-xl font-black text-zinc-100">{value}</p><p className="truncate text-[10px] text-zinc-500">{label}</p></div>;}
function Small({value,label}:{value:string;label:string}){return <div><p className="truncate text-xs font-bold text-zinc-200">{value}</p><p className="text-[10px] text-zinc-500">{label}</p></div>;}
