// DFL V111 R51 — cards leves; histórico completo e autoridade de vínculo preservados.
'use client';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { PeopleViews } from '@/components/team/PeopleViews';
import {SearchEverywhere} from '@/components/layout/SearchEverywhere';
import {OperationEmptyState} from '@/components/operation/OperationEmptyState';
import {useFilterDraft} from '@/hooks/useFilterDraft';
import {FilterSheet,FilterTrigger} from '@/components/ui/FilterSheet';
import {CreateAction} from '@/components/layout/CreateAction';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';

import { ProfileAvatar } from '@/components/customers/ProfileAvatar';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bike, ChevronRight, Search, UserCheck, UsersRound, Wallet, UserRound } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAppStore } from '@/store/useAppStore';
import { buildPeople } from '@/lib/people';
import { normalizeName } from '@/lib/motoboy-analytics';
import { isSuperadminUid } from '@/lib/access/roles';
import { saoPauloDateKey } from '@/lib/reports/time';
import { useServerQueuePending } from '@/hooks/useServerQueuePending';
import { shiftClosingSteps } from '@/lib/operation/shift-closing';
import { readWriteJournal, writeJournalSummary, WRITE_JOURNAL_EVENT } from '@/lib/operation/operational-write-journal';
import {buildPendingMotoboySettlements} from '@/lib/motoboy-settlement-tasks';
import { buildMotoboyOverview } from '@/lib/motoboy-overview';
import { operationalRouteIndex, ordersForContext } from '@/lib/operation/contextual-orders';
import { routeOperationalDateKey } from '@/lib/operational-time';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
import { settlementReminderMode } from '@/lib/motoboy-settlement-tasks';
import { selectedShiftContext } from '@/lib/operation/shift-context';

type Filter = 'ativos' | 'inativos' | 'todos';

export default function MotoboysPage() {
  return <Suspense fallback={null}><MotoboysPageView /></Suspense>;
}

function MotoboysPageView() {
  const router = useRouter();
  const motoboys = useAppStore((state) => state.motoboys);
  const teamMembers = useAppStore((state) => state.teamMembers);
  const memberByMotoboy = buildPeople(teamMembers, motoboys).memberByMotoboy;
  const routes = useAppStore((state) => state.routes);
  const deliveries = useAppStore((state) => state.deliveries);
  const isOwner = useAppStore((state) => isSuperadminUid(state.user?.uid));
  const dateKey = useAppStore((state) => saoPauloDateKey(state.selectedDate));
  const expenses=useAppStore(s=>s.operationalExpenses),adjustments=useAppStore(s=>s.motoboyAdjustments),stockSupplies=useAppStore(s=>s.stockSupplies);
  const pendingIds=useMemo(()=>new Set(buildPendingMotoboySettlements({motoboys,routes,deliveries,expenses,adjustments,stockSupplies,dateKey}).map(t=>t.motoboy.id)),[motoboys,routes,deliveries,expenses,adjustments,stockSupplies,dateKey]);
  const searchParams=useSearchParams();
  const settlementsOnly=searchParams.get('filter')==='acertos';
  const [filter, setFilter] = useState<Filter>('ativos');
  const filterDraft=useFilterDraft({filter});
  const filterOpen=filterDraft.open;
  const [query, setQuery] = useState('');
  const [viewReady,setViewReady]=useState(false);
  useEffect(()=>{try{const raw=window.sessionStorage.getItem('dfl:r79:motoboys:consulta');if(raw){const saved=JSON.parse(raw) as {query?:unknown;filter?:unknown};if(typeof saved.query==='string')setQuery(saved.query.slice(0,100));if(['ativos','inativos','todos'].includes(String(saved.filter)))setFilter(saved.filter as Filter);}}catch{}setViewReady(true);},[]);
  useEffect(()=>{if(!viewReady)return;try{window.sessionStorage.setItem('dfl:r79:motoboys:consulta',JSON.stringify({query,filter}));}catch{}},[viewReady,query,filter]);

  const settings=useAppStore(s=>s.storeSettings);
  const shift=selectedShiftContext(settings,dateKey,saoPauloDateKey(new Date()));
  const roster=shift.receipt?.roster;
  const context=useMemo(()=>{
    const index=operationalRouteIndex(routes);
    const dayRoutes=[...index.values()].filter(r=>r.motoboy_id&&routeOperationalDateKey(r)===dateKey);
    const dayOrders=ordersForContext(deliveries,index,dateKey).filter(d=>!isCancelledSiteDelivery(d)&&isDeliveryFulfillment(d)&&index.has(d.route_id));
    const closing={dayOrders:ordersForContext(deliveries,index,dateKey),dayRoutes:[...index.values()].filter(r=>routeOperationalDateKey(r)===dateKey),knownRouteIds:new Set(index.keys())};
    return {dayRoutes,closing,items:buildMotoboyOverview(motoboys,dayRoutes,dayOrders)};
  },[motoboys,routes,deliveries,dateKey]);
  const uid=useAppStore(s=>s.user?.uid);
  const [unconfirmedWrites,setUnconfirmedWrites]=useState(0);
  useEffect(()=>{const refresh=()=>{const journal=writeJournalSummary(readWriteJournal(uid));setUnconfirmedWrites(journal.pending+journal.unverified);};refresh();window.addEventListener(WRITE_JOURNAL_EVENT,refresh);return()=>window.removeEventListener(WRITE_JOURNAL_EVENT,refresh);},[uid]);
  const serverQueuePending=useServerQueuePending(uid);
  const closingSteps=useMemo(()=>shiftClosingSteps({...context.closing,unconfirmedWrites,serverQueuePending}),[context,unconfirmedWrites,serverQueuePending]);
  const items=context.items;
  const onRouteIds=new Set(context.dayRoutes.filter(r=>r.status==='aberta'&&(r.started_at||r.departure_time)).map(r=>r.motoboy_id));
  const activeCount = useMemo(() => motoboys.reduce((n, item) => n + Number(item.active), 0), [motoboys]);
  const normalizedQuery = useMemo(() => normalizeName(query), [query]);
  const selectDrivers=useCallback((filter:Filter)=>items
    .filter(({motoboy}) => (settlementsOnly?pendingIds.has(motoboy.id):(filter === 'todos' || (filter === 'ativos' && motoboy.active) || (filter === 'inativos' && !motoboy.active)))
      && (!normalizedQuery || normalizeName(motoboy.name).includes(normalizedQuery))),[items,normalizedQuery,settlementsOnly,pendingIds]);
  const filtered=useMemo(()=>selectDrivers(filter).sort((a,b)=>a.motoboy.name.localeCompare(b.motoboy.name,'pt-BR')),[selectDrivers,filter]);
  const draftPreview=useMemo(()=>!filterDraft.open?null:filterDraft.dirty?selectDrivers(filterDraft.value.filter).length:filtered.length,[filterDraft.open,filterDraft.dirty,filterDraft.value.filter,selectDrivers,filtered.length]);

  return <div className="dfl-page">
    <PageHeader globalSearch={false} title={settlementsOnly?"Acertos pendentes":"Equipe de motoboys"} action={isOwner&&!settlementsOnly?<CreateAction label="Novo motoboy" href="/motoboys/novo" kind="bike"/>:undefined} subtitle={settlementsOnly?'Histórico, regras e acertos':`${motoboys.filter(m=>m.active).length} ${motoboys.filter(m=>m.active).length===1?'ativo':'ativos'} · histórico, regras e acertos`} to="/loja" />
    {!settlementsOnly&&<PeopleViews current="motoboys"/>}
    {settlementsOnly&&<button type="button" onClick={()=>{const url=new URL(window.location.href);url.searchParams.delete("filter");router.replace(url.pathname+url.search,{scroll:false});}} className="min-h-11 rounded-xl border border-zinc-800 text-xs font-bold text-sky-300">Ver todos os motoboys</button>}
    {isOwner&&(settlementsOnly||pendingIds.size>0)&&closingSteps.length>0&&<section aria-label="Antes dos acertos" className="rounded-2xl border border-amber-500/25 bg-amber-500/[.05] px-3 py-2">
      <h2 className="text-xs font-bold text-amber-200">Resolva antes de acertar</h2>
      {closingSteps.map((step,index)=><button key={step.id} type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(step.href,true))} className="flex min-h-11 w-full items-center gap-2.5 text-left text-sm font-semibold text-zinc-100">
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-amber-500/15 text-[11px] font-black tabular-nums text-amber-300">{index+1}</span><span className="min-w-0 flex-1">{step.title}</span><ChevronRight size={17} className="shrink-0 text-zinc-500"/>
      </button>)}
    </section>}
    {isOwner&&!settlementsOnly&&pendingIds.size>0&&<LigeiroNote domain="financeiro" text={`${pendingIds.size} ${pendingIds.size===1?'entregador tem acerto':'entregadores têm acerto'} a conferir neste dia.`} action="Ver só os pendentes" onAction={()=>router.replace('/motoboys?filter=acertos',{scroll:false})}/>}
    {/* Um painel só: os mesmos seis indicadores, sem uma caixa por número. */}
    <section aria-label="Indicadores da equipe" className="rounded-2xl border border-zinc-800 bg-zinc-900/45 px-3 py-2.5">
      <div className="grid grid-cols-3 gap-x-2 gap-y-2.5">
        <Metric icon={UsersRound} value={motoboys.length} label="Motoboys" />
        <Metric icon={UserCheck} value={activeCount} label="Ativos" />
        <Metric icon={Bike} value={context.dayRoutes.length} label="Rotas do período" />
        {roster&&<Small value={String(roster.motoboyIds.length)} label="Equipe confirmada"/>}{onRouteIds.size>0&&<Small value={String(onRouteIds.size)} label="Em rota"/>}{pendingIds.size>0&&<Small value={String(pendingIds.size)} label="Acertos a conferir"/>}
      </div>
      <p className="mt-2 border-t border-zinc-800/70 pt-1.5 text-[10px] font-medium text-zinc-500">{dateKey.split('-').reverse().join('/')} · cadastro ativo não significa presença.</p>
    </section>
    <div className="flex items-center gap-2">
    <div className="relative min-w-0 flex-1">
        <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar entregador" aria-label="Buscar entregador" className="dfl-search pl-11 pr-4 focus:border-emerald-500/50" />
      </div>
      {!settlementsOnly&&<FilterTrigger label="Filtros" count={Number(filter!=='ativos')} onClick={filterDraft.begin}/>}
    </div>
    <SearchEverywhere query={query} />
    {filterOpen&&<FilterSheet title="Filtrar motoboys" onClose={filterDraft.cancel} preview={draftPreview===null?null:draftPreview+' '+(draftPreview===1?'entregador':'entregadores')}><div className="grid grid-cols-3 gap-2" role="group" aria-label="Filtrar motoboys">
      {([['ativos', 'Ativos'], ['inativos', 'Inativos'], ['todos', 'Todos']] as const).map(([value, label]) =>
        <button key={value} type="button" aria-pressed={filterDraft.value.filter === value} onClick={() => filterDraft.patch({filter:value})} className={`rounded-xl py-2.5 text-xs font-bold ${filterDraft.value.filter === value ? 'bg-zinc-100 text-zinc-950' : 'border border-zinc-800 bg-zinc-900/50 text-zinc-400'}`}>{label}</button>)}
    </div><div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>filterDraft.patch({filter:'ativos'})} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-bold">Limpar</button><button type="button" onClick={()=>filterDraft.apply(next=>setFilter(next.filter))} className="min-h-11 rounded-xl bg-amber-400 text-xs font-black text-zinc-950">Aplicar</button></div></FilterSheet>}
    <p className="px-1 text-[10px] font-medium text-zinc-500" aria-live="polite">{filtered.length} entregador{filtered.length === 1 ? '' : 'es'} encontrado{filtered.length === 1 ? '' : 's'} · {settlementsOnly?'apenas acertos pendentes':filter==='ativos'?'ativos':filter==='inativos'?'inativos':'todos'}</p>
    <div className="flex flex-col gap-2.5">
      {filtered.map(({motoboy, routeCount, completed}) =>
        <div key={motoboy.id} className="overflow-hidden rounded-[20px] border border-zinc-800/90 bg-zinc-900/50">
        <button type="button" onClick={() => router.push(withCurrentOperationalReturnTo(`/motoboys/details?id=${encodeURIComponent(motoboy.id)}`,true))} className="w-full p-3.5 text-left transition-transform active:scale-[.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400">
          <div className="flex items-center gap-3">
            <ProfileAvatar value={motoboy.avatar} fallbackIcon="bike" inactive={!motoboy.active} className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl"/>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className={`max-w-full break-words text-sm font-bold leading-tight ${motoboy.active ? 'text-zinc-100' : 'text-zinc-400'}`}>{motoboy.name}</p>
                <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-black uppercase ${motoboy.type === 'avulso' ? 'bg-amber-500/10 text-amber-400' : 'bg-zinc-800 text-zinc-400'}`}>{motoboy.type || 'Não definido'}</span>
              </div>
              <p className="mt-0.5 text-[10px] text-zinc-500">{memberByMotoboy.has(motoboy.id)?'Também na equipe · ':''}{settlementReminderMode(motoboy)==='shift'?'Acerto no fechamento':settlementReminderMode(motoboy)==='route'?'Conferência por rota':settlementReminderMode(motoboy)==='none'?'Sem acerto obrigatório':'Regra a conferir'}</p>
            </div>
            <ChevronRight size={17} className="shrink-0 text-zinc-500" />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-zinc-800/80 pt-2.5 text-center">
            <Small value={String(routeCount)} label="Rotas" />
            <Small value={String(completed)} label="Concluídas" />
            <Small value={onRouteIds.has(motoboy.id)?'Em rota':roster?roster.motoboyIds.includes(motoboy.id)?'Confirmada':'Não selecionado':'Sem registro'} label="Presença / atividade" />
          </div>
        </button>
        {isOwner&&pendingIds.has(motoboy.id)&&<div className="flex justify-end border-t border-zinc-800/75 px-3 py-2"><button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(`/motoboys/acerto?id=${encodeURIComponent(motoboy.id)}&date=${encodeURIComponent(dateKey)}`,true))} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/[.06] px-3 text-[11px] font-bold text-amber-200"><Wallet size={14}/> Acerto pendente</button></div>}
        </div>)}
      {filtered.length === 0 && <OperationEmptyState sourceCount={motoboys.length}><div className="dfl-empty"><Bike className="mx-auto text-zinc-700" /><p className="mt-3 text-sm text-zinc-500">Nenhum entregador encontrado.</p></div></OperationEmptyState>}
    </div>
  </div>;
}

function Metric({icon: Icon, value, label}: {icon: typeof Bike; value: number; label: string}) {
  return <div className="min-w-0"><p className="flex items-center gap-1.5 text-lg font-black leading-none text-zinc-50"><Icon size={14} className="shrink-0 text-emerald-400" />{value}</p><p className="mt-1 text-[10px] leading-tight text-zinc-500">{label}</p></div>;
}
function Small({value, label}: {value: string; label: string}) {
  return <div><p className="break-words text-xs font-bold text-zinc-200">{value}</p><p className="text-[10px] leading-tight text-zinc-500">{label}</p></div>;
}
