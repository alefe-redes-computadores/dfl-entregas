'use client';
import {useMemo,useState} from 'react';
import {BadgeDollarSign,Search,Store,TrendingDown,ChevronDown} from 'lucide-react';
import {PageHeader} from '@/components/layout/PageHeader';
import {useAppStore} from '@/store/useAppStore';
import {buildStockPriceInsights} from '@/lib/stock-pricing';
import {normalizedCostDisplay} from '@/lib/stock-commercial-display';
import {stockProductCategory,stockCategoryOrder} from '@/lib/stock-categories';
import {FilterSheet,FilterTrigger} from '@/components/ui/FilterSheet';
import {useFilterDraft} from '@/hooks/useFilterDraft';
import {PremiumChoicePicker} from '@/components/ui/PremiumChoicePicker';
const normalize=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
type PriceFilter={category:string;confidence:'all'|'baixa'|'média'|'alta'};
const initial:PriceFilter={category:'',confidence:'all'};
export default function PricesPage(){
 const products=useAppStore(s=>s.stockProducts),supplies=useAppStore(s=>s.stockSupplies),suppliers=useAppStore(s=>s.stockSuppliers);
 const ready=useAppStore(s=>s.hasHydrated);
 const [query,setQuery]=useState(''),[filter,setFilter]=useState<PriceFilter>(initial),[visibleCount,setVisibleCount]=useState(12);
 const draft=useFilterDraft(filter);
 const insights=useMemo(()=>buildStockPriceInsights(products,supplies,suppliers),[products,supplies,suppliers]);
 const categories=useMemo(()=>[...new Set(insights.map(i=>stockProductCategory(i.product.name,i.product.category)))].sort((a,b)=>stockCategoryOrder(a)-stockCategoryOrder(b)||a.localeCompare(b,'pt-BR')),[insights]);
 const select=(f:PriceFilter)=>insights.filter(i=>(!query.trim()||normalize(i.product.name).includes(normalize(query.trim())))&&(!f.category||stockProductCategory(i.product.name,i.product.category)===f.category)&&(f.confidence==='all'||i.confidence===f.confidence));
 const filtered=select(filter);
 const apply=(next:PriceFilter)=>{setFilter(next);setVisibleCount(12);};
 return <main className="dfl-page min-w-0">
 <PageHeader title="Inteligência de preços" subtitle="Comparações por unidade real" to="/estoque"/>
 <section className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[.05] p-3"><div className="flex items-center gap-3"><BadgeDollarSign size={22} className="shrink-0 text-emerald-400"/><div className="min-w-0"><p className="text-sm font-black">{insights.length} {insights.length===1?'produto':'produtos'} com histórico</p><p className="mt-1 text-xs text-zinc-400">Preços de compras registradas, não ofertas atuais.</p></div></div><details className="mt-2 text-xs text-zinc-400"><summary className="min-h-10 cursor-pointer text-emerald-300">Como os preços são comparados?</summary>A mediana reduz distorções de compras fora do padrão. A confiança cresce com a amostra.</details></section>
 <div className="flex min-w-0 items-center gap-2"><label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3"><Search size={16} className="shrink-0 text-zinc-500"/><input aria-label="Buscar produto" value={query} onChange={e=>{setQuery(e.target.value);setVisibleCount(12);}} placeholder="Buscar produto" className="min-h-11 min-w-0 flex-1 bg-transparent text-xs outline-none"/></label><FilterTrigger count={Number(Boolean(filter.category))+Number(filter.confidence!=='all')} onClick={draft.begin}/></div>
 {draft.open&&<FilterSheet title="Filtrar preços" onClose={draft.cancel} preview={select(draft.value).length+' produtos encontrados'}><PremiumChoicePicker label="Categoria" value={draft.value.category} onChange={category=>draft.patch({category})} options={[{value:'',label:'Todas'},...categories.map(value=>({value,label:value}))]}/><PremiumChoicePicker label="Confiança do histórico" value={draft.value.confidence} onChange={value=>draft.patch({confidence:value as PriceFilter['confidence']})} options={[{value:'all',label:'Todas'},{value:'alta',label:'Alta'},{value:'média',label:'Média'},{value:'baixa',label:'Baixa'}]}/><div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>draft.patch(initial)} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-bold">Limpar</button><button type="button" onClick={()=>draft.apply(apply)} className="min-h-11 rounded-xl bg-emerald-500 text-xs font-black text-zinc-950">Aplicar</button></div></FilterSheet>}
 <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400"><p role="status">{ready?filtered.length+' de '+insights.length+' produtos':'Carregando histórico…'}</p>{(query||filter.category||filter.confidence!=='all')&&<button type="button" onClick={()=>{setQuery('');apply(initial);}} className="min-h-10 font-bold text-emerald-300">Limpar filtros</button>}</div>
 <div className="space-y-2">{filtered.slice(0,visibleCount).map(i=><details key={i.product.id} className="group rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3"><summary className="flex min-h-12 cursor-pointer list-none items-center gap-2"><div className="min-w-0 flex-1"><p className="break-words text-sm font-black text-zinc-100">{i.product.name}</p><p className="mt-1 text-[11px] text-zinc-400">{i.samples} {i.samples===1?'compra':'compras'} · confiança {i.confidence}</p></div><div className="shrink-0 text-right"><p className="text-[10px] text-zinc-400">Último preço</p><p className="text-xs font-bold text-emerald-300">{normalizedCostDisplay(i.product,i.latest).label}</p></div><ChevronDown size={16} className="shrink-0 text-zinc-500 group-open:rotate-180"/></summary><div className="mt-2 space-y-2 border-t border-zinc-800 pt-3"><div className="grid grid-cols-3 gap-2"><Metric label="Último" value={normalizedCostDisplay(i.product,i.latest).label}/><Metric label="Mediana" value={normalizedCostDisplay(i.product,i.median).label}/><Metric label="Menor" value={normalizedCostDisplay(i.product,i.lowest).label}/></div><p className="flex items-start gap-2 text-xs text-zinc-400"><Store size={15} className="shrink-0 text-amber-400"/> <span className="min-w-0 break-words">Melhor histórico: <b className="text-zinc-200">{i.bestSupplier||'Não informado'}</b></span></p>{Boolean(i.savingPercent)&&<p className="flex gap-2 text-xs text-emerald-300"><TrendingDown size={14} className="shrink-0"/>{i.savingPercent!.toFixed(0)}% de diferença histórica. Não é economia garantida.</p>}</div></details>)}</div>
 {filtered.length>visibleCount&&<button type="button" onClick={()=>setVisibleCount(v=>v+12)} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-bold">Mostrar mais · {Math.min(visibleCount,filtered.length)} de {filtered.length}</button>}
 {ready&&!filtered.length&&<p className="rounded-2xl border border-dashed border-zinc-800 p-5 text-center text-xs text-zinc-400">{insights.length?'Nenhum produto neste recorte.':'Ainda não há compras comparáveis.'}</p>}
 </main>;
}
function Metric({label,value}:{label:string;value:string}){return <div className="min-w-0 rounded-xl bg-zinc-950/60 p-2"><p className="text-[10px] text-zinc-400">{label}</p><p className="mt-1 break-words text-[11px] font-black text-zinc-200">{value}</p></div>}
