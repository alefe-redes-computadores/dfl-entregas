'use client';

import { PremiumDateField } from '@/components/ui/PremiumTemporalFields';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { reportContextSignals, revenueExplanation } from '@/lib/operation/ligeiro-signals';
import { feeCoverageFact } from '@/lib/operation/route-cost';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import {
  Activity,
  Banknote,
  BarChart3,
  Bike,
  CalendarDays,
  Share2,
  ChevronDown,
  ChevronLeft,
  Clock3,
  CreditCard,
  CheckCircle2,
  MapPin,
  PackageOpen,
  Route as RouteIcon,
  Store,
  UserRound,
  Wallet,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { SummaryCard } from '@/components/reports/SummaryCard';
import { ReportChartCard } from '@/components/reports/ReportChartCard';
import { OriginChart } from '@/components/reports/Charts/OriginChart';
import { commercialOriginChartRows } from '@/lib/reports/commercial-origin-chart';
import { ReportOrderPulse } from '@/components/reports/ReportOrderPulse';
import { ReportOriginBars } from '@/components/reports/ReportOriginBars';
import { ReportTopicLinks } from '@/components/reports/ReportTopicLinks';
import { DataQualityCard } from '@/components/reports/DataQualityCard';
import { NeighborhoodAuditPanel } from '@/components/reports/NeighborhoodAuditPanel';
import { PageHeader } from '@/components/layout/PageHeader';
import { toast } from '@/lib/operational-toast';
import { exportTextReportPdf } from '@/lib/reports/text-report-pdf';
import { FilterSheet } from '@/components/ui/FilterSheet';
import { ReportDrilldownSheet } from '@/components/reports/ReportDrilldownSheet';
import { ReportIntelligencePanel } from '@/components/reports/ReportIntelligencePanel';
import { buildReportModel } from '@/lib/reports/buildReportModel';
import { buildOperationalIntelligence, selectOperationalHighlights } from '@/lib/delivery-intelligence';
import { saoPauloDateKey, todayKey } from '@/lib/reports/time';
import type {
  DrilldownSelection,
  ReportPeriodKey,
} from '@/lib/reports/types';
import { PremiumEmptyState } from '@/components/ui/premium';

type TabType = 'geral' | 'financeiro' | 'operacao' | 'qualidade';

const PERIODS: Array<{ value: ReportPeriodKey; label: string }> = [
  { value: 'today', label: 'Hoje' },
  { value: 'yesterday', label: 'Ontem' },
  { value: '7d', label: 'Últimos 7 dias' },
  { value: '14d', label: 'Últimos 14 dias' },
  { value: '30d', label: 'Últimos 30 dias' },
  { value: 'month', label: 'Este mês' },
  { value: 'lastMonth', label: 'Mês anterior' },
  { value: 'all', label: 'Todo o período' },
];

const money = (value: number) =>
  value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });

function variationSubtitle(value: number | null, label: string): string | undefined {
  if (value == null) return undefined;
  if (value === 0) return `Sem variação ${label}`;
  return `${value > 0 ? '+' : ''}${value.toFixed(1).replace('.', ',')}% ${label}`;
}

export default function RelatoriosPage() {
  const router = useRouter();
  const deliveries = useAppStore((state) => state.deliveries);
  const routes = useAppStore((state) => state.routes);
  const customers = useAppStore((state) => state.customers);
  const motoboys = useAppStore((state) => state.motoboys);
  const ownerUid = useAppStore((state) => state.user?.uid);
  const stockSupplies = useAppStore((state) => state.stockSupplies);

  const [periodKey, setPeriodKey] = useState<ReportPeriodKey>('7d');
  const [customRange, setCustomRange] = useState({ startKey: '', endKey: '' });
  const [customDraft, setCustomDraft] = useState<{ startKey: string; endKey: string } | null>(null);
  // Atalhos da Visão rápida: /relatorios?periodo=today|7d|30d (valor inválido é ignorado).
  useEffect(()=>{const requested=new URLSearchParams(window.location.search).get('periodo');if(requested==='today'||requested==='7d'||requested==='30d')setPeriodKey(requested);},[]);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('geral');
  const [drilldown, setDrilldown] = useState<DrilldownSelection | null>(null);

  // A janela "Hoje/7 dias…" vira à meia-noite de São Paulo mesmo com a tela aberta.
  const [dayKey, setDayKey] = useState(() => todayKey());
  useEffect(() => {
    const refresh = () => { const next = todayKey(); setDayKey(current => current === next ? current : next); };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, []);

  const model = useMemo(
    () =>
      buildReportModel({
        deliveries,
        routes,
        customers,
        motoboys,
        ownerUid,
        stockSupplies,
        periodKey,
        customRange,
      }),
    // dayKey: recalcula a janela quando o dia operacional muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [customers, customRange, deliveries, motoboys, ownerUid, periodKey, routes, stockSupplies, dayKey],
  );

  const intelligence = useMemo(() => {
    // Painel financeiro/qualidade usa somente o modelo. Evita calcular
    // memória de clientes e sequências de rotas fora de Geral/Operação.
    if (activeTab !== 'geral' && activeTab !== 'operacao') return null;
    const window =
      periodKey === 'all'
        ? ({ mode: 'all' } as const)
        : ({
            mode: 'bounded',
            startKey: saoPauloDateKey(model.period.start as Date),
            endKey: saoPauloDateKey(model.period.end),
          } as const);

    return buildOperationalIntelligence({
      deliveries,
      routes,
      customers,
      motoboys,
      stockSupplies,
      minimumSample: 3,
      includeUndatedQuality: periodKey === 'all',
      window,
    });
  }, [
    activeTab,
    customers,
    deliveries,
    stockSupplies,
    model.period.end,
    model.period.start,
    motoboys,
    periodKey,
    routes,
  ]);

  const driver = reportContextSignals({ periodKey, current: model.metrics.deliveryOrigins.current, previous: model.metrics.deliveryOrigins.previous, labels: { ifood: 'iFood', food99: '99Food', keeta: 'Keeta', loja: 'Loja' } })[0];
  const revenueWhy = revenueExplanation({ periodKey, ...model.metrics.sales, money });
  const feeWhy = activeTab === 'financeiro' ? feeCoverageFact({ deliveries: model.deliveries, routes, motoboys }) : null;
  const currentPeriodLabel =
    PERIODS.find((period) => period.value === periodKey)?.label ?? model.period.label;

  // R99: ranking derivado apenas quando o modelo do relatório muda.
  const topHour = useMemo(() => model.hours.reduce<(typeof model.hours)[number] | undefined>((best, hour) => !best || hour.count > best.count ? hour : best, undefined), [model.hours]);
  const topNeighborhood = model.neighborhoods[0];
  const topMotoboy = model.motoboys[0];

  const exportSummary=async()=>{
    if(!model.origins.length){toast.info('Não há pedidos neste período para exportar.');return;}
    try{
      const result=await exportTextReportPdf(`dfl-relatorio-${periodKey}.pdf`,`Relatorio DFL - ${currentPeriodLabel}`,[
        {text:'Pedidos no periodo',right:String(model.origins.reduce((sum,item)=>sum+item.count,0)),strong:true},
        {text:'Receita',right:money(model.metrics.totalRevenue),strong:true},
        {text:'Entregas DFL no período',right:String(model.metrics.totalDeliveries)},
        {text:'Entregas DFL concluídas',right:String(model.metrics.completedDeliveries)},
        {text:'Pedidos ainda em aberto',right:String(model.metrics.openOrders)},
        {text:'Pedidos por origem',strong:true},
        ...model.origins.map(item=>({text:item.key,right:String(item.count)})),
      ]);
      toast.success(result==='shared'?'Relatório pronto para enviar.':'Relatório baixado.');
    }catch{toast.error('Não foi possível gerar o relatório.');}
  };

  return (
    <div className="relative flex flex-col gap-3 pb-28">
      <PageHeader root title="Relatórios" to="/" rootDescription="Desempenho da operação" action={<div className="flex items-center gap-2"><button type="button" aria-label="Exportar resumo em PDF" onClick={()=>void exportSummary()} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-zinc-800 text-zinc-300"><Share2 size={16}/></button><button type="button" onClick={()=>setPeriodOpen(true)} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-300"><CalendarDays size={15}/>{currentPeriodLabel}<ChevronDown size={15}/></button></div>}/>

      {activeTab !== 'geral' && (
      <section className="rounded-[24px] border border-zinc-800/80 bg-zinc-900/50 p-1.5">
        <div className="grid grid-cols-4 gap-1">
          <TabButton
            active={false}
            onClick={() => setActiveTab('geral')}
            icon={<Activity size={13} />}
            label="Geral"
          />
          <TabButton
            active={activeTab === 'financeiro'}
            onClick={() => setActiveTab('financeiro')}
            icon={<Wallet size={13} />}
            label="Valores"
          />
          <TabButton
            active={activeTab === 'operacao'}
            onClick={() => setActiveTab('operacao')}
            icon={<RouteIcon size={13} />}
            label="Operação"
          />
          <TabButton
            active={activeTab === 'qualidade'}
            onClick={() => setActiveTab('qualidade')}
            icon={<BarChart3 size={13} />}
            label="Dados"
          />
        </div>
      </section>
      )}

      <main className="flex min-w-0 flex-col gap-4">
        <section className="grid grid-cols-2 gap-3">
          <SummaryCard
            title="Entregas DFL"
            value={model.metrics.totalDeliveries}
            subtitle={model.metrics.openOrders>0
              ? `${model.metrics.completedDeliveries} ${model.metrics.completedDeliveries===1?'concluída':'concluídas'} · somando todas as formas de entrega, ${model.metrics.openOrders} ${model.metrics.openOrders===1?'pedido':'pedidos'} em aberto`
              : variationSubtitle(model.metrics.deliveryVariation,'vs período anterior equivalente')}
            icon={<PackageOpen size={20} />}
            accentColor="emerald"
          />
          <SummaryCard
            title="Valor dos pedidos"
            value={money(model.metrics.totalRevenue)}
            subtitle={variationSubtitle(
              model.metrics.revenueVariation,
              'vs período anterior equivalente',
            )}
            icon={<Wallet size={20} />}
            accentColor="amber"
          />
          {(driver || revenueWhy) && <div data-ligeiro-band className="col-span-2 rounded-2xl border border-emerald-500/20 bg-emerald-500/[.055] px-3.5 pb-1.5 pt-1">{driver && <LigeiroNote domain="financeiro" text={`${driver.title}: ${driver.message}`} action={driver.action} onAction={() => setActiveTab('operacao')} />}{revenueWhy && (driver ? <p className="pb-1.5 text-[11px] leading-relaxed text-zinc-300">{revenueWhy}</p> : <LigeiroNote domain="financeiro" text={revenueWhy} />)}</div>}
          <SummaryCard
            title="Clientes novos"
            value={model.metrics.newCustomerCount}
            subtitle="Primeiro pedido real no período"
            icon={<UserRound size={20} />}
            accentColor="blue"
          />
          <SummaryCard
            title="Pedidos concluídos"
            value={model.statuses.find(item=>item.key==='Concluído')?.count??0}
            subtitle="Conclusão operacional, independente de pagamento"
            icon={<CheckCircle2 size={20}/>}
            accentColor="emerald"
          />
        </section>

        {activeTab === 'geral' && <ReportOriginBars origins={model.origins} onOrigin={(key) => setDrilldown({kind:'origin',key,title:`Pedidos ${key}`,subtitle:'Origem comercial do pedido; independente do responsável pela entrega.'})}/>}

        <ReportOrderPulse statuses={model.statuses} hideOrigins={activeTab === 'geral'} origins={model.origins} onStatus={(key) => setDrilldown({kind:'status',key,title:`Pedidos ${key.toLowerCase()}`,subtitle:'Pedidos reais deste período, com exclusões de teste respeitadas.'})} onOrigin={(key) => setDrilldown({kind:'origin',key,title:`Pedidos ${key}`,subtitle:'Origem comercial do pedido; independente do responsável pela entrega.'})}/>

        {model.metrics.ignoredDateCount > 0 && periodKey === 'all' && (
          <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-200">
            {model.metrics.ignoredDateCount}{' '}
            {model.metrics.ignoredDateCount === 1 ? 'entrega não possui' : 'entregas não possuem'}{' '}
            timestamp de criação confiável. Elas continuam no volume e financeiro de
            “Todo o período”, mas não entram em gráficos temporais.
          </div>
        )}

        {activeTab === 'geral' && intelligence && (
          <>
            <ReportIntelligencePanel
              snapshot={intelligence}
              periodLabel={currentPeriodLabel}
            />

            <details className="group rounded-2xl bg-zinc-900/40 px-1">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-3 text-sm font-bold text-zinc-100">Evolução, horários e dias<ChevronDown size={18} className="text-zinc-500 transition group-open:rotate-180" aria-hidden="true"/></summary>
              <div className="flex flex-col gap-4">
            <ReportChartCard
              title="Evolução diária de entregas"
              description="Cada ponto representa uma data completa. Meses e anos nunca são misturados pelo número do dia."
              icon={<PackageOpen size={18} />}
              data={model.dailyVolume}
              chartType="line"
              dataKey="count"
              valueLabel="Entregas"
              onExplore={() =>
                setDrilldown({
                  kind: 'daily',
                  title: 'Histórico por dia',
                  subtitle:
                    'Selecione uma data para ver exatamente quais entregas formaram o ponto do gráfico.',
                })
              }
              onSelectBucket={(bucket) =>
                setDrilldown({
                  kind: 'daily',
                  key: bucket.key,
                  title: `Pedidos de ${bucket.label}`,
                  subtitle:
                    'Registros exatos que formam este ponto da evolução diária.',
                })
              }
            />

            <ReportChartCard
              title="Horários de entrada dos pedidos"
              description="Volume real por hora de criação. Nenhuma faixa do dia é descartada silenciosamente."
              icon={<Clock3 size={18} />}
              data={model.hours}
              dataKey="count"
              valueLabel="Pedidos"
              onExplore={() =>
                setDrilldown({
                  kind: 'hour',
                  title: 'Histórico por horário',
                  subtitle:
                    'Os horários usam o timestamp de criação da entrega em America/Sao_Paulo.',
                })
              }
              onSelectBucket={(bucket) =>
                setDrilldown({
                  kind: 'hour',
                  key: bucket.key,
                  title: `Pedidos às ${bucket.label}`,
                  subtitle:
                    'Pedidos criados nesta faixa horária dentro do período selecionado.',
                })
              }
              footer={
                topHour
                  ? `Maior volume no período: ${topHour.label} · ${topHour.count} ${topHour.count===1?'pedido':'pedidos'}`
                  : undefined
              }
            />

            <ReportChartCard
              title="Dias da semana"
              description="Média de entregas por ocorrência de cada dia da semana no período; não privilegia um dia só porque apareceu mais vezes."
              icon={<CalendarDays size={18} />}
              data={model.weekdays}
              dataKey="average"
              valueLabel="Média por ocorrência"
              valueFormatter={(value) => value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}
              onExplore={() =>
                setDrilldown({
                  kind: 'weekday',
                  title: 'Histórico por dia da semana',
                  subtitle:
                    'A análise mostra total, média e a amostra de ocorrências de cada dia.',
                })
              }
              onSelectBucket={(bucket) =>
                setDrilldown({
                  kind: 'weekday',
                  key: bucket.key,
                  title: `Histórico · ${bucket.label}`,
                  subtitle:
                    'Todos os pedidos deste dia da semana dentro da janela selecionada.',
                })
              }
            />
              </div>
            </details>
            <ReportTopicLinks onOpen={(topic) => { if (topic === 'despesas') router.push(withCurrentOperationalReturnTo('/despesas', true)); else if (topic === 'estoque') router.push(withCurrentOperationalReturnTo('/estoque/relatorios', true)); else { setActiveTab(topic); window.scrollTo({ top: 0 }); } }}/>
          </>
        )}

        {activeTab === 'financeiro' && (
          <>
            {revenueWhy && <LigeiroNote domain="financeiro" text={revenueWhy} />}
            {feeWhy && <LigeiroNote domain="financeiro" text={feeWhy} />}
            <section className="grid grid-cols-2 gap-3">
              <SummaryCard
                title="Cobrado dos clientes"
                value={money(model.metrics.totalCustomerCharge)}
                subtitle="Valor efetivamente pago/cobrado do cliente"
                icon={<Banknote size={20} />}
                accentColor="emerald"
              />
              <SummaryCard
                title="Subsídios de plataforma"
                value={money(model.metrics.totalIfoodSubsidy)}
                subtitle="Parcela econômica registrada como subsídio"
                icon={<Store size={20} />}
                accentColor="amber"
              />
              {!!model.metrics.deliveryFees?.known && <SummaryCard
                title="Taxas de entrega"
                value={money(model.metrics.deliveryFees.total)}
                subtitle={`Já dentro do cobrado · informada em ${model.metrics.deliveryFees.known} de ${model.metrics.deliveryFees.orders}${model.metrics.deliveryFees.free ? ` · ${model.metrics.deliveryFees.free} grátis` : ''}`}
                icon={<Banknote size={20} />}
                accentColor="blue"
              />}
              {!!model.metrics.totalRedeliveryFees && <SummaryCard
                title="Taxas de nova entrega"
                value={money(model.metrics.totalRedeliveryFees)}
                subtitle="Recebidas, fora do valor dos pedidos"
                icon={<Banknote size={20} />}
                accentColor="blue"
              />}
              {!!model.metrics.totalRefunds && <SummaryCard
                title="Reembolsos registrados"
                value={money(model.metrics.totalRefunds)}
                subtitle="De retornos encerrados; confira a devolução"
                icon={<Banknote size={20} />}
                accentColor="amber"
              />}
              <SummaryCard
                title="Ticket médio"
                value={money(model.metrics.averageTicket)}
                icon={<Banknote size={20} />}
                accentColor="blue"
              />
              <SummaryCard
                title="Pedidos com data"
                value={model.metrics.validDateCount}
                subtitle={`${model.metrics.ignoredDateCount} sem timestamp confiável`}
                icon={<CalendarDays size={20} />}
                accentColor="purple"
              />
            </section>

            <ReportChartCard
              title="Valor econômico diário"
              description="Soma o valor econômico dos pedidos. Cobrança do cliente e subsídios das plataformas permanecem conceitos separados."
              icon={<Banknote size={18} />}
              data={model.dailyRevenue}
              chartType="line"
              dataKey="revenue"
              valueLabel="Valor dos pedidos"
              valueFormatter={money}
              onExplore={() =>
                setDrilldown({
                  kind: 'daily',
                  title: 'Valor dos pedidos por dia',
                  subtitle:
                    'Abra uma data para conferir os pedidos que compõem o valor.',
                })
              }
              onSelectBucket={(bucket) =>
                setDrilldown({
                  kind: 'daily',
                  key: bucket.key,
                  title: `Valor dos pedidos · ${bucket.label}`,
                  subtitle:
                    'Pedidos que formam exatamente o valor econômico deste dia.',
                })
              }
            />

            <ReportChartCard
              title="Formas de pagamento"
              description="Mostra volume real por método; o histórico permite conferir cada pedido."
              icon={<CreditCard size={18} />}
              data={model.payments}
              dataKey="count"
              valueLabel="Pedidos"
              onExplore={() =>
                setDrilldown({
                  kind: 'payment',
                  title: 'Pedidos por forma de pagamento',
                })
              }
              onSelectBucket={(bucket) =>
                setDrilldown({
                  kind: 'payment',
                  key: bucket.key,
                  title: bucket.label,
                  subtitle: 'Pedidos registrados com esta forma de pagamento.',
                })
              }
            />

            <ReportChartCard
              title="Origem dos pedidos"
              description="Registros antigos sem origem permanecem como “Origem não registrada”; nunca viram iFood por suposição."
              icon={<Store size={18} />}
              data={model.origins}
              channelColors
              dataKey="count"
              valueLabel="Pedidos"
              onExplore={() =>
                setDrilldown({
                  kind: 'origin',
                  title: 'Pedidos por origem',
                })
              }
              onSelectBucket={(bucket) =>
                setDrilldown({
                  kind: 'origin',
                  key: bucket.key,
                  title: bucket.label,
                  subtitle: 'Pedidos que compõem esta origem no período.',
                })
              }
            />

            <p className="px-1 text-[11px] leading-relaxed text-zinc-500">99Food entregue pela plataforma entra nas vendas, não na produtividade dos motoboys DFL. A Keeta com entrega parceira segue a mesma regra.</p>
            <OriginChart data={commercialOriginChartRows(model.origins)}/>
            <ReportChartCard
              title="Responsável pela entrega"
              description="Separa quem realizou a entrega: DFL ou plataforma. Vendas Keeta e 99Food permanecem na origem comercial mesmo sem rota DFL."
              icon={<Bike size={18} />}
              data={model.logisticsProviders}
              dataKey="count"
              valueLabel="Pedidos"
              onExplore={() => setDrilldown({kind:'logistics',title:'Responsável pela entrega'})}
              onSelectBucket={(bucket) => setDrilldown({kind:'logistics',key:bucket.key,title:bucket.label,subtitle:'Pedidos atendidos por este responsável logístico.'})}
            />

            <section className="mt-2 border-t border-zinc-800/70 pt-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black text-amber-500">
                    Custos operacionais
                  </p>
                  <h2 className="mt-1 font-heading text-base font-black text-zinc-100">
                    Compras de estoque
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => router.push('/abastecimentos')}
                  className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-[10px] font-black text-amber-400"
                >
                  Abrir histórico
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <SummaryCard
                  title="Gasto com reposição"
                  value={money(model.stock.metrics.totalAmount)}
                  subtitle={variationSubtitle(
                    model.stock.metrics.spendVariation,
                    'vs período anterior equivalente',
                  )}
                  icon={<Banknote size={20} />}
                  accentColor="amber"
                />
                <SummaryCard
                  title="Média por reposição"
                  value={money(model.stock.metrics.averageSupply)}
                  subtitle={`${model.stock.metrics.count} registro${model.stock.metrics.count === 1 ? '' : 's'}`}
                  icon={<Store size={20} />}
                  accentColor="blue"
                />
                <SummaryCard
                  title="Itens registrados"
                  value={String(model.stock.metrics.itemCount)}
                  subtitle={`${model.stock.metrics.checkedCount}/${model.stock.metrics.count} conferidos`}
                  icon={<Activity size={20} />}
                  accentColor="purple"
                />
                <SummaryCard
                  title="Aguardando conferência"
                  value={String(model.stock.metrics.count - model.stock.metrics.checkedCount)}
                  subtitle="Reposições ainda não conferidas"
                  icon={<Wallet size={20} />}
                  accentColor="emerald"
                />
              </div>
            </section>

            <ReportChartCard
              title="Gasto diário com reposição"
              description="Valores informados nos itens trazidos para o estoque."
              icon={<Banknote size={18} />}
              data={model.stock.dailySpend}
              chartType="line"
              dataKey="revenue"
              valueLabel="Reposição"
              valueFormatter={money}
              onExplore={() => router.push('/abastecimentos')}
              footer="Abrir histórico de compras"
            />

            <ReportChartCard
              title="Reposições por situação"
              description="Mostra o gasto e a quantidade em cada etapa de recebimento."
              icon={<BarChart3 size={18} />}
              data={model.stock.byStatus}
              dataKey="revenue"
              valueLabel="Gasto"
              valueFormatter={money}
              onExplore={() => router.push('/abastecimentos')}
              footer="Conferir os registros que formam estes valores"
            />

            <ReportChartCard
              title="Compras por responsável"
              description="Separa os valores pelos responsáveis que trouxeram os itens."
              icon={<RouteIcon size={18} />}
              data={model.stock.byPurchaser.slice(0, 12)}
              dataKey="revenue"
              valueLabel="Gasto"
              valueFormatter={money}
              onExplore={() => router.push('/abastecimentos')}
              footer="Abrir compras e conferir responsáveis cadastrados"
            />

            <section className="rounded-[24px] border border-zinc-800/80 bg-zinc-900/55 p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-[10px] font-black text-violet-400">
                    Cobertura das compras
                  </p>
                  <h2 className="mt-1 font-black text-zinc-100">
                    Dados prontos para inteligência
                  </h2>
                </div>
                <Activity size={20} className="text-violet-400" />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {[
                  ['Fornecedor', model.stock.metrics.supplierCoverageCount],
                  ['Comprador', model.stock.metrics.purchaserCoverageCount],
                  ['Conferidos', model.stock.metrics.checkedCount],
                ].map(([label, value]) => (
                  <div key={String(label)} className="rounded-2xl bg-zinc-950/55 p-3">
                    <p className="text-[11px] font-bold text-zinc-600">{label}</p>
                    <p className="mt-1 text-base font-black text-zinc-100">
                      {Number(value)}/{model.stock.metrics.count}
                    </p>
                  </div>
                ))}
              </div>

              <p className="mt-3 text-[10px] leading-relaxed text-zinc-600">
                O relatório usa apenas as compras de estoque registradas no novo módulo. Registros antigos de combustível permanecem preservados, mas não são misturados nestas métricas.
              </p>
            </section>
          </>
        )}

        {activeTab === 'operacao' && intelligence && (
          <>
            {(()=>{const top=selectOperationalHighlights(intelligence.insights.filter(i=>i.category==='routes'||i.category==='geography'),{limit:1,minimumSample:5})[0];return top?<LigeiroNote domain="rotas" text={`${top.title}. ${top.summary}`}/>:null;})()}
            <ReportChartCard
              title="Bairros com cobertura cadastrada"
              description="Usa o bairro informado do cliente. Endereço com hífen não é usado para inventar bairro."
              icon={<MapPin size={18} />}
              data={model.neighborhoods.slice(0, 12)}
              dataKey="count"
              valueLabel="Entregas"
              onExplore={() =>
                setDrilldown({
                  kind: 'neighborhood',
                  title: 'Histórico por bairro',
                })
              }
              onSelectBucket={(bucket) =>
                setDrilldown({
                  kind: 'neighborhood',
                  key: bucket.key,
                  title: bucket.label,
                  subtitle:
                    'Entregas com bairro informado vinculadas a este recorte.',
                })
              }
              footer={
                topNeighborhood
                  ? `Maior volume cadastrado: ${topNeighborhood.label} · ${topNeighborhood.count}`
                  : 'Faltam entregas com bairro informado para esta análise'
              }
            />

            <ReportChartCard
              title="Volume por motoboy"
              description="É volume operacional, não ranking de desempenho. Faturamento não é usado para dizer quem é mais eficiente."
              icon={<UserRound size={18} />}
              data={model.motoboys}
              dataKey="count"
              valueLabel="Entregas"
              onExplore={() =>
                setDrilldown({
                  kind: 'motoboy',
                  title: 'Histórico por motoboy',
                  subtitle:
                    'Quantidade de entregas vinculadas às rotas de cada motoboy no período.',
                })
              }
              onSelectBucket={(bucket) =>
                setDrilldown({
                  kind: 'motoboy',
                  key: bucket.key,
                  title: bucket.label,
                  subtitle:
                    'Entregas vinculadas às rotas deste entregador no período selecionado.',
                })
              }
              footer={
                topMotoboy
                  ? `Maior volume: ${topMotoboy.label} · ${topMotoboy.count} ${topMotoboy.count===1?'entrega':'entregas'}`
                  : undefined
              }
            />

            <section className="rounded-[24px] border border-zinc-800/80 bg-zinc-900/55 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black text-violet-400">
                    Histórico de pedidos
                  </p>
                  <h2 className="mt-1 font-black text-zinc-100">
                    Clientes recorrentes
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                    Frequência baseada no customer_id consolidado. Não junta pessoas só porque têm o mesmo nome.
                  </p>
                </div>
                <UserRound size={19} className="text-violet-400" />
              </div>

              <div className="mt-4 space-y-2">
                {intelligence.memory.recurringCustomers
                  .slice(0, 5)
                  .map((customer) => (
                    <div
                      key={customer.customerId}
                      className="rounded-2xl border border-zinc-800 bg-zinc-950/45 p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black text-zinc-200">
                            {customer.customerName}
                          </p>
                          <p className="mt-1 text-[10px] text-zinc-600">
                            {customer.deliveries} {customer.deliveries===1?'pedido':'pedidos'} · {customer.distinctAddresses}{' '}
                            {customer.distinctAddresses === 1 ? 'endereço' : 'endereços'}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="text-[11px] font-bold text-zinc-600">
                            Intervalo típico
                          </p>
                          <p className="mt-0.5 text-xs font-black text-violet-300">
                            {customer.medianIntervalDays == null
                              ? '—'
                              : `${customer.medianIntervalDays.toFixed(1)} d`}
                          </p>
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-bold text-zinc-500">
                        <span className="rounded-full bg-zinc-900 px-2 py-1">
                          último {customer.lastOrderDateKey || 'sem data'}
                        </span>
                        <span className="rounded-full bg-zinc-900 px-2 py-1">
                          endereço principal {customer.addressConsistency.toFixed(0)}%
                        </span>
                      </div>
                    </div>
                  ))}

                {intelligence.memory.recurringCustomers.length === 0 && (
                  <PremiumEmptyState compact title="Ainda não há clientes com pedidos recorrentes suficientes neste período."/>
                )}
              </div>
            </section>

            <section className="rounded-[24px] border border-zinc-800/80 bg-zinc-900/55 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black text-sky-400">
                    Ritmo da operação
                  </p>
                  <h2 className="mt-1 font-black text-zinc-100">
                    Intervalo entre rotas
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                    Mede o tempo entre o fim de uma rota e o início da próxima do mesmo entregador no mesmo dia. Não é ranking.
                  </p>
                </div>
                <Clock3 size={19} className="text-sky-400" />
              </div>

              <div className="mt-4 space-y-2">
                {intelligence.memory.routeGaps
                  .slice(0, 6)
                  .map((item) => (
                    <div
                      key={`${item.motoboyId || item.motoboyName}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/45 px-3 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black text-zinc-200">
                          {item.motoboyName}
                        </p>
                        <p className="mt-1 text-[10px] text-zinc-600">
                          {item.sampleSize} intervalo{item.sampleSize === 1 ? '' : 's'} confiável{item.sampleSize === 1 ? '' : 'eis'}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-sm font-black text-sky-300">
                          {item.medianGapMinutes.toFixed(0)} min
                        </p>
                        <p className="text-[11px] text-zinc-600">
                          mediana
                        </p>
                      </div>
                    </div>
                  ))}

                {intelligence.memory.routeGaps.length === 0 && (
                  <PremiumEmptyState compact title="Ainda não há rotas consecutivas suficientes no mesmo dia."/>
                )}
              </div>
            </section>

            <section className="rounded-[24px] border border-zinc-800/80 bg-zinc-900/55 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black text-emerald-400">
                    Sequências aprendidas
                  </p>
                  <h2 className="mt-1 font-black text-zinc-100">
                    Fluxos recorrentes entre bairros
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                    Usa a ordem registrada das paradas. Quando existem horários confiáveis, mede o intervalo entre a conclusão de uma entrega e a próxima.
                  </p>
                </div>
                <RouteIcon size={19} className="text-emerald-400" />
              </div>

              <div className="mt-4 space-y-2">
                {intelligence.memory.routeSequences.patterns
                  .slice(0, 6)
                  .map((pattern) => (
                    <div
                      key={pattern.key}
                      className="rounded-2xl border border-zinc-800 bg-zinc-950/45 p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black text-zinc-200">
                            {pattern.fromNeighborhood} → {pattern.toNeighborhood}
                          </p>
                          <p className="mt-1 text-[10px] text-zinc-600">
                            {pattern.occurrences} ocorrência{pattern.occurrences === 1 ? '' : 's'} · {pattern.timingSample} com tempo confiável
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="text-[11px] font-bold text-zinc-600">
                            Mediana
                          </p>
                          <p className="mt-0.5 text-xs font-black text-emerald-300">
                            {pattern.medianCompletionIntervalMinutes == null
                              ? '—'
                              : `${pattern.medianCompletionIntervalMinutes.toFixed(1)} min`}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}

                {intelligence.memory.routeSequences.patterns.length === 0 && (
                  <PremiumEmptyState compact title="Ainda não há sequências com bairro informado suficientes para formar memória."/>
                )}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-zinc-950/55 p-3">
                  <p className="text-[11px] font-bold text-zinc-600">
                    Pares ordenados
                  </p>
                  <p className="mt-1 text-base font-black text-zinc-100">
                    {intelligence.memory.routeSequences.coverage.orderedPairs}
                  </p>
                </div>

                <div className="rounded-2xl bg-zinc-950/55 p-3">
                  <p className="text-[11px] font-bold text-zinc-600">
                    Com tempo
                  </p>
                  <p className="mt-1 text-base font-black text-zinc-100">
                    {intelligence.memory.routeSequences.coverage.timedPairs}
                  </p>
                </div>

                <div className="rounded-2xl bg-zinc-950/55 p-3">
                  <p className="text-[11px] font-bold text-zinc-600">
                    Desvios
                  </p>
                  <p className="mt-1 text-base font-black text-amber-300">
                    {intelligence.memory.routeSequences.anomalies.length}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-[10px] leading-relaxed text-zinc-600">
                O intervalo inclui deslocamento e atendimento. O app não possui telemetria contínua suficiente para separar trânsito, espera ou permanência no cliente.
              </p>
            </section>

            <section className="overflow-hidden rounded-[24px] border border-zinc-800/80 bg-zinc-900/55 p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <RouteIcon size={18} className="text-sky-400" />
                    <h2 className="font-black text-zinc-100">Duração das rotas confiáveis</h2>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                    Mostra duração da rota inteira. Não divide o tempo total pelo número de entregas e não chama isso de velocidade individual.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDrilldown({
                      kind: 'route',
                      title: 'Duração das rotas',
                      subtitle:
                        'Rotas suspeitas ficam fora apenas desta métrica e aparecem em Qualidade dos dados.',
                    })
                  }
                  className="rounded-full bg-zinc-950 p-2 text-zinc-400 active:scale-95"
                >
                  <RouteIcon size={16} />
                </button>
              </div>

              <div className="mt-4 space-y-2">
                {model.routeTimings.slice(0, 5).map((route) => (
                  <button
                    key={route.routeId}
                    type="button"
                    onClick={() =>
                      setDrilldown({
                        kind: 'route',
                        key: route.routeId,
                        title: 'Duração das rotas',
                      })
                    }
                    className="flex w-full items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/45 px-3 py-3 text-left"
                  >
                    <div>
                      <div className="text-xs font-bold text-zinc-200">{route.routeName}</div>
                      <div className="mt-0.5 text-[10px] text-zinc-600">
                        {route.motoboyName} · {route.deliveryCount} {route.deliveryCount===1?'entrega':'entregas'}
                      </div>
                    </div>
                    <div className="text-sm font-black text-sky-300">
                      {route.durationMinutes.toFixed(1)} min
                    </div>
                  </button>
                ))}
                {model.routeTimings.length === 0 && (
                  <PremiumEmptyState compact title="Nenhuma rota fechada com duração confiável neste período."/>
                )}
              </div>
            </section>
          </>
        )}

        {activeTab === 'qualidade' && (
          <>
            {(()=>{const top=[...model.quality].sort((a,b)=>b.count-a.count)[0];return top&&top.count>0?<LigeiroNote domain="clientes" text={`Comece por “${top.label}”: ${top.count} ${top.count===1?'registro':'registros'}. ${top.description}`}/>:null;})()}
            <NeighborhoodAuditPanel customers={customers} />
            <DataQualityCard
              issues={model.quality}
              totalDeliveries={model.metrics.totalDeliveries}
              onExplore={() =>
                setDrilldown({
                  kind: 'quality',
                  title: 'Qualidade dos dados',
                  subtitle:
                    'Cada problema informa exatamente qual análise deixa de usar aquele registro.',
                })
              }
            />

            <details className="rounded-[20px] border border-zinc-800/80 bg-zinc-900/45 p-4">
              <summary className="cursor-pointer text-xs font-bold text-zinc-300">Como os indicadores são calculados</summary>
              <div className="mt-3 space-y-2 text-[11px] leading-relaxed text-zinc-400">
                <p>• `updated_at` nunca é usado como data de criação da entrega.</p>
                <p>• Datas ausentes não recebem `new Date()`.</p>
                <p>• Timezone é interpretado por `America/Sao_Paulo`, sem subtrair três horas manualmente.</p>
                <p>• Últimos 7 dias representam exatamente 7 datas de calendário, incluindo hoje.</p>
                <p>• Nenhum grupo é removido por ultrapassar 32 entregas.</p>
                <p>• Rotas curtas ou temporalmente impossíveis continuam no volume e financeiro, mas ficam fora de duração.</p>
                <p>• Origem ausente permanece desconhecida.</p>
                <p>• Horários entre 06h e 16h continuam existindo se houver registros reais.</p>
                <p>• Grafias conhecidas de bairros são normalizadas somente nas análises; cadastros não mudam.</p>
              </div>
            </details>
          </>
        )}
      </main>

      {periodOpen && <FilterSheet title="Selecionar período" closeLabel="Fechar período" headerIcon={<CalendarDays size={20}/>} onClose={()=>setPeriodOpen(false)}>
        <div role="group" aria-label="Período do relatório" className="grid grid-cols-2 gap-2">
          {PERIODS.map(period=><button key={period.value} type="button" aria-pressed={periodKey===period.value} onClick={()=>{setPeriodKey(period.value);setPeriodOpen(false);}} className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-3 py-3 text-sm font-bold ${periodKey===period.value?'border-emerald-500/30 bg-emerald-500/10 text-emerald-300':'border-zinc-800 bg-zinc-900/60 text-zinc-300'}`}>{period.label}{periodKey===period.value&&<Activity size={16}/>}</button>)}
        <button type="button" aria-pressed={periodKey==='custom'} aria-expanded={Boolean(customDraft)} onClick={()=>setCustomDraft(customDraft?null:{...customRange})} className={`col-span-2 flex min-h-12 w-full items-center justify-center rounded-xl border px-3 text-sm font-bold ${periodKey==='custom'?'border-emerald-500/30 bg-emerald-500/10 text-emerald-300':'border-zinc-800 bg-zinc-900 text-zinc-200'}`}>Personalizado</button>
        </div>
        {customDraft && <div className="mt-3 space-y-3">
          <PremiumDateField label="De" value={customDraft.startKey} onChange={startKey=>setCustomDraft(current=>current&&{...current,startKey})}/>
          <PremiumDateField label="Até" value={customDraft.endKey} onChange={endKey=>setCustomDraft(current=>current&&{...current,endKey})}/>
          <button type="button" disabled={!customDraft.startKey||!customDraft.endKey} onClick={()=>{setCustomRange(customDraft);setPeriodKey('custom');setCustomDraft(null);setPeriodOpen(false);}} className="min-h-12 w-full rounded-xl bg-emerald-500 text-sm font-black text-zinc-950 disabled:opacity-40">Aplicar datas</button>
        </div>}
      </FilterSheet>}

      <ReportDrilldownSheet
        selection={drilldown}
        model={model}
        onClose={() => setDrilldown(null)}
      />
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1 rounded-[16px] px-1 py-2 text-[10px] font-bold transition ${
        active
          ? 'bg-zinc-800 text-emerald-300 shadow-sm'
          : 'text-zinc-600 hover:text-zinc-400'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
