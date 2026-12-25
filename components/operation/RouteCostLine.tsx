'use client';
import { useMemo } from 'react';
import { Route as RouteIcon } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { deliveryPoint } from '@/lib/route-intelligence';
import { storedOriginPoint } from '@/lib/store-origin';
import { routeCost, routeLogisticBalance } from '@/lib/operation/route-cost';
import type { Delivery, Motoboy } from '@/types';

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function Part({ color, label, value }: { color: string; label: string; value: string }) {
  return <div className="flex items-center justify-between gap-3">
    <dt className="flex min-w-0 items-center gap-2 text-xs text-zinc-400"><span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${color}`} />{label}</dt>
    <dd className="shrink-0 text-sm font-bold tabular-nums text-zinc-100">{value}</dd>
  </div>;
}

/** L17/L18: receita de entrega e custo estimado, separados do dinheiro do acerto. */
export function RouteCostLine({ deliveries, driver, hidden }: { deliveries: Delivery[]; driver?: Motoboy; hidden: boolean }) {
  const settings = useAppStore(state => state.storeSettings);
  const customers = useAppStore(state => state.customers);
  const cost = useMemo(() => {
    const byId = new Map(customers.map(customer => [customer.id, customer]));
    return routeCost({ origin: storedOriginPoint(settings), deliveries, driver, costPerKm: settings.displacementCostPerKm, pointOf: delivery => deliveryPoint(delivery, byId.get(delivery.customer_id)) });
  }, [deliveries, driver, settings, customers]);
  const { fees, result } = useMemo(() => routeLogisticBalance(deliveries, cost), [deliveries, cost]);
  if (!cost && !fees.known) return null;
  const show = (value: number) => hidden ? 'R$ •••' : money(value);
  const headline = cost?.total ?? cost?.pay ?? null;
  const share = cost?.total ? Math.round((cost.pay! / cost.total) * 100) : null;
  return <section data-dfl-route-cost aria-label="Custo logístico da rota" className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
    <p className="flex items-center gap-2 text-xs font-bold text-zinc-300"><RouteIcon size={15} aria-hidden="true" className="text-sky-400" />{cost?.total != null ? 'Custo logístico estimado' : 'Entrega desta rota'}</p>
    {headline !== null && <p className="mt-2 text-2xl font-black tabular-nums text-sky-300">{show(headline)}{cost!.total == null && <span className="ml-2 text-xs font-bold text-zinc-500">remuneração</span>}</p>}
    {share !== null && <div aria-hidden="true" className="mt-3 flex h-2 gap-1">
      <span className="rounded-full bg-sky-400" style={{ width: `${share}%` }} /><span className="flex-1 rounded-full bg-slate-500" />
    </div>}
    <dl className="mt-3 space-y-2">
      {cost?.total != null && <><Part color="bg-sky-400" label="Motoboy" value={show(cost.pay!)} /><Part color="bg-slate-500" label="Deslocamento estimado" value={show(cost.displacement!)} /></>}
      {cost && cost.total == null && cost.pay === null && <p className="text-xs text-zinc-500">Remuneração: {cost.payNote}.</p>}
      {cost && cost.total == null && cost.displacement !== null && <Part color="bg-slate-500" label="Deslocamento estimado" value={show(cost.displacement)} />}
      {fees.known > 0 && <Part color="bg-emerald-400" label={fees.known === fees.orders ? 'Taxas de entrega cobradas' : `Taxas informadas (${fees.known} de ${fees.orders} ${fees.orders === 1 ? 'pedido' : 'pedidos'})`} value={show(fees.total)} />}
    </dl>
    {result !== null && <p className="mt-3 flex items-center justify-between gap-3 border-t border-zinc-800 pt-3 text-sm font-bold text-zinc-200">
      {result >= 0 ? 'Taxas cobrem o custo, sobra' : 'Loja completa o custo em'}<span className={`tabular-nums ${result >= 0 ? 'text-emerald-300' : 'text-amber-300'}`}>{show(Math.abs(result))}</span></p>}
    {cost && (cost.perStop !== null || cost.meters !== null) && <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-zinc-800 pt-3">
      {cost.perStop !== null && <div><dt className="text-[11px] text-zinc-500">Custo por parada</dt><dd className="mt-1 text-base font-black tabular-nums text-zinc-100">{show(cost.perStop)}</dd></div>}
      {cost.meters !== null && <div><dt className="text-[11px] text-zinc-500">Distância em linha reta</dt><dd className="mt-1 text-base font-black tabular-nums text-zinc-100">{(cost.meters / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km</dd><dd className="text-[10px] text-zinc-600">O trajeto real é maior.</dd></div>}
    </dl>}
  </section>;
}
