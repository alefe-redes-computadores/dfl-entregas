'use client';
import { ProfileAvatar } from '@/components/customers/ProfileAvatar';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { operationalBackTarget, withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import {
  Bike,
  Calculator,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Edit3,
  PackageOpen,
  ReceiptText,
  Route as RouteIcon,
} from 'lucide-react';

import { useAppStore } from '@/store/useAppStore';
import {
  operationalDateKey,
  routeOperationalDate,
} from '@/lib/motoboy-analytics';
import {
  buildMotoboyLedger,
  describePaymentRule,
} from '@/lib/motoboy-ledger';
import {collectionCompensationContext} from '@/lib/operation/recorded-settlement';
import { MotoboyOperationalMemory } from '@/components/intelligence/EntityOperationalMemory';

const money = (value: number) =>
  value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });

const monthKey = (value: string | Date) => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

function Content() {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get('id');

  const motoboy = useAppStore((state) =>
    state.motoboys.find((item) => item.id === id),
  );
  const selectedDate = useAppStore((state) => state.selectedDate);
  const routes = useAppStore((state) => state.routes);
  const deliveries = useAppStore((state) => state.deliveries);
  const expenses = useAppStore((state) => state.operationalExpenses);
  const stockSupplies=useAppStore(s=>s.stockSupplies);

  const [month, setMonth] = useState(() => new Date());
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});
  const [balanceOpen, setBalanceOpen] = useState(false);

  const ledger = useMemo(
    () =>
      motoboy
        ? buildMotoboyLedger({
            motoboy,
            routes,
            deliveries,
            expenses,
            stockSupplies,
          })
        : null,
    [deliveries, expenses, motoboy, routes,stockSupplies],
  );

  if (!motoboy || !ledger) {
    return (
      <div className="py-20 text-center">
        <p className="font-bold">Entregador não encontrado</p>
        <button
          onClick={() => router.replace(operationalBackTarget(window.location.pathname,window.location.search)||'/motoboys',{scroll:false})}
          className="mt-4 text-sm font-bold text-sky-400"
        >
          Voltar
        </button>
      </div>
    );
  }

  const selectedMonthKey = monthKey(month);
  const monthDays = ledger.days.filter((day) =>
    day.key.startsWith(selectedMonthKey),
  );

  const monthRoutes = monthDays.flatMap((day) => day.routes);
  const monthDeliveries = monthDays.flatMap((day) => day.deliveries);
  const monthCompleted = monthDeliveries.filter((delivery) => delivery.completed);
  const monthSettlement = monthDays.reduce(
    (sum, day) => sum + (day.settlement?.amount || 0),
    0,
  );
  const monthAdjustments = monthDays.reduce(
    (sum, day) =>
      sum +
      (day.settlement?.settlement_adjustments || []).filter(a=>!day.settlement?.settlement_included_collection_ids?.includes(a.id)).reduce(
        (current, adjustment) => current + adjustment.amount,
        0,
      ),
    0,
  );

  const paymentRule = describePaymentRule(motoboy.payment_rule);

  const moveMonth = (delta: number) =>
    setMonth(
      (current) =>
        new Date(
          current.getFullYear(),
          current.getMonth() + delta,
          1,
        ),
    );

  return (
    <div className="dfl-page">
      <header className="flex items-center gap-3">
        <button
          onClick={() => router.replace(operationalBackTarget(window.location.pathname,window.location.search)||'/motoboys',{scroll:false})}
          className="dfl-icon-button"
          aria-label="Voltar para motoboys"
        >
          <ChevronLeft size={20} />
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-black text-sky-400">
            Ficha do entregador
          </p>
          <h1 className="break-words font-heading text-lg leading-tight font-black text-zinc-100">
            {motoboy.name}
          </h1>
        </div>

        <button
          onClick={() => router.push(withCurrentOperationalReturnTo(`/motoboys/editar?id=${encodeURIComponent(motoboy.id)}`,true))}
          className="flex h-10 items-center gap-2 px-3 text-xs rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
        >
          <Edit3 size={15} />
          Editar
        </button>
      </header>

      <section className="overflow-hidden rounded-[24px] border border-zinc-800 bg-zinc-900/40">
        <div className="flex items-center gap-3 p-4">
          <ProfileAvatar value={motoboy.avatar} fallbackIcon="bike" fallbackTone="sky" inactive={!motoboy.active} size={23} className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl"/>

          <div className="min-w-0 flex-1">
            <p className="text-base font-black text-zinc-100">
              {motoboy.active ? 'Ativo' : 'Inativo'}
            </p>
            <p className="mt-0.5 text-[11px] font-black text-zinc-600">
              {motoboy.type || 'Tipo não informado'}
            </p>
          </div>

          {ledger.lastSettlement && (
            <div className="text-right">
              <p className="text-[11px] font-black text-zinc-700">
                Último acerto
              </p>
              <p className="mt-1 text-xs font-black text-emerald-400">
                {money(ledger.lastSettlement.amount)}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-600">
                {new Date(ledger.lastSettlement.occurred_at).toLocaleDateString(
                  'pt-BR',
                  { timeZone: 'America/Sao_Paulo' },
                )}
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-zinc-800 [&>div:nth-child(even)]:border-l [&>div:nth-child(even)]:border-zinc-800 [&>div:nth-child(n+3)]:border-t [&>div:nth-child(n+3)]:border-zinc-800 sm:[&>div:nth-child(n+3)]:border-t-0">
          <Stat value={String(ledger.linkedRoutes.length)} label="Rotas" />
          <Stat
            value={String(ledger.completedDeliveries.length)}
            label="Entregas"
          />
          <Stat
            value={String(ledger.days.length)}
            label="Dias com registros"
          />
          <Stat value={String(ledger.receivedCollections.length)} label="Coletas recebidas"/>
        </div>
      </section>

      {ledger.carriedBalance && (
        <button type="button" onClick={() => setBalanceOpen((value) => !value)} className={`w-full rounded-[24px] border p-4 text-left ${ledger.carriedBalance.direction === 'store_credit' ? 'border-amber-500/25 bg-amber-500/[.06]' : 'border-sky-500/25 bg-sky-500/[.06]'}`}>
          <div className="flex items-center gap-3">
            <CircleDollarSign size={20} className={ledger.carriedBalance.direction === 'store_credit' ? 'text-amber-400' : 'text-sky-400'} />
            <div className="min-w-0 flex-1"><p className="text-[11px] font-black text-zinc-500">Saldo para o próximo acerto</p><p className="mt-1 text-lg font-black text-zinc-100">{money(ledger.carriedBalance.amount)}</p></div>
            <ChevronDown size={17} className={`text-zinc-500 transition ${balanceOpen ? 'rotate-180' : ''}`} />
          </div>
          <p className="mt-2 text-xs text-zinc-400">{ledger.carriedBalance.direction === 'store_credit' ? `${motoboy.name} está com crédito da loja.` : `A loja deve este valor a ${motoboy.name}.`}</p>
          {balanceOpen && <div className="mt-3 border-t border-white/10 pt-3 text-[11px] leading-relaxed text-zinc-500">Origem: acerto de {new Date(ledger.carriedBalance.source.occurred_at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}. Só o saldo marcado para transporte entra no próximo acerto; valores quitados não acumulam.</div>}
        </button>
      )}

      <button
        onClick={() => router.push(withCurrentOperationalReturnTo(`/motoboys/acerto?id=${encodeURIComponent(motoboy.id)}&date=${encodeURIComponent(operationalDateKey(selectedDate))}`,true))}
        className="flex h-13 min-h-[52px] items-center justify-center gap-2 rounded-[16px] bg-emerald-500 text-sm font-black text-zinc-950 shadow-lg shadow-emerald-500/10 active:scale-[.98]"
      >
        <Calculator size={18} />
        Abrir acerto de caixa
      </button>

      <section className="rounded-[24px] border border-sky-500/15 bg-sky-500/[.035] p-4">
        <p className="text-[11px] font-black text-sky-400">
          Regra de pagamento
        </p>
        <p className="mt-2 text-sm font-black leading-relaxed text-zinc-200">
          {paymentRule}
        </p>
        <details className="mt-1 text-[11px] leading-relaxed text-zinc-500">
          <summary className="flex min-h-9 cursor-pointer items-center font-bold text-sky-300">Como o acerto é calculado</summary>
          <p>A ficha mostra somente a regra cadastrada. O valor do acerto é calculado
          por dia no fluxo de caixa, nunca usando o histórico acumulado.</p>
        </details>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-black text-zinc-600">
              Histórico financeiro
            </p>
            <h2 className="mt-0.5 font-heading text-base font-black text-zinc-100">
              Trabalho por dia
            </h2>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => moveMonth(-1)}
              className="dfl-icon-button h-9 w-9"
            >
              <ChevronLeft size={16} />
            </button>

            <div className="min-w-[105px] text-center">
              <CalendarDays size={13} className="mx-auto text-sky-400" />
              <p className="mt-0.5 text-[11px] font-black first-letter:uppercase text-zinc-300">
                {month.toLocaleDateString('pt-BR', {
                  month: 'short',
                  year: 'numeric',
                })}
              </p>
            </div>

            <button
              onClick={() => moveMonth(1)}
              className="dfl-icon-button h-9 w-9"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <section className="grid grid-cols-2 gap-2">
          <MonthMetric
            icon={Bike}
            label="Dias / rotas"
            value={`${monthDays.length} / ${monthRoutes.length}`}
          />
          <MonthMetric
            icon={PackageOpen}
            label="Entregas"
            value={String(monthCompleted.length)}
          />
          <MonthMetric icon={PackageOpen} label="Coletas recebidas" value={String(monthDays.reduce((sum,day)=>sum+day.collections.filter(s=>s.status==='recebido'||s.status==='conferido').length,0))}/>
          <MonthMetric icon={CalendarDays} label="Coletas pendentes" value={String(monthDays.reduce((sum,day)=>sum+day.collections.filter(s=>s.status!=='recebido'&&s.status!=='conferido').length,0))}/>
          <MonthMetric
            icon={CircleDollarSign}
            label="Bruto já acertado"
            value={money(monthSettlement)}
            tone="green"
          />
          {/* Sem acerto registrado o total fica em zero: dizer quantos dias ainda faltam, sem estimar valor. */}
          {motoboy.settlement_required!==false&&<MonthMetric
            icon={CalendarDays}
            label="Dias a acertar"
            value={String(monthDays.filter(day=>!day.settlement&&day.deliveries.some(delivery=>delivery.completed)).length)}
            tone="amber"
          />}
          <MonthMetric
            icon={ReceiptText}
            label="Ajustes registrados"
            value={money(monthAdjustments)}
            tone="amber"
          />
        </section>

        {monthDays.length > 0 ? (
          <div className="space-y-2">
            {monthDays.map((day) => {
              const open = expandedDays[day.key] === true;
              const completed = day.deliveries.filter(
                (delivery) => delivery.completed,
              ).length;

              return (
                <article
                  key={day.key}
                  className="overflow-hidden rounded-[24px] border border-zinc-800/80 bg-zinc-900/35"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedDays((current) => ({
                        ...current,
                        [day.key]: !open,
                      }))
                    }
                    className="flex w-full items-center gap-3 p-3.5 text-left active:bg-zinc-900/60"
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-500/10 text-sky-400">
                      <CalendarDays size={17} />
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-black first-letter:uppercase text-zinc-200">
                        {new Date(`${day.key}T12:00:00-03:00`).toLocaleDateString(
                          'pt-BR',
                          {
                            weekday: 'long',
                            day: '2-digit',
                            month: 'short',
                          },
                        )}
                      </p>
                      <p className="mt-1 text-[11px] font-bold text-zinc-600">
                        {day.routes.length} rota{day.routes.length === 1 ? '' : 's'} ·{' '}
                        {completed} entrega{completed === 1 ? '' : 's'}{day.collections.length>0?' · '+day.collections.length+' '+(day.collections.length===1?'coleta':'coletas'):''}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      {day.settlement ? (
                        <>
                          <p className="text-[11px] font-black uppercase text-emerald-500">
                            Acerto
                          </p>
                          <p className="mt-0.5 text-xs font-black text-emerald-400">
                            {money(day.settlement.amount)}
                          </p>
                        </>
                      ) : (
                        <p className="text-[11px] font-black text-zinc-700">
                          Sem acerto
                        </p>
                      )}
                    </div>

                    <ChevronDown
                      size={15}
                      className={`text-zinc-700 transition-transform ${
                        open ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {open && (
                    <div className="border-t border-zinc-800/70 p-2.5">
                      <div className="mb-2 grid grid-cols-2 gap-2">
                        <div className="rounded-xl bg-zinc-950/35 p-2.5">
                          <p className="text-[11px] font-black uppercase text-zinc-700">
                            Bruto do acerto registrado
                          </p>
                          <p className="mt-1 text-[11px] font-black text-emerald-300">
                            {day.settlement?money(day.settlement.amount):'Não registrado'}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            router.push(withCurrentOperationalReturnTo(`/motoboys/acerto?id=${encodeURIComponent(motoboy.id)}&date=${encodeURIComponent(day.key)}`,true))
                          }
                          className="rounded-xl border border-emerald-500/15 bg-emerald-500/[.04] p-2.5 text-left"
                        >
                          <p className="text-[11px] font-black uppercase text-emerald-500">
                            Acerto do dia
                          </p>
                          <p className="mt-1 text-[11px] font-black text-emerald-300">
                            Abrir caixa
                          </p>
                        </button>
                      </div>

                      {day.collections.length>0&&<section aria-label="Coletas do dia" className="mb-2 space-y-2 rounded-xl border border-sky-500/20 p-2.5"><h3 className="text-xs font-black text-sky-300">Rota 0 · Coletas</h3>{day.collections.map(supply=>{const compensation=collectionCompensationContext(supply,motoboy,expenses);return <button key={supply.id} type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/abastecimentos/detalhes?id='+encodeURIComponent(supply.id)+'&collection=1',true))} className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-zinc-950/40 p-2 text-left"><PackageOpen size={16} className="shrink-0 text-sky-300"/><span className="min-w-0 flex-1"><strong className="block break-words text-xs">{supply.supplier}</strong><span className="block text-[11px] text-zinc-400">{supply.freight_posted_at?'Registrada':'Pendente'} · {compensation.value}</span></span><ChevronRight size={15}/></button>})}</section>}
                      <div className="space-y-1.5">
                        {[...day.routes]
                          .sort(
                            (a, b) =>
                              new Date(routeOperationalDate(a) || 0).getTime() -
                              new Date(routeOperationalDate(b) || 0).getTime(),
                          )
                          .map((route) => {
                            const routeDeliveries = day.deliveries.filter(
                              (delivery) => delivery.route_id === route.id,
                            );
                            const done = routeDeliveries.filter(
                              (delivery) => delivery.completed,
                            ).length;

                            return (
                              <button
                                key={route.id}
                                type="button"
                                onClick={() =>
                                  router.push(
                                    withCurrentOperationalReturnTo(`/rotas/details?id=${encodeURIComponent(route.id)}&date=${encodeURIComponent(
                                      day.key,
                                    )}`,true),
                                  )
                                }
                                className="flex w-full items-center gap-3 rounded-[16px] border border-zinc-800/70 bg-zinc-950/30 px-3 py-2.5 text-left active:bg-zinc-900"
                              >
                                <span className="grid h-8 w-8 place-items-center rounded-xl bg-zinc-900 text-sky-400">
                                  <RouteIcon size={14} />
                                </span>

                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-[11px] font-black text-zinc-300">
                                    {route.name}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-zinc-700">
                                    {routeOperationalDate(route)
                                      ? new Date(
                                          routeOperationalDate(route)!,
                                        ).toLocaleTimeString('pt-BR', {
                                          hour: '2-digit',
                                          minute: '2-digit',
                                          timeZone: 'America/Sao_Paulo',
                                        })
                                      : 'Sem horário'}
                                  </p>
                                </div>

                                <div className="shrink-0 text-right">
                                  <p className="text-[11px] font-black text-zinc-300">
                                    {done}/{routeDeliveries.length}
                                  </p>
                                  <p
                                    className={`mt-0.5 text-[11px] font-black ${
                                      route.status === 'fechada'
                                        ? 'text-emerald-500'
                                        : 'text-amber-500'
                                    }`}
                                  >
                                    {route.status === 'fechada'
                                      ? 'Finalizada'
                                      : 'Aberta'}
                                  </p>
                                </div>

                                <ChevronRight size={14} className="text-zinc-700" />
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="dfl-empty">
            <Bike size={30} className="mx-auto text-zinc-700" />
            <p className="mt-3 text-sm font-black text-zinc-300">
              Nenhuma operação neste mês
            </p>
            <p className="mx-auto mt-1 max-w-[250px] text-[11px] text-zinc-600">
              Navegue pelos meses para consultar dias trabalhados, rotas e acertos.
            </p>
          </div>
        )}
      </section>

      <section className="rounded-[24px] border border-zinc-800/70 bg-zinc-900/30 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-black text-zinc-600">Movimentações financeiras</p>
            <p className="mt-1 text-[11px] text-zinc-500">Acertos e demais lançamentos ligados ao entregador</p>
          </div>
          <button type="button" onClick={() => router.push(withCurrentOperationalReturnTo(`/despesas?motoboy=${encodeURIComponent(motoboy.id)}`,true))} className="rounded-xl border border-sky-500/20 bg-sky-500/[.05] px-3 py-2 text-[11px] font-black text-sky-300">Ver movimentações</button>
        </div>
      </section>

      <MotoboyOperationalMemory motoboyId={motoboy.id} />
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="px-2 py-3 text-center">
      <p className="text-sm font-black text-zinc-200">{value}</p>
      <p className="mt-0.5 text-[11px] text-zinc-400">{label}</p>
    </div>
  );
}

function MonthMetric({
  icon: Icon,
  label,
  value,
  tone = 'sky',
}: {
  icon: typeof Bike;
  label: string;
  value: string;
  tone?: 'sky' | 'green' | 'amber';
}) {
  const color =
    tone === 'green'
      ? 'text-emerald-400'
      : tone === 'amber'
        ? 'text-amber-400'
        : 'text-sky-400';

  return (
    <div className="rounded-[18px] border border-zinc-800/70 bg-zinc-900/35 p-3">
      <Icon size={14} className={color} />
      <p className="mt-2 truncate text-sm font-black text-zinc-200">{value}</p>
      <p className="mt-0.5 text-[11px] font-bold text-zinc-600">{label}</p>
    </div>
  );
}

export default function MotoboyDetailsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-zinc-600">Carregando...</div>
      }
    >
      <Content />
    </Suspense>
  );
}
