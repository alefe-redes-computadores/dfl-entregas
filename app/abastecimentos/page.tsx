// app/abastecimentos/page.tsx
'use client';
import { operationalBackTarget } from '@/lib/native/navigation';
import {PendingStockPurchases} from '@/components/stock-supplies/PendingStockPurchases';
import {SearchEverywhere} from '@/components/layout/SearchEverywhere';
import {OperationEmptyState} from '@/components/operation/OperationEmptyState';
import {useFilterDraft} from '@/hooks/useFilterDraft';
import {FilterSheet,FilterTrigger} from '@/components/ui/FilterSheet';
import {CreateAction} from '@/components/layout/CreateAction';
import { PageHeader } from '@/components/layout/PageHeader';

import { useCallback, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  PackageOpen,

  Search,
  X,
  UserRound,
  Wallet,
  Boxes,
} from 'lucide-react';
import { ContextualAssistantCard } from '@/components/assistant/ContextualAssistantCard';
import { receivingContextSignals } from '@/lib/operation/contextual-signals';
import { useAppStore } from '@/store/useAppStore';
import { StockSupplierIcon } from '@/components/stock-supplies/StockSupplierIcon';
import {
  buildStockSupplyMetrics,
  money,
  supplyStatusLabel,
  supplyDate,
  supplyTotal,
} from '@/lib/stock-supply';
import type { StockSupply, StockSupplyStatus } from '@/types';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';

const monthKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    '0',
  )}`;

const dayKey = (item: StockSupply) => {
  const date = supplyDate(item);
  return `${date.getFullYear()}-${String(
    date.getMonth() + 1,
  ).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const todayKey = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(
    date.getMonth() + 1,
  ).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const dayLabel = (key: string) => {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Hoje';
  if (date.toDateString() === yesterday.toDateString()) return 'Ontem';

  return date.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  });
};

export default function StockSuppliesPage() {
  const router = useRouter();
  const supplies = useAppStore((state) => state.stockSupplies);
  const suppliers = useAppStore((state) => state.stockSuppliers);
  const suppliersById = useMemo(() => {
    const index = new Map<string, (typeof suppliers)[number]>();
    for (const supplier of suppliers) if (!index.has(supplier.id)) index.set(supplier.id, supplier);
    return index;
  }, [suppliers]);

  const [month, setMonth] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [allHistory,setAllHistory]=useState(false);
  const resultsRef=useRef<HTMLElement>(null);
  const scrollResults=()=>requestAnimationFrame(()=>resultsRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));
  const [status, setStatus] = useState<StockSupplyStatus | 'todos'>('todos');
  const [buyer, setBuyer] = useState('todos');
  const [supplierFilter, setSupplierFilter] = useState('todos');
  const filterDraft=useFilterDraft({status,buyer,supplierFilter});
  const filtersOpen=filterDraft.open;
  const [actionOnly, setActionOnly] = useState(false);
  const [expandedDays, setExpandedDays] = useState<
    Record<string, boolean>
  >(() => ({ [todayKey()]: true }));

  const monthly = useMemo(
    () =>
      allHistory ? supplies : supplies.filter(
        (item) =>
          monthKey(supplyDate(item)) === monthKey(month),
      ),
    [month, supplies, allHistory],
  );

  const normalizedQuery = query
    .trim()
    .toLocaleLowerCase('pt-BR');

  const selectSupplies=useCallback(
    ({status,buyer,supplierFilter}:typeof filterDraft.value) =>
      (actionOnly ? supplies : monthly)
        .filter((item) => {
          // Filtre primeiro pelos campos baratos. A montagem do texto
          // de todos os itens só acontece quando existe busca digitada.
          if (status !== 'todos' && item.status !== status) return false;
          if (actionOnly && !['solicitado','em_compra','recebido'].includes(item.status)) return false;
          if (buyer !== 'todos' && item.purchaser_name !== buyer) return false;
          if (supplierFilter !== 'todos' && item.supplier !== supplierFilter) return false;
          if (!normalizedQuery) return true;
          const haystack = `${item.supplier || ''} ${
            item.purchaser_name || ''
          } ${item.items.map((current) => current.name).join(' ')}`.toLocaleLowerCase('pt-BR');
          return haystack.includes(normalizedQuery);
        }),
    [actionOnly, monthly, normalizedQuery, supplies],
  );
  const filtered=useMemo(()=>selectSupplies({status,buyer,supplierFilter}).sort((a,b)=>supplyDate(b).getTime()-supplyDate(a).getTime()),[selectSupplies,status,buyer,supplierFilter]);
  const draftPreview=useMemo(()=>!filterDraft.open?null:filterDraft.dirty?selectSupplies(filterDraft.value).length:filtered.length,[filterDraft.open,filterDraft.dirty,filterDraft.value,selectSupplies,filtered.length]);

  const days = useMemo(
    () =>
      Object.entries(
        filtered.reduce<Record<string, StockSupply[]>>(
          (all, item) => {
            (all[dayKey(item)] ||= []).push(item);
            return all;
          },
          {},
        ),
      ).sort(([a], [b]) => b.localeCompare(a)),
    [filtered],
  );

  const metrics = useMemo(
    () => buildStockSupplyMetrics(monthly),
    [monthly],
  );
  const openWork = useMemo(() => buildStockSupplyMetrics(supplies), [supplies]);

  const moveMonth = (direction: number) => {
    setAllHistory(false);
    setMonth(
      (value) =>
        new Date(
          value.getFullYear(),
          value.getMonth() + direction,
          1,
        ),
    );
  };

  const buyers = useMemo(
    () => [...new Set(monthly.map((item) => item.purchaser_name).filter((value): value is string => Boolean(value)))].sort((a,b)=>a.localeCompare(b,'pt-BR')),
    [monthly],
  );
  const supplierNames = useMemo(
    () => [...new Set(monthly.map((item) => item.supplier).filter((value): value is string => Boolean(value)))].sort((a,b)=>a.localeCompare(b,'pt-BR')),
    [monthly],
  );
  const selectMetric=(pending:boolean)=>{setActionOnly(pending);setStatus('todos');setBuyer('todos');setSupplierFilter('todos');setQuery('');setExpandedDays({});scrollResults();};
  const activeFilterCount =
    Number(actionOnly) +
    Number(status !== 'todos') +
    Number(buyer !== 'todos') +
    Number(supplierFilter !== 'todos');
  const hasActiveSearch =
    Boolean(normalizedQuery) ||
    activeFilterCount > 0 ||
    actionOnly;

  return (
    <div className="dfl-page">
      <PageHeader title="Compras" eyebrow="Histórico de aquisição" tone="amber" to="/loja" onBack={()=>router.replace(operationalBackTarget(window.location.pathname,window.location.search)||'/loja')} globalSearch={false} action={<div className="flex items-center gap-2"><button type="button" aria-label="Estoque" title="Estoque" onClick={()=>router.push('/estoque')} className="grid h-11 w-11 place-items-center rounded-xl border border-emerald-500/25 text-emerald-300"><Boxes size={17}/></button><CreateAction compact label="Nova compra" href="/abastecimentos/novo" tone="amber" kind="purchase"/></div>}/>

      <ContextualAssistantCard scope="compras" signals={receivingContextSignals({awaiting:supplies.filter(s=>s.status==='recebido'&&!s.stock_integrated_at&&!s.stock_reversed_at).length})} onAction={()=>selectMetric(true)}/>

      <PendingStockPurchases supplies={supplies} open={href=>router.push(href)} />

      <section className="flex items-center justify-between rounded-[20px] border border-zinc-800 bg-zinc-900/50 px-3 py-2">
        <button
          onClick={() => moveMonth(-1)}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-800 text-zinc-400"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="text-center">
          <CalendarDays
            size={16}
            className="mx-auto text-amber-400"
          />
          <p className="mt-1 font-black first-letter:uppercase text-zinc-100">
            {month.toLocaleDateString('pt-BR', {
              month: 'long',
              year: 'numeric',
            })}
          </p>
        </div>
        <button
          onClick={() => moveMonth(1)}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-800 text-zinc-400"
        >
          <ChevronRight size={18} />
        </button>
      </section>

      <div className="flex gap-2" role="group" aria-label="Período das compras"><button type="button" aria-pressed={!allHistory} onClick={()=>setAllHistory(false)} className={`min-h-10 flex-1 rounded-xl border text-xs font-bold ${!allHistory?'border-amber-500/35 text-amber-300':'border-zinc-700 text-zinc-400'}`}>Mês selecionado</button><button type="button" aria-pressed={allHistory} onClick={()=>setAllHistory(true)} className={`min-h-10 flex-1 rounded-xl border text-xs font-bold ${allHistory?'border-amber-500/35 text-amber-300':'border-zinc-700 text-zinc-400'}`}>Todo histórico</button></div>
      {(metrics.count > 0 || actionOnly || openWork.pendingCount + openWork.uncheckedCount > 0) && (
        <section className="grid grid-cols-2 gap-2 rounded-[24px] border border-zinc-800/70 bg-zinc-900/25 p-2">
          <CompactMetric
            label={allHistory?'Gasto no histórico':'Gasto no mês'}
            value={money(metrics.totalAmount)}
            onClick={() => selectMetric(false)}
          />

          <CompactMetric
            label="Compras"
            value={String(metrics.count)}
            onClick={() => selectMetric(false)}
          />

          <CompactMetric
            label="Itens"
            value={String(metrics.itemCount)}
            onClick={() => selectMetric(false)}
          />

          <CompactMetric
            label="Aguardando ação"
            value={String(
              openWork.pendingCount +
              openWork.uncheckedCount
            )}
            alert={
              openWork.pendingCount +
                openWork.uncheckedCount >
              0
            }
            active={actionOnly}
            onClick={() => selectMetric(!actionOnly)}
          />
        </section>
      )}
      {openWork.pendingCount + openWork.uncheckedCount > 0 && <p className="px-1 text-[11px] leading-relaxed text-zinc-400">
        {[openWork.pendingCount ? `${openWork.pendingCount} ${openWork.pendingCount === 1 ? 'compra futura ou em andamento' : 'compras futuras ou em andamento'} (ainda fora do estoque)` : '', openWork.uncheckedCount ? `${openWork.uncheckedCount} ${openWork.uncheckedCount === 1 ? 'recebida por conferir' : 'recebidas por conferir'}` : ''].filter(Boolean).join(' · ')}
      </p>}

      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            size={19}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600"
          />
          <input
            value={query}
            onChange={(event) => {setQuery(event.target.value);setExpandedDays({});}}
            placeholder="Buscar compra" aria-label="Buscar por produto, fornecedor ou comprador"
            className="dfl-search pl-11 pr-4 focus:border-amber-500/50"
          />
        </div>
        <FilterTrigger label="Filtros" count={activeFilterCount} onClick={filterDraft.begin} />
      </div>
      <SearchEverywhere query={query} />
      {(activeFilterCount > 0 || actionOnly) && (
          <button
            type="button"
            onClick={() => {
              setStatus('todos');
              setBuyer('todos');
              setSupplierFilter('todos');
              setActionOnly(false);
            }}
            className="min-h-10 self-start rounded-[16px] px-3 text-[11px] font-black text-zinc-600"
          >
            Limpar
          </button>
        )}

      {filtersOpen && (
        <FilterSheet title="Filtrar compras" onClose={filterDraft.cancel} preview={draftPreview===null?null:draftPreview+' '+(draftPreview===1?'compra':'compras')}>
            <PurchaseFilter label="Situação" value={filterDraft.value.status} setValue={value=>filterDraft.patch({status:value as StockSupplyStatus|'todos'})} options={[
              ['todos','Todas'],['solicitado','Solicitado'],['em_compra','Em compra'],['recebido','Recebido'],['conferido','Conferido']
            ]} />
            <PurchaseFilter label="Comprador" value={filterDraft.value.buyer} setValue={value=>filterDraft.patch({buyer:value})} options={[['todos','Todos'],...buyers.map((value)=>[value,value] as [string,string])]} />
            <PurchaseFilter label="Fornecedor" value={filterDraft.value.supplierFilter} setValue={value=>filterDraft.patch({supplierFilter:value})} options={[['todos','Todos'],...supplierNames.map((value)=>[value,value] as [string,string])]} />

            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" onClick={()=>filterDraft.patch({status:'todos',buyer:'todos',supplierFilter:'todos'})} className="h-12 rounded-xl border border-zinc-800 text-xs font-black text-zinc-500">Limpar</button>
              <button type="button" onClick={()=>filterDraft.apply(next=>{setStatus(next.status);setBuyer(next.buyer);setSupplierFilter(next.supplierFilter);setExpandedDays({});scrollResults();})} className="h-12 text-xs rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60">Aplicar</button>
            </div>
        </FilterSheet>
      )}

      <section ref={resultsRef} className="space-y-3 scroll-mt-24">
        <div role="status" aria-live="polite" className={activeFilterCount || actionOnly || query.trim() ? "rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300" : "sr-only"}>{actionOnly?'Todos os meses':allHistory?'Histórico disponível':'Mês selecionado'} · {filtered.length} {filtered.length===1?'compra':'compras'}{actionOnly?' · Aguardando ação':''}{status!=='todos'?` · ${status}`:''}{buyer!=='todos'?' · Comprador filtrado':''}{supplierFilter!=='todos'?' · Fornecedor filtrado':''}{normalizedQuery?' · Busca ativa':''}</div>
        {days.map(([key, items]) => {
          const pending = items.filter(
            (item) => ['solicitado','em_compra','recebido'].includes(item.status),
          ).length;
          const open = expandedDays[key] ?? (hasActiveSearch || key === todayKey());
          const dayTotal = items.reduce(
            (sum, item) => sum + supplyTotal(item),
            0,
          );

          const isToday = key === todayKey();

          return (
            <section
              key={key}
              className={`overflow-hidden rounded-[24px] border ${
                isToday
                  ? 'border-emerald-500/25 bg-emerald-500/[.045]'
                  : 'border-zinc-800 bg-zinc-900/40'
              }`}
            >
              <button
                onClick={() =>
                  setExpandedDays((value) => ({
                    ...value,
                    [key]: !open,
                  }))
                }
                className="flex w-full items-center gap-3 p-4 text-left"
              >
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                  isToday
                    ? 'bg-emerald-500/10 text-emerald-400'
                    : 'bg-amber-500/10 text-amber-400'
                }`}>
                  <CalendarDays size={17} />
                </span>

                <div className="min-w-0 flex-1">
                  <h2 className={`font-heading text-sm font-black first-letter:uppercase ${
                    isToday ? 'text-emerald-300' : 'text-zinc-200'
                  }`}>
                    {dayLabel(key)}
                    {isToday && (
                      <span className="ml-2 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-400">
                        atual
                      </span>
                    )}
                  </h2>
                  <p className="mt-1 text-[11px] font-bold text-zinc-600">
                    {items.length}{' '}
                    {items.length === 1 ? 'compra' : 'compras'} ·{' '}
                    {money(dayTotal)}
                    {pending
                      ? ` · ${pending} aguardando ação`
                      : ''}
                  </p>
                </div>

                <ChevronDown
                  size={18}
                  className={`shrink-0 text-zinc-600 transition-transform ${
                    open ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {open && (
                <div className="border-t border-zinc-800/70">
                  {items.map((item) => (
                    <button
                      key={item.id}
                      onClick={() =>
                        router.push(
                          `/abastecimentos/detalhes?id=${item.id}`,
                        )
                      }
                      className="flex w-full items-center gap-3 border-b border-zinc-800/70 p-4 text-left last:border-0 active:bg-zinc-800/50"
                    >
                      <StockSupplierIcon supplier={suppliersById.get(item.supplier_id || '')} />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-black text-zinc-200">
                            {item.supplier || 'Compra de estoque'}
                          </p>
                          <span className="shrink-0 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-black text-amber-400">
                            {supplyStatusLabel(item.status)}
                          </span>
                        </div>

                        <p className="mt-1 truncate text-[11px] text-zinc-500">
                          {item.items
                            .slice(0, 2)
                            .map((current) => current.name)
                            .join(' • ')}
                          {item.items.length > 2
                            ? ` +${item.items.length - 2}`
                            : ''}
                        </p>

                        <p className="mt-1 text-[11px] text-zinc-700">
                          {supplyDate(item).toLocaleTimeString(
                            'pt-BR',
                            {
                              hour: '2-digit',
                              minute: '2-digit',
                            },
                          )}{' '}
                          · {item.items.length}{' '}
                          {item.items.length === 1 ? 'item' : 'itens'}
                          {item.status === 'em_compra'
                            ? ' · compra em andamento'
                            : item.status === 'recebido'
                              ? ' · aguardando conferência'
                              : item.stock_integrated_at
                                ? ' · estoque atualizado'
                                : ''}
                        </p>
                      </div>

                      <p className="shrink-0 text-xs font-black text-emerald-400">
                        {money(supplyTotal(item))}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </section>
          );
        })}

        {!days.length && (
          <OperationEmptyState sourceCount={supplies.length}><div className="dfl-empty">
            <PackageOpen
              size={34}
              className="mx-auto text-zinc-700"
            />
            <p className="mt-3 text-sm font-bold text-zinc-400">
              Nenhuma compra encontrada
            </p>
          </div></OperationEmptyState>
        )}
      </section>
    </div>
  );
}

function CompactMetric({
  label,
  value,
  alert = false,
  active = false,
  onClick,
}: {
  label: string;
  value: string;
  alert?: boolean;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border px-3.5 py-3 text-left transition active:scale-[.98] ${
        active
          ? 'border-amber-500/50 bg-amber-500/10'
          : alert
            ? 'border-amber-500/25 bg-amber-500/[.055]'
            : 'border-zinc-800 bg-zinc-900/45'
      }`}
    >
      <p
        className={`text-[11px] font-bold ${
          alert || active
            ? 'text-amber-400'
            : 'text-zinc-600'
        }`}
      >
        {label}
      </p>

      <p className="mt-1 truncate text-base font-black text-zinc-100">
        {value}
      </p>
    </button>
  );
}
function Metric({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: typeof Wallet;
}) {
  return (
    <div className="rounded-[24px] border border-zinc-800 bg-zinc-900/45 p-4">
      <Icon size={15} className="text-amber-400" />
      <p className="mt-3 truncate font-heading text-lg font-black text-zinc-100">
        {value}
      </p>
      <p className="mt-1 text-[11px] font-bold text-zinc-600">
        {label}
      </p>
    </div>
  );
}

function PurchaseFilter({label,value,setValue,options}:{label:string;value:string;setValue:(value:string)=>void;options:[string,string][]}) {
  return <div className="mt-4"><span className="mb-1.5 block text-[11px] font-black text-zinc-600">{label}</span><PremiumChoicePicker label={label} value={value} onChange={setValue} options={options.map(([key,name])=>({value:key,label:name}))}/></div>;
}
