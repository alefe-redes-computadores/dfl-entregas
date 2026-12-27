'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart3, ChevronRight, Clock3, Package, ShoppingCart, Users, Zap, type LucideIcon } from 'lucide-react';
import { dateKey, operationalDaySchedule } from '@/lib/operational-time';
import { weekdayMovement } from '@/lib/operation/weekday-movement';
import { pendingStockPurchases } from '@/lib/operation/stock-pending-entries';
import { customerReviewCases, readDismissedReviews } from '@/lib/customer-review-cases';
import { buildReplenishmentRadar } from '@/lib/stock-replenishment-radar';
import { committedStockQuantityMap } from '@/lib/stock-shopping';
import { useAppStore } from '@/store/useAppStore';

const WEEKDAYS = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
const hourLabel = (time: string) => { const [h, m] = time.split(':'); return `${Number(h)}h${m && m !== '00' ? m : ''}`; };

/** Desenho 01: o dia sem pedidos continua útil. Só horário cadastrado, histórico real e pendências reais. */
export function BeforeOpening() {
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
  const movement = useMemo(() => now && next ? weekdayMovement(deliveries, now) : null, [deliveries, now, next]);
  const pendingPurchases = useMemo(() => pendingStockPurchases(supplies).length, [supplies]);
  const reviews = useMemo(() => customerReviewCases(customers, deliveries, readDismissedReviews(uid)).length, [customers, deliveries, uid]);
  const toBuy = useMemo(() => buildReplenishmentRadar(products, committedStockQuantityMap(supplies)).needsAction, [products, supplies]);
  if (!now) return null;

  const tasks = ([
    [pendingPurchases, Package, 'text-amber-300', 'Compra aguardando estoque', `${pendingPurchases} ${pendingPurchases === 1 ? 'compra precisa' : 'compras precisam'} de conferência`, '/abastecimentos'],
    [reviews, Users, 'text-violet-300', 'Cadastros para revisar', `${reviews} ${reviews === 1 ? 'caso' : 'casos'} de possível duplicidade`, '/clientes/duplicados'],
    [toBuy, ShoppingCart, 'text-sky-300', 'Planejamento de compras', `${toBuy} ${toBuy === 1 ? 'produto abaixo' : 'produtos abaixo'} da meta`, '/estoque'],
  ] as [number, LucideIcon, string, string, string, string][]).filter(([count]) => count > 0);
  const max = movement ? Math.max(...movement.hours.map(item => item.count), 1) : 1;

  return <div data-before-opening="true" className="space-y-3">
    <section aria-label="Abertura da loja" className="rounded-2xl bg-zinc-900/60 px-4 py-3">
      <p className="flex items-center gap-2 text-sm font-bold text-zinc-100"><Clock3 size={17} className="shrink-0 text-emerald-300" aria-hidden="true" />{next ? `Sua loja abre às ${hourLabel(next.start)}` : day?.active ? 'Loja ainda não aberta no app' : 'Hoje a loja não funciona'}</p>
      <p className="mt-1 text-xs text-zinc-400">Nenhum pedido registrado hoje.</p>
      {day?.active && <button type="button" onClick={() => router.push('/loja')} className="mt-2 flex min-h-11 w-full items-center justify-between border-t border-white/[.07] pt-2 text-sm font-semibold text-zinc-200">Preparar operação<ChevronRight size={17} className="text-emerald-300" aria-hidden="true" /></button>}
    </section>
    {movement && <section aria-label="Movimento habitual" className="rounded-2xl bg-emerald-500/[.06] p-4">
      <p className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-300"><span className="flex items-center gap-1.5"><Zap size={15} aria-hidden="true" />Ligeiro</span><span className="text-zinc-500">Antes de abrir</span></p>
      <h2 className="mt-3 text-base font-bold text-zinc-100">Prepare-se para o movimento de hoje</h2>
      <p className="mt-1 text-xs leading-relaxed text-zinc-300">{movement.weekday === 0 || movement.weekday === 6 ? 'Aos' : 'Às'} {WEEKDAYS[movement.weekday]}, sua loja costuma receber mais pedidos entre {movement.peakHour}h e {(movement.peakHour + 1) % 24}h.</p>
      <div className="mt-4 flex h-24 items-end gap-2" role="img" aria-label={movement.hours.map(item => `${item.hour}h: ${item.count} ${item.count === 1 ? 'pedido' : 'pedidos'}`).join(', ')}>
        {movement.hours.map(item => <span key={item.hour} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"><span className={`w-full max-w-9 rounded-md ${item.hour === movement.peakHour ? 'bg-emerald-300' : 'bg-emerald-500/25'}`} style={{ height: `${Math.max(6, item.count / max * 100)}%` }} /><span className="text-xs text-zinc-500">{item.hour}h</span></span>)}
      </div>
      <p className="mt-2 text-xs text-zinc-500">Estimativa baseada em {movement.orders} {movement.orders === 1 ? 'pedido' : 'pedidos'} de {movement.days} {WEEKDAYS[movement.weekday]}.</p>
      <button type="button" onClick={() => router.push('/relatorios?periodo=30d')} className="mt-2 flex min-h-11 w-full items-center gap-2 border-t border-emerald-500/15 pt-2 text-xs font-semibold text-emerald-300"><BarChart3 size={16} aria-hidden="true" /><span className="min-w-0 flex-1 text-left">Ver desempenho dos últimos 30 dias</span><ChevronRight size={16} aria-hidden="true" /></button>
    </section>}
    {tasks.length > 0 && <section aria-label="Resolva antes de abrir">
      <h2 className="px-1 text-sm font-bold text-zinc-100">Resolva antes de abrir</h2>
      <ul className="mt-1 divide-y divide-white/[.07]">{tasks.map(([, Icon, tone, title, detail, href]) => <li key={href}><button type="button" onClick={() => router.push(href)} className="flex min-h-14 w-full items-center gap-3 px-1 py-2 text-left">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[.05] ${tone}`}><Icon size={19} aria-hidden="true" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-zinc-100">{title}</span><span className="block text-xs text-zinc-500">{detail}</span></span><ChevronRight size={17} className="shrink-0 text-zinc-500" aria-hidden="true" />
      </button></li>)}</ul>
    </section>}
  </div>;
}
