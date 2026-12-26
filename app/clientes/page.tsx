// app/clientes/page.tsx
'use client';
import { LigeiroMark } from '@/components/assistant/LigeiroNote';
import {SearchEverywhere} from '@/components/layout/SearchEverywhere';
import {OperationEmptyState} from '@/components/operation/OperationEmptyState';
import {useFilterDraft} from '@/hooks/useFilterDraft';
import {FilterSheet,FilterTrigger} from '@/components/ui/FilterSheet';
import {identityDisplayName,activeCustomer} from '@/lib/customer-identity-360';
import {contextualCommercialOrigin,CONTEXT_ORIGIN_LABEL,type ContextOrigin} from '@/lib/operation/contextual-orders';
import {RegisteredPlaces} from '@/components/customers/RegisteredPlaces';
import {CreateAction} from '@/components/layout/CreateAction';
import { PageHeader } from '@/components/layout/PageHeader';
import { operationalBackTarget, withCurrentOperationalReturnTo } from '@/lib/native/navigation';

import { ProfileAvatar } from '@/components/customers/ProfileAvatar';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { deliveryOperationalTimestamp, timestampInDateKeyWindow } from '@/lib/analytics/operational-records';
import { deliveryCustomerCharge } from '@/lib/delivery-finance';
import { reportOrderStatus } from '@/lib/reports/report-order-status';
import { todayKey, shiftDateKey } from '@/lib/reports/time';
import type { ReportPeriodKey } from '@/lib/reports/types';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronRight, Crown, MapPin, MessageCircle, PackageOpen, Search, Trophy } from 'lucide-react';
import { ContextualAssistantCard } from '@/components/assistant/ContextualAssistantCard';
import { repeatedCustomerContextSignals } from '@/lib/operation/contextual-signals';
import { useAppStore } from '@/store/useAppStore';
import { buildCustomerStatsIndex, isOperationalCustomer, normalizeCustomerName } from '@/lib/customer-analytics';
import { customerDuplicateCandidates } from '@/lib/customer-duplicates';
import { customerDuplicateGroups, customerUnverifiedNameGroups } from '@/lib/customer-duplicate-groups';
import { customerPhoneMatches, customerSearchBlob, customerPhones, customerAddresses, contactEntryLabel } from '@/lib/customer-contact-book';
import { OPERATION_BATCH, OPERATION_FIRST_BATCH, nextProgressiveCount, progressiveCount } from '@/lib/operation/progressiveWindow';
import { Segmented } from '@/components/ui/premium/Segmented';

const RANK_PERIODS=[{value:'all',label:'Todo o período'},{value:'today',label:'Hoje'},{value:'7d',label:'Últimos 7 dias'},{value:'14d',label:'Últimos 14 dias'},{value:'30d',label:'Últimos 30 dias'}] as const;

type Filter = 'todos'|ContextOrigin|'com-pedidos'|'sem-pedidos';
const money=(value:number)=>value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const phoneMask=(value?:string)=>{const digits=(value||'').replace(/\D/g,'');return digits.length===11?`(${digits.slice(0,2)}) ${digits.slice(2,7)}-${digits.slice(7)}`:value||'';};

export default function CustomersPage(){
  const router=useRouter();
  const customers=useAppStore(state=>state.customers);
  const deliveries=useAppStore(state=>state.deliveries);
  const uid=useAppStore(s=>s.user?.uid);
  const viewKey=uid?'dfl:r78:clientes:filters:'+uid:null;
  const [view,setView]=useState<'clientes'|'locais'>('clientes');
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<Filter>('todos');
  const filterDraft=useFilterDraft({filter});
  const filterSheetOpen=filterDraft.open;
  const [showInternals,setShowInternals]=useState(false);
  const [visibleLimit,setVisibleLimit]=useState(OPERATION_FIRST_BATCH);
  const [compactCards,setCompactCards]=useState(true);
  const [rankPeriod,setRankPeriod]=useState<ReportPeriodKey>('all');
  const [rankSheet,setRankSheet]=useState<'period'|'ranking'|null>(null);
  const [rankLimit,setRankLimit]=useState(OPERATION_FIRST_BATCH);
  const [viewRestored,setViewRestored]=useState<string|null>(null);
  useEffect(()=>{
    setQuery('');setFilter('todos');setVisibleLimit(OPERATION_FIRST_BATCH);setCompactCards(true);setShowInternals(false);setView('clientes');setRankPeriod('all');setRankSheet(null);setRankLimit(OPERATION_FIRST_BATCH);
    if(!viewKey){setViewRestored(null);return;}
    try {
      const raw=window.sessionStorage.getItem(viewKey);
      if(raw){const v=JSON.parse(raw) as {query?:unknown;filter?:unknown;limit?:unknown;compact?:unknown;view?:unknown;internals?:unknown;rankPeriod?:unknown};
        if(v.view==='locais')setView('locais');
        if(RANK_PERIODS.some(period=>period.value===v.rankPeriod))setRankPeriod(v.rankPeriod as ReportPeriodKey);
        if(typeof v.internals==='boolean')setShowInternals(v.internals);
        if(typeof v.query==='string')setQuery(v.query.slice(0,120));
        if(['todos','com-pedidos','sem-pedidos','ifood','food99','keeta','loja','site','unknown'].includes(String(v.filter)))setFilter(v.filter as Filter);
        if(typeof v.limit==='number'&&v.limit>=OPERATION_FIRST_BATCH&&v.limit<=500)setVisibleLimit(v.limit);
        if(typeof v.compact==='boolean')setCompactCards(v.compact);
      }
    }catch{/* preferencias visuais opcionais */}
    setViewRestored(viewKey);
  },[viewKey]);
  useEffect(()=>{
    if(!viewKey||viewRestored!==viewKey)return;
    try{window.sessionStorage.setItem(viewKey,JSON.stringify({query,filter,limit:visibleLimit,compact:compactCards,view,internals:showInternals,rankPeriod}));}catch{}
  },[viewKey,viewRestored,query,filter,visibleLimit,compactCards,view,showInternals,rankPeriod]);

  const customerStats = useMemo(() => buildCustomerStatsIndex(customers, deliveries), [customers, deliveries]);
  const items=useMemo(()=>customers.filter(activeCustomer).map(customer=>{
    const stats=customerStats.get(customer.id)!;
    const origins=[...new Set(stats.deliveries.map(contextualCommercialOrigin))];
    if(customer.origin&&!origins.includes(customer.origin))origins.push(customer.origin);
    if(!origins.length)origins.push('unknown');
    return {customer,stats,origins,addresses:customerAddresses(customer)};
  }),[customers,customerStats]);
  const visibleUniverse=useMemo(()=>items.filter(row=>showInternals||!isOperationalCustomer(row.customer)),[items,showInternals]);
  const destinationCount=useMemo(()=>visibleUniverse.reduce((sum,row)=>sum+row.addresses.length,0),[visibleUniverse]);
  // Mesmo nome não é mesma pessoa: a lista avisa, e a união só acontece na revisão.
  const sharedNames=useMemo(()=>{
    const seen=new Map<string,number>();
    for(const c of customers.filter(activeCustomer)){const key=identityDisplayName(c).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();seen.set(key,(seen.get(key)||0)+1);}
    return new Set([...seen].filter(([,n])=>n>1).map(([key])=>key));
  },[customers]);
  // Rank only the existing canonical customer relations; date selection does not change directory stats.
  const rankEnd=todayKey();
  const ranked=useMemo(()=>{
    const days=rankPeriod==='today'?1:rankPeriod==='7d'?7:rankPeriod==='14d'?14:30;
    const start=shiftDateKey(rankEnd,1-days);
    return items.filter(item=>!isOperationalCustomer(item.customer)&&item.customer.exclude_from_rankings!==true&&item.customer.exclude_from_analytics!==true)
      .map(({customer,stats})=>{
        const orders=stats.deliveries.filter(order=>reportOrderStatus(order)!=='Cancelado'&&(rankPeriod==='all'||timestampInDateKeyWindow(deliveryOperationalTimestamp(order),start,rankEnd)));
        return {customer,stats:{orderCount:orders.length,totalValue:orders.reduce((sum,order)=>sum+deliveryCustomerCharge(order),0)}};
      }).filter(row=>row.stats.orderCount>0)
      .sort((a,b)=>b.stats.orderCount-a.stats.orderCount||b.stats.totalValue-a.stats.totalValue||a.customer.id.localeCompare(b.customer.id));
  },[items,rankPeriod,rankEnd]);
  const selectCustomers=useCallback((filter:Filter)=>{
    const term=normalizeCustomerName(query);
    const searchedDigits=query.replace(/\D/g,'');
    return visibleUniverse.filter(({customer,stats,origins})=>{
    const haystack=customerSearchBlob(customer);
    const matchesExtraPhone=customerPhoneMatches(customer,query);
    const matchesText=!term||haystack.includes(term);
    const matchesPhone=Boolean(searchedDigits&&matchesExtraPhone);
    return (matchesText||matchesPhone)&&(filter==='todos'||origins.includes(filter as ContextOrigin)||(filter==='com-pedidos'&&stats.orderCount>0)||(filter==='sem-pedidos'&&stats.orderCount===0));
  });
  },[visibleUniverse,query]);
  const filtered=useMemo(()=>selectCustomers(filter).sort((a,b)=>a.customer.name.localeCompare(b.customer.name,'pt-BR')),[selectCustomers,filter]);
  const draftPreview=useMemo(()=>!filterDraft.open?null:filterDraft.dirty?selectCustomers(filterDraft.value.filter).length:filtered.length,[filterDraft.open,filterDraft.dirty,filterDraft.value.filter,selectCustomers,filtered.length]);
  const renderedCustomers=useMemo(()=>filtered.slice(0,progressiveCount(filtered.length,visibleLimit)),[filtered,visibleLimit]);
  const destinations=useMemo(()=>filtered.flatMap(row=>row.addresses.map(address=>({customer:row.customer,address}))),[filtered]);
  const renderedDestinations=destinations.slice(0,progressiveCount(destinations.length,visibleLimit));
  const maxOrders=ranked[0]?.stats.orderCount||1;
  const renderRankRow=({customer,stats}:typeof ranked[number],index:number)=><button type="button" key={customer.id} onClick={()=>{setRankSheet(null);router.push(withCurrentOperationalReturnTo('/clientes/details?id='+encodeURIComponent(customer.id),true));}} className="flex min-h-12 w-full items-center gap-2.5 py-2 text-left"><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-black ${index===0?'bg-amber-500/15 text-amber-300':'bg-zinc-800 text-zinc-300'}`}>{index===0?<Crown size={15}/>:index+1}</span><span className="min-w-0 flex-1"><strong className="block break-words text-xs leading-tight text-zinc-100">{identityDisplayName(customer)}</strong><span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-zinc-800"><span className="block h-full rounded-full bg-amber-400" style={{width:`${Math.max(8,(stats.orderCount/maxOrders)*100)}%`}}/></span></span><strong className="shrink-0 text-xs tabular-nums text-amber-300">{stats.orderCount} pedido{stats.orderCount!==1?'s':''}</strong><ChevronRight size={14} className="shrink-0 text-zinc-500"/></button>;

  // Grupos marcados "Não são duplicados" (mesma lista da tela de revisão) não contam como pendentes.
  const duplicateCount=useMemo(()=>{
    let dismissed=new Set<string>();
    try{dismissed=new Set(uid?JSON.parse(window.localStorage.getItem('dfl:duplicate-review:v1:'+uid)||'[]'):[]);}catch{/* lista ilegível */}
    const pairs=customerDuplicateCandidates(customers,deliveries);
    return customerDuplicateGroups(pairs).filter(group=>!dismissed.has('identity:'+group.key)).length+
      customerUnverifiedNameGroups(customers.filter(activeCustomer),pairs).filter(group=>!dismissed.has('address:'+group.members.map(c=>c.id).sort().join('|'))).length;
  },[customers,deliveries,uid]);

  // During hydration or account switch do not expose empty/stale filters or allow
  // navigation before this UID's saved view has been restored.
  if(!viewKey||viewRestored!==viewKey)return <div className="dfl-page" aria-busy="true"><PageHeader title="Clientes" to="/loja" backLabel="Voltar para Minha Loja"/><div role="status" className="rounded-2xl border border-zinc-800 bg-zinc-900/45 p-4 text-xs text-zinc-400">Restaurando contexto de clientes…</div><div aria-hidden="true" className="space-y-3">{[0,1,2].map(i=><div key={i} className="h-20 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/50"/>)}</div></div>;
  return <div className="dfl-page" data-dfl-customer-context-ready="true">
    <PageHeader globalSearch={false} title="Clientes" action={<CreateAction compact label="Novo cliente" href="/clientes/novo" tone="violet" kind="user"/>} tone="violet" eyebrow="Relacionamento" to="/loja" backLabel="Voltar para Minha Loja" onBack={()=>router.replace(operationalBackTarget(window.location.pathname,window.location.search)||'/loja',{scroll:false})}/>
      <ContextualAssistantCard scope="clientes" signals={repeatedCustomerContextSignals({customers:visibleUniverse.map(row=>row.customer)})} onAction={phone=>{setView('clientes');setQuery(phone);}}/>
    <div className="relative"><Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500"/><input value={query} onChange={event=>{setQuery(event.target.value);setVisibleLimit(OPERATION_FIRST_BATCH);}} placeholder="Nome, telefone ou endereço" className="dfl-search pl-11 pr-16"/>{query && <button type="button" onClick={()=>{setQuery('');setVisibleLimit(OPERATION_FIRST_BATCH);}} aria-label="Limpar busca de clientes" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-2 text-[10px] font-bold text-emerald-300">Limpar</button>}</div>
    <SearchEverywhere query={query} />
    <div className="grid grid-cols-3 gap-2"><Metric value={visibleUniverse.length} label="Clientes" onClick={()=>{setView('clientes');setVisibleLimit(OPERATION_FIRST_BATCH);}}/><Metric value={destinationCount} label="Destinos" onClick={()=>{setView('locais');setVisibleLimit(OPERATION_FIRST_BATCH);}}/><Metric value={duplicateCount} label="Revisões" onClick={()=>router.push(withCurrentOperationalReturnTo('/clientes/duplicados',true))}/></div>
    <section aria-label="Inteligência de clientes" className="space-y-2">
      <div className="flex items-center justify-between gap-2 px-1"><h2 className="flex items-center gap-1.5 text-sm font-black text-zinc-100"><LigeiroMark domain="clientes" size="sm"/>Inteligência de clientes</h2><button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/clientes/inteligencia',true))} className="flex min-h-11 items-center gap-1 text-xs font-bold text-sky-300">Ver análise <ChevronRight size={15}/></button></div>
      <section className="rounded-[24px] border border-amber-500/20 bg-gradient-to-b from-amber-500/[.07] to-zinc-900/35 p-3">
        <div className="flex items-start gap-2"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-500/10 text-amber-300"><Trophy size={19}/></span><div className="min-w-0 flex-1"><h3 className="text-sm font-black text-amber-200">Quem mais pede</h3><p className="mt-0.5 text-[11px] text-zinc-400">Pedidos válidos de todos os canais</p></div><button type="button" aria-label="Período do ranking" onClick={()=>setRankSheet('period')} className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-zinc-700 px-2 text-[10px] font-bold text-zinc-200">{RANK_PERIODS.find(period=>period.value===rankPeriod)?.label}<ChevronDown size={13}/></button></div>
        <div className="mt-2 divide-y divide-zinc-800/70">{ranked.slice(0,3).map(renderRankRow)}</div>
        {ranked.length===0&&<p className="py-3 text-center text-xs text-zinc-400">Nenhum pedido elegível neste período.</p>}
        {ranked.length>0&&<button type="button" onClick={()=>{setRankLimit(OPERATION_FIRST_BATCH);setRankSheet('ranking');}} className="dfl-experience-more mt-1">Ver ranking completo <ChevronRight size={15}/></button>}
      </section>
      {rankSheet==='period'&&<FilterSheet title="Período do ranking" closeLabel="Fechar período do ranking" onClose={()=>setRankSheet(null)}><div role="group" aria-label="Período de pedidos" className="grid grid-cols-2 gap-2">{RANK_PERIODS.map(period=><button key={period.value} type="button" aria-pressed={rankPeriod===period.value} onClick={()=>{setRankPeriod(period.value);setRankSheet(null);}} className={'flex min-h-11 w-full items-center justify-between rounded-xl border px-3 text-xs font-bold '+(rankPeriod===period.value?'border-amber-500/30 bg-amber-500/10 text-amber-200':'border-zinc-800 text-zinc-300')}>{period.label}{rankPeriod===period.value&&<span>Selecionado</span>}</button>)}</div><p className="text-[11px] text-zinc-400">Períodos com datas incluem somente pedidos com entrada registrada. Cancelamentos e pedidos inelegíveis ficam fora do ranking.</p></FilterSheet>}
      {rankSheet==='ranking'&&<FilterSheet title="Ranking de clientes" closeLabel="Fechar ranking" headerIcon={<Trophy size={20}/>} onClose={()=>setRankSheet(null)}><p className="text-xs text-zinc-400">{RANK_PERIODS.find(period=>period.value===rankPeriod)?.label} · {ranked.length} {ranked.length===1?'cliente':'clientes'} com pedidos elegíveis</p><div className="divide-y divide-zinc-800/70">{ranked.slice(0,rankLimit).map(renderRankRow)}</div>{ranked.length>rankLimit&&<button type="button" onClick={()=>setRankLimit(value=>Math.min(ranked.length,value+OPERATION_BATCH))} className="dfl-experience-more">Ver mais clientes <ChevronDown size={15}/></button>}</FilterSheet>}
    </section>
    <Segmented label="Central de clientes" value={view} onChange={value=>{setView(value);setVisibleLimit(OPERATION_FIRST_BATCH);}} items={[{value:'clientes',label:'Clientes'},{value:'locais',label:'Locais'}]}>
      <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/clientes/duplicados',true))} className="min-h-11 min-w-0 flex-1 rounded-xl px-1 text-xs font-bold text-amber-300">Revisões{duplicateCount>0?' · '+duplicateCount:''}</button>
    </Segmented>
    <div className="flex items-center gap-2"><button type="button" aria-pressed={showInternals} onClick={()=>setShowInternals(value=>!value)} className={`min-h-11 flex-1 rounded-xl border px-3 text-xs font-bold ${showInternals?'border-violet-500/35 bg-violet-500/[.08] text-violet-300':'border-zinc-800 bg-zinc-900/40 text-zinc-400'}`}>{showInternals?'✓ Mostrar internos':'Mostrar internos'}</button>
    <div className="flex-1"><FilterTrigger label="Filtros" count={Number(filter!=='todos')} onClick={filterDraft.begin}/></div></div>
    {filterSheetOpen&&<FilterSheet title="Filtrar clientes" onClose={filterDraft.cancel} preview={draftPreview===null?null:draftPreview+' '+(draftPreview===1?'cliente':'clientes')}><div className="flex flex-wrap gap-2">{([['todos','Todos'],['com-pedidos','Com pedidos'],['sem-pedidos','Sem pedidos'],['ifood','iFood'],['food99','99Food'],['keeta','Keeta'],['site','Site'],['loja','Loja'],['unknown','Não informada']] as const).map(([value,label])=><button key={value} type="button" aria-pressed={filterDraft.value.filter===value} onClick={()=>filterDraft.patch({filter:value})} className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold ${filterDraft.value.filter===value?'bg-zinc-100 text-zinc-950':'border border-zinc-800 bg-zinc-900/50 text-zinc-400'}`}>{label}</button>)}</div><div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>filterDraft.patch({filter:'todos'})} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-bold">Limpar</button><button type="button" onClick={()=>filterDraft.apply(next=>{setFilter(next.filter);setVisibleLimit(OPERATION_FIRST_BATCH);})} className="min-h-11 rounded-xl bg-amber-400 text-xs font-black text-zinc-950">Aplicar</button></div></FilterSheet>}

    {view==='clientes'?<><div className="flex items-center justify-between gap-2 px-1"><span className="text-[10px] text-zinc-500">Exibição de cadastros</span><button type="button" onClick={()=>setCompactCards(value=>!value)} aria-pressed={compactCards} className="min-h-10 rounded-xl border border-zinc-800 bg-zinc-900/40 px-3 text-[11px] font-bold text-zinc-300">{compactCards?"Ver indicadores em cada card":"Compactar cards"}</button></div>
    <p aria-live="polite" className="px-1 text-[10px] text-zinc-500">{filtered.length} cliente{filtered.length === 1 ? '' : 's'} encontrado{filtered.length === 1 ? '' : 's'} · {renderedCustomers.length} exibido{renderedCustomers.length === 1 ? '' : 's'}</p>
    <div className="flex flex-col gap-3">{renderedCustomers.map(({customer,stats,origins,addresses})=>{const customerOrigin=customer.origin;return <button key={customer.id} data-customer-id={customer.id} onClick={()=>router.push(withCurrentOperationalReturnTo(`/clientes/details?id=${encodeURIComponent(customer.id)}`,true))} className="rounded-[19px] border border-zinc-800/90 bg-zinc-900/45 p-3 text-left transition-colors hover:border-zinc-700 active:bg-zinc-800/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400"><div className="flex items-start gap-3"><ProfileAvatar value={customer.avatar} fallbackTone={customerOrigin==='ifood'?'red':customerOrigin==='food99'?'amber':customerOrigin==='keeta'?'yellow':customerOrigin==='loja'?'emerald':'violet'} size={19} className="grid h-11 w-11 shrink-0 place-items-center rounded-full"/><div className="min-w-0 flex-1"><p className="break-words font-bold leading-snug text-zinc-100">{identityDisplayName(customer)}</p>{sharedNames.has(identityDisplayName(customer).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim())&&<p data-dfl-shared-name="true" className="mt-0.5 text-[11px] text-amber-300">Há outro cadastro com este nome · confira telefone e endereço</p>}<p className="mt-1 text-[11px] font-semibold text-zinc-300">{stats.orderCount} {stats.orderCount===1?'pedido':'pedidos'}</p><p className="mt-1 text-[10px] text-zinc-400">{addresses.length} {addresses.length===1?'destino':'destinos'} · {origins.map(origin=>CONTEXT_ORIGIN_LABEL[origin]).join(' · ')}</p>{isOperationalCustomer(customer)&&<span className="mt-1 inline-flex rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-black text-violet-300">DEV · Interno</span>}{customer.phone&&<p className="mt-1 flex items-center gap-1 text-xs text-emerald-400"><MessageCircle size={11}/>{phoneMask(customer.phone)}{customerPhones(customer).length>1?` · +${customerPhones(customer).length-1} ${(customerPhones(customer).length-1)===1?'telefone':'telefones'}`:''}</p>}{(customer.address||customer.neighborhood)&&<p className="mt-1 line-clamp-2 break-words text-xs text-zinc-500"><MapPin size={11} className="mr-1 inline"/>{customer.address||customer.neighborhood}{customerAddresses(customer).length>1?` · +${customerAddresses(customer).length-1} ${(customerAddresses(customer).length-1)===1?'endereço':'endereços'}`:''}</p>}</div><ChevronRight size={17} className="mt-1 text-zinc-600"/></div>{!compactCards&&<div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-zinc-800/70 pt-2.5 text-center"><Small value={String(stats.orderCount)} label="Pedidos"/><Small value={money(stats.totalValue)} label="Cobrado"/><Small value={money(stats.averageTicket)} label="Ticket médio"/></div>}</button>})}{filtered.length>renderedCustomers.length&&<button type="button" onClick={()=>setVisibleLimit(current=>nextProgressiveCount(filtered.length,current))} className="flex min-h-12 w-full items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-xs font-black text-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400">Mostrar mais {Math.min(OPERATION_BATCH,filtered.length-renderedCustomers.length)} clientes · {renderedCustomers.length} de {filtered.length}</button>}{filtered.length===0&&<OperationEmptyState sourceCount={customers.length}><div className="dfl-empty"><PackageOpen className="mx-auto text-zinc-700"/><p className="mt-3 text-sm text-zinc-500">Nenhum cliente encontrado.</p></div></OperationEmptyState>}</div></>:<><RegisteredPlaces query={query}/><section aria-label="Destinos cadastrados" className="space-y-2">
      <p aria-live="polite" className="px-1 text-xs text-zinc-400">{destinations.length} {destinations.length===1?'destino dos clientes encontrado':'destinos dos clientes encontrados'}. Endereços iguais não comprovam identidade.</p>
      {renderedDestinations.map(({customer,address})=><button key={JSON.stringify([customer.id,address.id])} type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/clientes/details?id='+encodeURIComponent(customer.id)+'&addressId='+encodeURIComponent(address.id),true))} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3 text-left"><MapPin size={19} className="shrink-0 text-sky-300"/><span className="min-w-0 flex-1"><strong className="block text-xs text-zinc-100">{address.address}</strong><small className="mt-1 block text-[11px] text-zinc-400">{identityDisplayName(customer)} · {contactEntryLabel(address,'Destino')}</small></span><ChevronRight size={16} className="shrink-0 text-zinc-500"/></button>)}
      {!destinations.length&&<OperationEmptyState sourceCount={destinationCount}><p className="py-8 text-center text-sm text-zinc-500">Nenhum destino encontrado.</p></OperationEmptyState>}
      {destinations.length>renderedDestinations.length&&<button type="button" onClick={()=>setVisibleLimit(current=>nextProgressiveCount(destinations.length,current))} className="min-h-12 w-full rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-bold">Mostrar mais destinos</button>}
    </section></>}



  </div>;
}

function Metric({value,label,onClick}:{value:number;label:string;onClick:()=>void}){return <button type="button" onClick={onClick} className="rounded-2xl border border-zinc-800 bg-zinc-900/45 p-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"><span className="block text-xl font-black tabular-nums text-zinc-100">{value}</span><span className="flex items-center justify-between gap-1 text-[10px] leading-tight text-zinc-400">{label}<ChevronRight size={12}/></span></button>;}
function Small({value,label}:{value:string;label:string}){return <div><p className="truncate text-xs font-bold text-zinc-200">{value}</p><p className="text-[10px] text-zinc-500">{label}</p></div>;}
