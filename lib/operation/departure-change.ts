import type { Delivery, Route } from '@/types';
import { routeCashFlow } from '@/lib/route-cash-flow';
import { routeStartedAt } from '@/lib/operational-time';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';

export type DepartureChangeShortfall = {
  id: string; name: string; shortfall: number; fund: number; required: number;
  /** O que ainda faltaria reusando o dinheiro recebido nas paradas anteriores. Informativo. */
  reuseShortfall: number;
};

/** Rotas ainda na loja cujo troco previsto passa do fundo informado (mesma política da conferência de saída). */
export function departureChangeShortfalls(routes: readonly Route[], deliveries: readonly Delivery[]): DepartureChangeShortfall[] {
  const linked = new Map<string, Delivery[]>();
  for (const delivery of deliveries) {
    if (!delivery.route_id || isCancelledSiteDelivery(delivery)) continue;
    const bucket = linked.get(delivery.route_id);
    if (bucket) bucket.push(delivery); else linked.set(delivery.route_id, [delivery]);
  }
  const short: DepartureChangeShortfall[] = [];
  for (const route of routes) {
    const orders = linked.get(route.id);
    if (route.status !== 'aberta' || !orders || routeStartedAt(route)) continue;
    const flow = routeCashFlow(orders, route.change_money, 'initial_fund_only');
    if (flow.plannedPixChange <= 0) continue;
    short.push({
      id: route.id, name: route.name || 'Rota', shortfall: flow.plannedPixChange, fund: flow.initialCash, required: flow.requiredChange,
      reuseShortfall: routeCashFlow(orders, route.change_money, 'reuse_previous_receipts').plannedPixChange,
    });
  }
  return short;
}
