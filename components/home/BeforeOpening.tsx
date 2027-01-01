'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart3, ChevronRight, CloudRain, Package, Route as RouteIcon, Store, Users, Wallet, Zap, type LucideIcon } from 'lucide-react';
import { PremiumStatusPill } from '@/components/ui/premium';
import { balanceCents } from '@/lib/operation/receivables';
import { dateKey, operationalDaySchedule } from '@/lib/operational-time';
import { dayProgram, nextOpeningFrom } from '@/lib/operation/opening';
import { splitOpenRoutes } from '@/lib/operation/open-routes';
import { weekdayMovement } from '@/lib/operation/weekday-movement';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { currentOpenShift } from '@/lib/operation/shift-context';
import { shiftRainChance, weatherFreshness } from '@/lib/weather/contract';
import { useWeather } from '@/components/home/WeatherCard';
import { pendingStockPurchases } from '@/lib/operation/stock-pending-entries';
import { customerReviewCases, readDismissedReviews } from '@/lib/customer-review-cases';
import { buildReplenishmentRadar } from '@/lib/stock-replenishment-radar';
import { committedStockQuantityMap } from '@/lib/stock-shopping';
import { useAppStore } from '@/store/useAppStore';

const WEEKDAYS = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];

/** Desenho 01: o dia sem pedidos continua útil. Só horário cadastrado, histórico real e pendências reais. */
export function BeforeOpening({ date }: { date?: string } = {}) {
  const router = useRouter();
  const settings = useAppStore(state => state.storeSettings);
  const deliveries = useAppStore(state => state.deliveries);
  const supplies = useAppStore(state => state.stockSupplies);
  const products = useAppStore(state => state.stockProducts);
  const customers = useAppStore(state => state.customers);
  const uid = useAppStore(state => state.user?.uid);
  const [now, setNow] = useState(0);
  useEffect(() => { setNow(Date.now()); const timer = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(timer); }, []);

  const day = now ? operationalDaySchedule(dateKey(new Date(now)), settings.schedule, settings.pauses, settings.holidaysOverrides) : undefined;
  const clock = now ? new Date(now).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }) : '';
  const next = day?.active ? day.shifts?.find(shift => shift.start > clock) : undefined;
  const routes = useAppStore(state => state.routes);
  const weather = useWeather(settings.weatherEnabled !== false);
  const nextOpening = useMemo(() => now ? nextOpeningFrom(settings, now, date || dateKey(new Date(now))) : null,
    [now, date, settings.schedule, settings.pauses, settings.holidaysOverrides]);
  // Última operação: o dia mais recente, antes de hoje, com pedidos concluídos.
  const lastDay = useMemo(() => {
    if (!now) return null;
    const today = dateKey(new Date(now));
    const days = new Map<string, { done: number; routes: Set<string> }>();
    for (const delivery of deliveries) {
      const at = Date.parse(String(delivery.completed_at || ''));
      if (!delivery.completed || !Number.isFinite(at)) continue;
      const key = dateKey(new Date(at));
      if (key >= today) continue;
      const row = days.get(key) || { done: 0, routes: new Set<string>() };
      row.done++; if (delivery.route_id) row.routes.add(delivery.route_id);
      days.set(key, row);
    }
    const key = [...days.keys()].sort().pop();
    return key ? { key, done: days.get(key)!.done, routes: days.get(key)!.routes.size } : null;
  }, [deliveries, now]);
  const receivables = useMemo(() => deliveries.filter(d => d.deferred_payment && balanceCents(d) > 0).length, [deliveries]);
  const movement = useMemo(() => now && next ? weekdayMovement(deliveries, now) : null, [deliveries, now, next]);
  const pendingPurchases = useMemo(() => pendingStockPurchases(supplies).length, [supplies]);
  const reviews = useMemo(() => customerReviewCases(customers, deliveries, readDismissedReviews(uid)).length, [customers, deliveries, uid]);
  const toBuy = useMemo(() => buildReplenishmentRadar(products, committedStockQuantityMap(supplies)).needsAction, [products, supplies]);
  const otherShift = now ? currentOpenShift(settings, new Date(now)) : null;
  const forgottenShift = otherShift && otherShift.date !== dateKey(new Date(now)) ? otherShift.date : '';
  const left = useMemo(() => splitOpenRoutes(routes, dateKey(new Date(now || 0))), [routes, now]);
  const leftOrders = useMemo(() => deliveries.filter(d => !d.completed && !isCancelledSiteDelivery(d) && !d.operational_dismissed_at && d.route_id && routes.some(r => r.id === d.route_id && r.status === 'aberta')).length, [deliveries, routes]);
  if (!now) return null;
  const future = Boolean(date && date > dateKey(new Date(now)));
  const program = future ? dayProgram(settings, date!) : null;
  const dateText = future ? new Date(`${date}T12:00:00-03:00`).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: '2-digit' }).replace(/^./, c => c.toUpperCase()) : '';
  const rain = weather.data?.status === 'ok' && nextOpening ? shiftRainChance(weather.data.report, weather.data.stale, nextOpening.from, nextOpening.to, now) : null;
  // Leitura velha não orienta em silêncio: a Home diz quando a previsão envelheceu ou venceu.
  const reading = weather.data?.status === 'ok' ? { state: weatherFreshness(weather.data.report, weather.data.stale, now), at: new Date(weather.data.report.fetchedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) } : null;
  const holiday = settings.holidaysOverrides?.[dateKey(new Date(now))];
  const reason = !day?.active ? (holiday ? 'Sem atendimento nesta data' : 'Hoje não há atendimento') : next ? 'Antes do horário de atendimento' : 'Fora do horário de atendimento';

  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  // Primeiro o que ficou aberto (só quando existe), depois as três conferências do desenho 01.
  const tasks = ([
    forgottenShift && [Store, 'text-amber-300', 'Encerrar expediente anterior', `Aberto desde ${forgottenShift.slice(8)}/${forgottenShift.slice(5, 7)}`, '/loja'],
    left.oldestDateKey && [RouteIcon, 'text-amber-300', 'Rotas ainda abertas', `${plural(left.earlier.length, 'rota', 'rotas')} desde ${left.oldestDateKey.slice(8)}/${left.oldestDateKey.slice(5, 7)}${leftOrders ? ` · ${plural(leftOrders, 'pedido pendente', 'pedidos pendentes')}` : ''}`, `/rotas?date=${left.oldestDateKey}&filter=abertas`],
    pendingPurchases > 0 && [Package, 'text-amber-300', 'Compra aguardando estoque', `${plural(pendingPurchases, 'compra precisa', 'compras precisam')} de conferência`, '/abastecimentos'],
    [Users, 'text-sky-300', 'Revisar clientes', reviews ? plural(reviews, 'possível cadastro duplicado', 'possíveis cadastros duplicados') : 'Cadastros e endereços', reviews ? '/clientes/duplicados' : '/clientes'],
    [Package, 'text-amber-300', 'Conferir estoque', toBuy ? plural(toBuy, 'produto abaixo da meta', 'produtos abaixo da meta') : 'Disponibilidade e reposição', '/estoque'],
    [Wallet, 'text-emerald-300', 'Conferir financeiro', receivables ? plural(receivables, 'pedido com saldo em aberto', 'pedidos com saldo em aberto') : 'Recebimentos e pendências', receivables ? '/clientes' : '/relatorios'],
  ] as (false | '' | [LucideIcon, string, string, string, string])[]).filter(Boolean) as [LucideIcon, string, string, string, string][];
  const max = movement ? Math.max(...movement.hours.map(item => item.count), 1) : 1;

  return <div data-before-opening={future ? 'future' : 'true'} className="space-y-3">
    <section aria-label="Abertura da loja" className="rounded-3xl bg-zinc-900/60 p-4">
      <div className="flex items-center gap-3"><Store size={22} className="shrink-0 text-amber-300" aria-hidden="true" />
        <div className="min-w-0 flex-1"><p data-opening-title className="text-sm font-bold text-zinc-100">{future ? dateText : settings.isOpen ? 'Loja aberta' : 'Loja fechada'}</p><p className="text-xs text-zinc-400">{program ? program.text : reason}</p></div>
        <PremiumStatusPill tone={future ? (program!.active ? 'success' : 'attention') : settings.isOpen ? 'success' : 'attention'}>{future ? (program!.active ? 'Previsto' : 'Fechada') : settings.isOpen ? 'Aberta' : 'Fechada'}</PremiumStatusPill>
      </div>
      <button type="button" onClick={() => router.push('/loja')} className="mt-3 flex min-h-12 w-full items-center justify-between gap-3 border-t border-white/[.07] pt-3 text-left">
        <span className="min-w-0"><span className="block text-xs text-zinc-400">{future ? (program!.active ? 'Abertura neste dia' : 'Próxima abertura depois') : 'Próxima abertura'}</span><span className="block text-sm font-semibold text-zinc-100">{nextOpening?.label || 'Cadastrar os horários da loja'}</span></span>
        <ChevronRight size={17} className="shrink-0 text-zinc-400" aria-hidden="true" />
      </button>
    </section>
    <div className="px-1"><p className="flex items-center gap-2 text-sm font-semibold text-sky-300"><Zap size={17} aria-hidden="true" />Ligeiro</p>
      <p className="mt-1 pl-[25px] text-sm leading-relaxed text-zinc-200">Aproveite o período sem atendimento para revisar pendências e preparar a próxima operação.</p>
      {rain !== null && <p data-home-rain className="mt-2 flex items-start gap-2 pl-[25px] text-sm leading-relaxed text-sky-200"><CloudRain size={16} className="mt-0.5 shrink-0" aria-hidden="true" />Pode chover no {future ? 'expediente desta data' : 'próximo expediente'} ({rain}% de chance). Vale rever o prazo informado e a equipe.{reading?.state === 'outdated' ? <span className="text-amber-300"> Leitura das {reading.at}, desatualizada.</span> : null}</p>}
      {reading?.state === 'expired' && nextOpening && <p data-home-rain-expired role="status" className="mt-2 pl-[25px] text-xs text-zinc-500">Previsão do tempo vencida: a última leitura é das {reading.at}.</p>}</div>
    {!future && movement && <section aria-label="Movimento habitual" className="rounded-2xl bg-emerald-500/[.06] p-4">
      <p className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-300"><span className="flex items-center gap-1.5"><Zap size={15} aria-hidden="true" />Ligeiro</span><span className="text-zinc-500">Antes de abrir</span></p>
      <h2 className="mt-3 text-base font-bold text-zinc-100">Prepare-se para o movimento de hoje</h2>
      <p className="mt-1 text-xs leading-relaxed text-zinc-300">{movement.weekday === 0 || movement.weekday === 6 ? 'Aos' : 'Às'} {WEEKDAYS[movement.weekday]}, sua loja costuma receber mais pedidos entre {movement.peakHour}h e {(movement.peakHour + 1) % 24}h.</p>
      <div className="mt-4 flex h-24 items-end gap-2" role="img" aria-label={movement.hours.map(item => `${item.hour}h: ${item.count} ${item.count === 1 ? 'pedido' : 'pedidos'}`).join(', ')}>
        {movement.hours.map(item => <span key={item.hour} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"><span className={`w-full max-w-9 rounded-md ${item.hour === movement.peakHour ? 'bg-emerald-300' : 'bg-emerald-500/25'}`} style={{ height: `${Math.max(6, item.count / max * 100)}%` }} /><span className="text-xs text-zinc-500">{item.hour}h</span></span>)}
      </div>
      <p className="mt-2 text-xs text-zinc-500">Estimativa baseada em {movement.orders} {movement.orders === 1 ? 'pedido' : 'pedidos'} de {movement.days} {WEEKDAYS[movement.weekday]}.</p>
      <button type="button" onClick={() => router.push('/relatorios?periodo=30d')} className="mt-2 flex min-h-11 w-full items-center gap-2 border-t border-emerald-500/15 pt-2 text-xs font-semibold text-emerald-300"><BarChart3 size={16} aria-hidden="true" /><span className="min-w-0 flex-1 text-left">Ver desempenho dos últimos 30 dias</span><ChevronRight size={16} aria-hidden="true" /></button>
    </section>}
    <section aria-label="Prepare a próxima operação">
      <h2 className="px-1 text-sm font-bold text-zinc-100">Prepare a próxima operação</h2>
      <ul className="mt-1 divide-y divide-white/[.07]">{tasks.map(([Icon, tone, title, detail, href]) => <li key={title}><button type="button" onClick={() => router.push(href)} className="flex min-h-14 w-full items-center gap-3 px-1 py-2 text-left">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[.05] ${tone}`}><Icon size={19} aria-hidden="true" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-zinc-100">{title}</span><span className="block text-xs text-zinc-500">{detail}</span></span><ChevronRight size={17} className="shrink-0 text-zinc-500" aria-hidden="true" />
      </button></li>)}</ul>
    </section>
    <section aria-label="Última operação" className="border-t border-white/[.07] pt-3">
      <div className="flex items-center justify-between gap-2 px-1"><h2 className="text-sm font-bold text-zinc-100">Última operação <span className="font-normal text-zinc-500">{lastDay?.key.slice(8)}{lastDay ? '/' : ''}{lastDay?.key.slice(5, 7)}</span></h2><button type="button" onClick={() => router.push('/relatorios')} className="min-h-11 text-xs font-semibold text-emerald-300">Ver relatório</button></div>
      <dl className="grid grid-cols-2 gap-2">{([['Entregas concluídas', lastDay?.done ?? '–'], ['Rotas realizadas', lastDay?.routes ?? '–']] as const).map(([label, value]) => <div key={label} className="rounded-2xl bg-zinc-900/60 p-3"><dt className="text-xs text-zinc-400">{label}</dt><dd className="mt-1 text-2xl font-bold tabular-nums text-zinc-50">{value}</dd></div>)}</dl>
    </section>
  </div>;
}
