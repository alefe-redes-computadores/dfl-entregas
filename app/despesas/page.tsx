'use client';
import { operationalBackTarget } from '@/lib/native/navigation';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { ExpenseDetailSheet, expenseSource } from '@/components/expenses/ExpenseDetailSheet';
import {OperationEmptyState} from '@/components/operation/OperationEmptyState';
import {useFilterDraft} from '@/hooks/useFilterDraft';
import {FilterSheet,FilterTrigger} from '@/components/ui/FilterSheet';
import { PageHeader } from '@/components/layout/PageHeader';

import { useCallback, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Bike,
  BriefcaseBusiness,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Ellipsis,
  FileDown,
  Pencil,
  Plus,
  Package,
  PieChart,
  ReceiptText,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
  Truck,
  UserRound,
  Utensils,
  Wrench,
} from 'lucide-react';
import { toast } from '@/lib/operational-toast';

import { useAppStore } from '@/store/useAppStore';
import type { OperationalExpense, OperationalExpenseType } from '@/types';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';
import { exportTextReportPdf } from '@/lib/reports/text-report-pdf';

const money = (value: number) =>
  value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });

const META: Record<
  OperationalExpenseType,
  { label: string; Icon: typeof Bike; tone: string; iconTone: string }
> = {
  motoboy: {
    label: 'Motoboy',
    Icon: Bike,
    tone: 'border-sky-500/20 bg-sky-500/[.04]',
    iconTone: 'bg-sky-500/10 text-sky-400',
  },
  frete: {
    label: 'Frete',
    Icon: Truck,
    tone: 'border-violet-500/20 bg-violet-500/[.04]',
    iconTone: 'bg-violet-500/10 text-violet-400',
  },
  manutencao: {
    label: 'Manutenção',
    Icon: Wrench,
    tone: 'border-amber-500/20 bg-amber-500/[.04]',
    iconTone: 'bg-amber-500/10 text-amber-400',
  },
  taxa: {
    label: 'Taxa',
    Icon: ReceiptText,
    tone: 'border-rose-500/20 bg-rose-500/[.04]',
    iconTone: 'bg-rose-500/10 text-rose-400',
  },
  alimentacao: {
    label: 'Alimentação',
    Icon: Utensils,
    tone: 'border-orange-500/20 bg-orange-500/[.04]',
    iconTone: 'bg-orange-500/10 text-orange-400',
  },
  servico: {
    label: 'Serviço',
    Icon: BriefcaseBusiness,
    tone: 'border-indigo-500/20 bg-indigo-500/[.04]',
    iconTone: 'bg-indigo-500/10 text-indigo-400',
  },
  material: {
    label: 'Material',
    Icon: Package,
    tone: 'border-emerald-500/20 bg-emerald-500/[.04]',
    iconTone: 'bg-emerald-500/10 text-emerald-400',
  },
  outro: {
    label: 'Outro',
    Icon: Ellipsis,
    tone: 'border-zinc-800 bg-zinc-900/45',
    iconTone: 'bg-zinc-800 text-zinc-400',
  },
};

type SourceFilter = 'todas' | 'manual' | 'motoboy_settlement';

const monthKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

const dayKey = (value: string) => {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const dayLabel = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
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

export default function ExpensesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const expenses = useAppStore((state) => state.operationalExpenses);
  const motoboys = useAppStore((state) => state.motoboys);
  const remove = useAppStore((state) => state.deleteOperationalExpense);

  const [month, setMonth] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [type, setType] = useState<OperationalExpenseType | 'todas'>('todas');
  const [source, setSource] = useState<SourceFilter>(
    searchParams.get('source') === 'motoboy_settlement' ? 'motoboy_settlement' : 'todas',
  );
  const [motoboyFilter, setMotoboyFilter] = useState(searchParams.get('motoboy') || 'todos');
  const filterDraft=useFilterDraft({type,source,motoboyFilter});
  const filtersOpen=filterDraft.open;
  const [analyticsOpen,setAnalyticsOpen]=useState(false);
  const [pendingDelete, setPendingDelete] = useState<OperationalExpense | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [detail, setDetail] = useState<OperationalExpense | null>(null);

  const monthly = useMemo(() => {
    const selectedMonth = monthKey(month);
    return expenses.filter((item) => monthKey(new Date(item.occurred_at)) === selectedMonth);
  }, [expenses, month]);

  const selectExpenses=useCallback(({type,source,motoboyFilter}:typeof filterDraft.value) => {
    const term = query.trim().toLocaleLowerCase('pt-BR');
    return monthly
      .filter((item) => type === 'todas' || item.type === type)
      .filter(
        (item) =>
          source === 'todas' ||
          (item.source_kind || 'manual') === source,
      )
      .filter((item) => motoboyFilter === 'todos' || item.motoboy_id === motoboyFilter)
      .filter((item) => {
        if (!term) return true;
        return [
          item.description,
          item.motoboy_name,
          item.observation,
          META[item.type]?.label,
        ]
          .filter(Boolean)
          .join(' ')
          .toLocaleLowerCase('pt-BR')
          .includes(term);
      });
  }, [monthly, query]);
  const filtered=useMemo(()=>{
    const sortedByDate = new WeakMap<OperationalExpense, number>();
    const timestamp = (item: OperationalExpense) => {
      if (!sortedByDate.has(item)) sortedByDate.set(item, new Date(item.occurred_at).getTime());
      return sortedByDate.get(item) || 0;
    };
    return selectExpenses({type,source,motoboyFilter}).sort((a,b)=>timestamp(b)-timestamp(a));
  },[selectExpenses,type,source,motoboyFilter]);
  const draftPreview=useMemo(()=>!filterDraft.open?null:filterDraft.dirty?selectExpenses(filterDraft.value).length:filtered.length,[filterDraft.open,filterDraft.dirty,filterDraft.value,selectExpenses,filtered.length]);

  const grouped = useMemo(
    () =>
      Object.entries(
        filtered.reduce<Record<string, OperationalExpense[]>>((acc, item) => {
          (acc[dayKey(item.occurred_at)] ||= []).push(item);
          return acc;
        }, {}),
      ).sort(([a], [b]) => b.localeCompare(a)),
    [filtered],
  );

  const analytics = useMemo(() => {
    const total = monthly.reduce((sum, item) => sum + item.amount, 0);
    const byType = monthly.reduce<Record<string, number>>((acc, item) => {
      const type = META[item.type] ? item.type : 'outro';
      acc[type] = (acc[type] || 0) + item.amount;
      return acc;
    }, {});
    const byMotoboy = monthly
      .filter((item) => item.motoboy_name)
      .reduce<Record<string, number>>((acc, item) => {
        const key = item.motoboy_name || 'Sem motoboy';
        acc[key] = (acc[key] || 0) + item.amount;
        return acc;
      }, {});

    const categories = Object.entries(byType)
      .map(([key, value]) => ({
        key: key as OperationalExpenseType,
        value,
        percent: total ? (value / total) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value);

    const motoboyRanking = Object.entries(byMotoboy)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    return {
      total,
      count: monthly.length,
      average: monthly.length ? total / monthly.length : 0,
      categories,
      motoboyRanking,
      activeMotoboys: motoboys.filter((item) => item.active).length,
    };
  }, [monthly, motoboys]);

  const moveMonth = (dir: number) =>
    setMonth(
      (value) =>
        new Date(value.getFullYear(), value.getMonth() + dir, 1),
    );

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return;

    setDeleting(true);
    try {
      await remove(pendingDelete.id);
      toast.success('Despesa removida.');
      setPendingDelete(null);
    } catch {
      toast.error('Não foi possível remover a despesa.');
    } finally {
      setDeleting(false);
    }
  };

  const exportPdf = async () => {
    if (!filtered.length) {
      toast.info('Não há despesas neste filtro para exportar.');
      return;
    }
    const period = month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    const total = filtered.reduce((sum, item) => sum + item.amount, 0);
    try {
      const result = await exportTextReportPdf(`dfl-despesas-${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}.pdf`, `Da Família Lanches - Despesas de ${period}`, [
        { text: 'Filtros atuais aplicados', muted: true },
        { text: '', metrics: [
          { label: 'Total', value: money(total) },
          { label: filtered.length === 1 ? 'Lançamento' : 'Lançamentos', value: String(filtered.length) },
          { label: 'Média por lançamento', value: money(total / filtered.length) },
        ] },
        { text: 'Por categoria', heading: true },
        ...analytics.categories.map(item => ({ text: META[item.key]?.label || item.key, right: `${money(item.value)} · ${item.percent.toFixed(0)}%`, bar: item.percent / 100 })),
        { text: 'Lançamentos', heading: true },
        ...filtered.map(item => ({ text: [new Date(item.occurred_at).toLocaleDateString('pt-BR'), META[item.type]?.label || item.type, item.description, item.motoboy_name].filter(Boolean).join(' - '), right: money(item.amount) })),
      ]);
      toast.success(result === 'shared' ? 'Relatório pronto para enviar.' : 'Relatório em PDF baixado.');
    } catch {
      toast.error('Não foi possível gerar o relatório. Nada foi alterado.');
    }
  };

  return (
    <div className="dfl-page">
      <PageHeader title="Despesas" eyebrow="Custos da operação" tone="rose" to="/loja" backLabel="Voltar para Minha Loja" onBack={()=>router.replace(operationalBackTarget(window.location.pathname,window.location.search)||'/loja')} action={<button type="button" onClick={exportPdf} className="dfl-icon-button" aria-label="Exportar despesas em PDF"><FileDown size={18}/></button>}/>

      <button type="button" onClick={()=>router.push('/despesas/novo')} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 text-sm font-black text-zinc-950 active:scale-[.98]"><Plus size={18}/>Nova despesa</button>
      <section className="flex items-center justify-between rounded-[20px] border border-zinc-800/80 bg-zinc-900/45 p-2">
        <button onClick={() => moveMonth(-1)} className="dfl-icon-button h-9 w-9">
          <ChevronLeft size={17} />
        </button>

        <div className="text-center">
          <CalendarDays size={15} className="mx-auto text-rose-400" />
          <p className="mt-1 text-sm font-black text-zinc-200 first-letter:uppercase">
            {month.toLocaleDateString('pt-BR', {
              month: 'long',
              year: 'numeric',
            })}
          </p>
        </div>

        <button onClick={() => moveMonth(1)} className="dfl-icon-button h-9 w-9">
          <ChevronRight size={17} />
        </button>
      </section>

      {analytics.count > 0 && <>
      <section className="overflow-hidden rounded-[24px] border border-zinc-800/80 bg-zinc-900/35">
        <div className="border-b border-zinc-800/70 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-black text-zinc-600">
                Total do período
              </p>
              <p className="mt-1 font-heading text-2xl font-black text-rose-300">
                {money(analytics.total)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-600">
                {analytics.count} lançamento{analytics.count === 1 ? '' : 's'} · média {money(analytics.average)}
              </p>
            </div>

            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-rose-500/10 text-rose-400">
              <CircleDollarSign size={20} />
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 divide-x divide-zinc-800/70">
          <Mini label="Categorias" value={String(analytics.categories.length)} />
          <Mini label="Entregadores" value={String(analytics.activeMotoboys)} />
          <Mini
            label="Maior grupo"
            value={
              analytics.categories[0]
                ? META[analytics.categories[0].key]?.label || analytics.categories[0].key
                : '—'
            }
          />
        </div>
      </section>

      {(() => { const totals = new Map<string, number>(); for (const item of monthly) totals.set(item.type, (totals.get(item.type) || 0) + item.amount); const top = [...totals].sort((a, b) => b[1] - a[1])[0]; if (!top || monthly.length < 2) return null; const total = [...totals.values()].reduce((a, b) => a + b, 0); const label = (META[top[0] as OperationalExpenseType] || META.outro).label;
        return <LigeiroNote domain="financeiro" text={`${label} é o maior gasto do mês: ${money(top[1])} de ${money(total)}.`} action="Ver só essa categoria" onAction={() => { filterDraft.begin(); setType(top[0] as OperationalExpenseType); filterDraft.cancel(); }} />; })()}
      <button type="button" aria-expanded={analyticsOpen} onClick={()=>setAnalyticsOpen(v=>!v)} className="mb-3 flex min-h-11 w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 px-3.5 text-left text-xs font-black text-zinc-200"><span>Detalhamento do mês · categorias e motoboys</span><span className="text-[11px] text-zinc-500">{analyticsOpen?'Recolher':'Analisar'}</span></button>
      </>}

      {analyticsOpen && analytics.categories.length > 0 && (
        <section className="rounded-[24px] border border-zinc-800/70 bg-zinc-900/30 p-3.5">
          <div className="mb-3 flex items-center gap-2">
            <PieChart size={15} className="text-rose-400" />
            <p className="text-[11px] font-black text-zinc-500">
              Distribuição
            </p>
          </div>

          <div className="space-y-2.5">
            {analytics.categories.slice(0, 5).map((item) => {
              const meta = META[item.key] || META.outro;
              const Icon = meta.Icon;

              return (
                <div key={item.key}>
                  <div className="flex items-center gap-2">
                    <Icon size={13} className="text-zinc-500" />
                    <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-zinc-400">
                      {meta.label}
                    </span>
                    <span className="text-[11px] font-black text-zinc-300">
                      {money(item.value)}
                    </span>
                    <span className="w-10 text-right text-[11px] text-zinc-700">
                      {item.percent.toFixed(0)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-rose-400/70"
                      style={{ width: `${Math.max(2, item.percent)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {analyticsOpen && analytics.motoboyRanking.length > 0 && (
        <section className="rounded-[24px] border border-sky-500/10 bg-sky-500/[.025] p-3.5">
          <div className="mb-2 flex items-center gap-2">
            <UserRound size={15} className="text-sky-400" />
            <p className="text-[11px] font-black text-zinc-500">
              Movimentações por motoboy
            </p>
          </div>

          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {analytics.motoboyRanking.map((item) => (
              <div
                key={item.name}
                className="min-w-[130px] rounded-xl border border-zinc-800/70 bg-zinc-950/35 px-3 py-2.5"
              >
                <p className="truncate text-[11px] font-black text-zinc-300">
                  {item.name}
                </p>
                <p className="mt-1 text-xs font-black text-sky-300">
                  {money(item.value)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search
          size={17}
          className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600"
        />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar despesa" aria-label="Buscar por descrição, motoboy ou observação"
          className="dfl-search pl-11 pr-4 focus:border-rose-500/50"
        />
      </div>
        <button type="button" onClick={filterDraft.begin} className={`flex h-11 items-center gap-2 rounded-[16px] border px-3.5 text-[11px] font-black ${(type !== 'todas' || source !== 'todas' || motoboyFilter !== 'todos')?'border-rose-400/30 bg-rose-500/10 text-rose-300':'border-zinc-800 bg-zinc-900/45 text-zinc-500'}`}>
          <SlidersHorizontal size={15} />Filtros
          {(Number(type !== 'todas') + Number(source !== 'todas') + Number(motoboyFilter !== 'todos')) > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[11px] text-white">{Number(type !== 'todas') + Number(source !== 'todas') + Number(motoboyFilter !== 'todos')}</span>}
        </button>
        {(type !== 'todas' || source !== 'todas' || motoboyFilter !== 'todos') && <button type="button" onClick={() => {setType('todas');setSource('todas');setMotoboyFilter('todos')}} className="h-11 rounded-[16px] px-3 text-[11px] font-black text-zinc-600">Limpar</button>}
      </div>

      {filtersOpen && <FilterSheet title="Filtrar despesas" onClose={filterDraft.cancel} preview={draftPreview===null?null:draftPreview+' '+(draftPreview===1?'despesa':'despesas')}>
          <ExpenseFilter label="Categoria" value={filterDraft.value.type} setValue={value=>filterDraft.patch({type:value as OperationalExpenseType|'todas'})} options={[['todas','Todas'],...(Object.keys(META) as OperationalExpenseType[]).map(key=>[key,META[key].label] as [string,string])]} />
          <ExpenseFilter label="Origem" value={filterDraft.value.source} setValue={value=>filterDraft.patch({source:value as SourceFilter})} options={[['todas','Todas as origens'],['manual','Manuais'],['motoboy_settlement','Acertos']]} />
          <ExpenseFilter label="Motoboy" value={filterDraft.value.motoboyFilter} setValue={value=>filterDraft.patch({motoboyFilter:value})} options={[['todos','Todos'],...motoboys.map(item=>[item.id,item.name] as [string,string])]} />
          <div className="mt-5 grid grid-cols-2 gap-2"><button type="button" onClick={()=>filterDraft.patch({type:'todas',source:'todas',motoboyFilter:'todos'})} className="h-12 rounded-xl border border-zinc-800 text-xs font-black text-zinc-500">Limpar</button><button type="button" onClick={()=>filterDraft.apply(next=>{setType(next.type);setSource(next.source);setMotoboyFilter(next.motoboyFilter);})} className="h-12 rounded-xl bg-rose-500 text-xs font-black text-white">Aplicar</button></div>
      </FilterSheet>}

      <section className="space-y-4">
        {grouped.map(([key, items]) => (
          <div key={key}>
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="text-[11px] font-black text-zinc-500 first-letter:uppercase">
                {dayLabel(key)}
              </p>
              <p className="text-[11px] font-bold text-zinc-700">
                {money(items.reduce((sum, item) => sum + item.amount, 0))}
              </p>
            </div>

            <div className="space-y-2">
              {items.map((item) => {
                const meta = META[item.type] || META.outro;
                const Icon = meta.Icon;

                return (
                  <article
                    key={item.id}
                    className={`rounded-[24px] border p-3.5 ${meta.tone}`}
                  >
                    <div className="flex items-start gap-3">
                      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[16px] ${meta.iconTone}`}>
                        <Icon size={17} />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div role="button" tabIndex={0} aria-label={`Ver detalhes: ${item.description}`} onClick={() => setDetail(item)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setDetail(item); } }} className="flex min-h-11 items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="line-clamp-2 break-words text-sm font-black text-zinc-200">
                              {item.description}
                            </p>
                            <p className="mt-0.5 text-[11px] font-black text-zinc-600">
                              {meta.label}
                              {item.motoboy_name ? ` · ${item.motoboy_name}` : ''}
                            </p>
                          </div>

                          <p className="shrink-0 text-sm font-black text-rose-300">
                            {money(item.amount)}
                          </p>
                        </div>

                        {item.observation && (
                          <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-zinc-500">
                            {item.observation}
                          </p>
                        )}
                        {/* O custo é a diária inteira; vale e desconto só mudam o que sobrou para pagar, nunca são lançados de novo. */}
                        {item.source_kind === 'motoboy_settlement' && typeof item.settlement_net_payable === 'number' &&
                          Math.round(item.settlement_net_payable * 100) !== Math.round(item.amount * 100) && (
                          <p data-dfl-settlement-net="true" className="mt-2 text-[11px] leading-relaxed text-zinc-300">
                            Custo da diária <b className="tabular-nums text-rose-300">{money(item.amount)}</b> · líquido do acerto <b className="tabular-nums text-emerald-300">{money(item.settlement_net_payable)}</b>. {item.settlement_net_payable<item.amount?'A diferença são abatimentos do acerto, sem nova despesa.':'O líquido inclui acréscimos; o custo lançado continua sendo o da diária.'}
                          </p>
                        )}
                        {item.source_kind === 'motoboy_settlement' &&
                          typeof item.settlement_gross_amount !== 'number' && (
                            <p className="mt-2 rounded-xl border border-amber-500/15 bg-amber-500/[.05] px-2.5 py-2 text-[11px] leading-relaxed text-amber-200/70">
                              Registro legado: este valor foi salvo antes da separação entre custo bruto, abatimentos e caixa. O histórico original foi preservado.
                            </p>
                          )}

                        <div className="mt-2 flex items-center justify-between gap-2">
                          <p className="min-w-0 flex-1 truncate text-[11px] text-zinc-700">
                            {new Date(item.occurred_at).toLocaleTimeString('pt-BR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                            {item.source_kind === 'motoboy_settlement'
                              ? typeof item.settlement_gross_amount === 'number'
                                ? ' · acerto'
                                : ' · acerto legado'
                              : ' · manual'}
                          </p>

                          <div className="flex items-center gap-1">
                            {item.source_kind !== 'motoboy_settlement' && (
                              <button
                                type="button"
                                onClick={() =>
                                  router.push(
                                    `/despesas/editar?id=${encodeURIComponent(item.id)}`,
                                  )
                                }
                                className="grid h-8 w-8 place-items-center rounded-xl text-zinc-600 active:bg-zinc-800"
                                aria-label="Editar despesa"
                              >
                                <Pencil size={13} />
                              </button>
                            )}

                            {!expenseSource(item).locked && <button
                              type="button"
                              onClick={() => setPendingDelete(item)}
                              className="grid h-8 w-8 place-items-center rounded-xl text-zinc-700 active:bg-red-500/10 active:text-red-400"
                              aria-label="Excluir despesa"
                            >
                              <Trash2 size={14} />
                            </button>}
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ))}

        {!grouped.length && (
          <OperationEmptyState sourceCount={expenses.length}><div className="dfl-empty">
            <ReceiptText size={34} className="mx-auto text-zinc-700" />
            <p className="mt-3 text-sm font-black text-zinc-300">
              Nenhuma despesa encontrada
            </p>
            <p className="mx-auto mt-1 max-w-[250px] text-[11px] leading-relaxed text-zinc-600">
              Compras de estoque e abastecimentos continuam nos módulos próprios
              para evitar dupla contagem.
            </p>
          </div></OperationEmptyState>
        )}
      </section>

      {detail && <ExpenseDetailSheet expense={detail} typeLabel={(META[detail.type] || META.outro).label} onClose={() => setDetail(null)}
        onEdit={detail.source_kind !== 'motoboy_settlement' ? () => router.push(`/despesas/editar?id=${encodeURIComponent(detail.id)}`) : undefined}
        onDelete={expenseSource(detail).locked ? undefined : () => { setDetail(null); setPendingDelete(detail); }}
        onOpenSource={(() => { const source = expenseSource(detail); if (!source.id) return undefined;
          return () => router.push(withCurrentOperationalReturnTo(source.kind === 'purchase' ? `/abastecimentos/detalhes?id=${encodeURIComponent(source.id)}` : `/motoboys/acerto?id=${encodeURIComponent(source.id)}&date=${encodeURIComponent(detail.operational_date || detail.occurred_at.slice(0, 10))}`, true)); })()} />}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-[90] flex items-end bg-black/75 p-3 backdrop-blur-sm"
          onClick={() => !deleting && setPendingDelete(null)}
        >
          <section
            className="dfl-bottom-sheet mx-auto w-full max-w-md p-5 pb-7"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="text-[11px] font-black text-red-400">
              Excluir despesa
            </p>
            <h2 className="mt-2 font-heading text-lg font-black text-zinc-100">
              {pendingDelete.description}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500">
              Remove apenas este histórico operacional.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="h-12 rounded-xl border border-zinc-800 text-sm font-bold text-zinc-400"
              >
                Cancelar
              </button>
              <button
                disabled={deleting}
                onClick={confirmDelete}
                className="h-12 rounded-xl bg-red-500 text-sm font-black text-white"
              >
                {deleting ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-2 py-3 min-[360px]:px-3">
      <p className="break-words text-[11px] font-black uppercase leading-tight min-[360px]:text-[11px] text-zinc-500">
        {label}
      </p>
      <p className="mt-1 truncate text-[11px] font-black text-zinc-300">
        {value}
      </p>
    </div>
  );
}

function Chip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 rounded-xl border px-3.5 py-2 text-[11px] font-black ${
        active
          ? 'border-rose-400/30 bg-rose-500/10 text-rose-300'
          : 'border-zinc-800 bg-zinc-900/45 text-zinc-600'
      }`}
    >
      {label}
    </button>
  );
}

function ExpenseFilter({label,value,setValue,options}:{label:string;value:string;setValue:(value:string)=>void;options:[string,string][]}) {
  return <div className="mt-4"><span className="mb-1.5 block text-[11px] font-black text-zinc-600">{label}</span><PremiumChoicePicker label={label} value={value} onChange={setValue} options={options.map(([key,name])=>({value:key,label:name}))}/></div>;
}
