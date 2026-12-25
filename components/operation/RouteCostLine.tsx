'use client';
import { useMemo } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { deliveryPoint } from '@/lib/route-intelligence';
import { storedOriginPoint } from '@/lib/store-origin';
import { routeCost } from '@/lib/operation/route-cost';
import type { Delivery, Motoboy } from '@/types';

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** L18: estimativa separada do dinheiro do acerto. */
export function RouteCostLine({ deliveries, driver, hidden }: { deliveries: Delivery[]; driver?: Motoboy; hidden: boolean }) {
  const settings = useAppStore(state => state.storeSettings);
  const customers = useAppStore(state => state.customers);
  const cost = useMemo(() => {
    const byId = new Map(customers.map(customer => [customer.id, customer]));
    return routeCost({ origin: storedOriginPoint(settings), deliveries, driver, costPerKm: settings.displacementCostPerKm, pointOf: delivery => deliveryPoint(delivery, byId.get(delivery.customer_id)) });
  }, [deliveries, driver, settings, customers]);
  if (!cost) return null;
  const show = (value: number) => hidden ? 'R$ •••' : money(value);
  const distance = cost.meters === null ? null : `${(cost.meters / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km em linha reta`;
  return <p data-dfl-route-cost className="mt-3 text-[11px] leading-relaxed text-zinc-400">
    {cost.total !== null
      ? <><b className="text-zinc-200">Custo logístico: {show(cost.total)}</b> (remuneração {show(cost.pay!)} + deslocamento estimado {show(cost.displacement!)}) · {show(cost.perStop!)} por parada · {distance}</>
      : [cost.pay !== null ? `Remuneração da rota: ${show(cost.pay)}` : `Remuneração: ${cost.payNote}`, cost.displacement !== null ? `deslocamento estimado ${show(cost.displacement)}` : null, distance].filter(Boolean).join(' · ')}
  </p>;
}
