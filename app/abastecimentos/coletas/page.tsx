'use client';
import {useMemo,useState} from 'react';
import {Search,Truck,CheckCircle2} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {useAppStore} from '@/store/useAppStore';
import {isSuperadminUid} from '@/lib/access/roles';
import {pickupRouteProjection} from '@/lib/operation/stock-freight';
import {StockPickupRoutes} from '@/components/stock-supplies/StockPickupRoutes';
import {PageHeader} from '@/components/layout/PageHeader';
import {CreateAction} from '@/components/layout/CreateAction';
import {FilterSheet,FilterTrigger} from '@/components/ui/FilterSheet';
import {useFilterDraft} from '@/hooks/useFilterDraft';
import {PremiumChoicePicker} from '@/components/ui/PremiumChoicePicker';
import {temporalTouch} from '@/components/ui/TemporalSelectionSheet';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
type Filter={status:'all'|'active'|'history';driver:string;month:string};
const initial:Filter={status:'all',driver:'',month:''};
const norm=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
export default function CollectionsPage(){
 const router=useRouter(),supplies=useAppStore(s=>s.stockSupplies),drivers=useAppStore(s=>s.motoboys),uid=useAppStore(s=>s.user?.uid),ready=useAppStore(s=>s.hasHydrated);
 const owner=isSuperadminUid(uid);
 const [query,setQuery]=useState(''),[filter,setFilter]=useState<Filter>(initial),[limit,setLimit]=useState(20);
 const filterDraft=useFilterDraft(filter);
 const rows=useMemo(()=>supplies.map(pickupRouteProjection).filter((r):r is NonNullable<typeof r>=>r!==null).sort((a,b)=>b.date.localeCompare(a.date)||a.supplier.localeCompare(b.supplier,'pt-BR')),[supplies]);
 const months=useMemo(()=>[...new Set(rows.map(r=>r.date.slice(0,7)))],[rows]);
 const select=(f:Filter)=>rows.filter(r=>(f.status==='all'||(f.status==='history'?r.received:!r.received))&&(!f.driver||r.motoboyId===f.driver)&&(!f.month||r.date.startsWith(f.month))&&(!query.trim()||norm(r.supplier+' '+r.motoboyName).includes(norm(query.trim()))));
 const visible=select(filter),active=visible.filter(r=>!r.received),history=visible.filter(r=>r.received);
 const count=Number(filter.status!=='all')+Number(Boolean(filter.driver))+Number(Boolean(filter.month));
 const apply=(f:Filter)=>{setFilter(f);setLimit(20);};
 return <main className="dfl-page min-w-0">
 <PageHeader title="Coletas" subtitle="Abastecimento e fornecedores" to="/loja" tone="sky" action={owner?<CreateAction label="Nova coleta" onClick={()=>{temporalTouch();router.push(withCurrentOperationalReturnTo('/abastecimentos/novo?collection=1',true));}} kind="bike" tone="sky" compact/>:undefined}/>
 <div className="grid grid-cols-2 gap-2">
 <button type="button" aria-pressed={filter.status==='active'} onClick={()=>apply({...filter,status:filter.status==='active'?'all':'active'})} className="min-h-20 rounded-2xl border border-sky-500/25 bg-sky-500/[.05] p-3 text-left"><Truck size={19} className="text-sky-300"/><b className="mt-1 block text-xl">{select({...filter,status:'active'}).length}</b><span className="text-xs text-zinc-400">Em andamento</span></button>
 <button type="button" aria-pressed={filter.status==='history'} onClick={()=>apply({...filter,status:filter.status==='history'?'all':'history'})} className="min-h-20 rounded-2xl border border-emerald-500/25 bg-emerald-500/[.05] p-3 text-left"><CheckCircle2 size={19} className="text-emerald-300"/><b className="mt-1 block text-xl">{select({...filter,status:'history'}).length}</b><span className="text-xs text-zinc-400">Recebidas</span></button>
 </div>
 <div className="flex min-w-0 items-center gap-2"><label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3"><Search size={17} className="shrink-0 text-zinc-500"/><input value={query} onChange={e=>{setQuery(e.target.value);setLimit(20);}} placeholder="Buscar fornecedor ou motoboy" aria-label="Buscar coletas" className="min-h-11 min-w-0 flex-1 bg-transparent text-xs outline-none"/></label><FilterTrigger count={count} onClick={filterDraft.begin}/></div>
 {filterDraft.open&&<FilterSheet title="Filtrar coletas" onClose={filterDraft.cancel} preview={select(filterDraft.value).length+' coletas neste recorte'}>
 <PremiumChoicePicker label="Situação" value={filterDraft.value.status} onChange={value=>filterDraft.patch({status:value as Filter['status']})} options={[{value:'all',label:'Todas'},{value:'active',label:'Em andamento'},{value:'history',label:'Recebidas'}]}/>
 <PremiumChoicePicker label="Motoboy" value={filterDraft.value.driver} onChange={driver=>filterDraft.patch({driver})} options={[{value:'',label:'Todos'},...drivers.map(d=>({value:d.id,label:d.name}))]}/>
 <PremiumChoicePicker label="Período" value={filterDraft.value.month} onChange={month=>filterDraft.patch({month})} options={[{value:'',label:'Todo histórico disponível'},...months.map(month=>({value:month,label:month.split('-').reverse().join('/')}))]}/>
 <div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>filterDraft.patch(initial)} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-bold">Limpar</button><button type="button" onClick={()=>filterDraft.apply(apply)} className="min-h-11 rounded-xl bg-sky-500 text-xs font-black text-zinc-950">Aplicar</button></div>
 </FilterSheet>}
 <div className="flex items-center justify-between gap-2 text-xs text-zinc-400"><p role="status">{ready?visible.length+' coletas encontradas':'Carregando registros…'}</p>{(count>0||query)&&<button type="button" onClick={()=>{setQuery('');apply(initial);}} className="min-h-10 text-sky-300">Limpar seleção</button>}</div>
 <StockPickupRoutes rows={active} scope="collections-list" section="active"/>
 <StockPickupRoutes rows={history.slice(0,limit)} scope="collections-list" section="history"/>
 {history.length>limit&&<button type="button" onClick={()=>setLimit(v=>v+20)} className="min-h-11 rounded-xl border border-zinc-800 text-xs font-bold">Mostrar mais · {limit} de {history.length}</button>}
 {ready&&!visible.length&&<div className="rounded-2xl border border-dashed border-zinc-800 p-5 text-center text-xs text-zinc-400"><Truck size={24} className="mx-auto mb-2 text-zinc-500"/>{rows.length?'Nenhuma coleta neste filtro.':'Nenhuma coleta cadastrada.'}</div>}
 </main>;
}
