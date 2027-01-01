import type { Delivery, Route } from '@/types';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';

/** L15 — o que precisa ser resolvido antes dos acertos, na ordem em que um depende do outro. */
export type ShiftStep = { id: 'orders' | 'routes' | 'writes'; title: string; href: string };

export function shiftClosingSteps(input: {
  dayOrders: readonly Delivery[]; dayRoutes: readonly Route[]; knownRouteIds: ReadonlySet<string>; unconfirmedWrites: number; serverQueuePending?: boolean;
}): ShiftStep[] {
  const unrouted = input.dayOrders.filter(d => !input.knownRouteIds.has(d.route_id || '') && !d.completed
    && !d.operational_dismissed_at && !d.developer_test && !d.return_to_store && isDeliveryFulfillment(d) && !isCancelledSiteDelivery(d)).length;
  const open = input.dayRoutes.filter(route => route.status === 'aberta').length;
  const steps: ShiftStep[] = [];
  if (unrouted) steps.push({ id: 'orders', title: `${unrouted} ${unrouted === 1 ? 'pedido sem rota' : 'pedidos sem rota'}`, href: '/entregas' });
  if (open) steps.push({ id: 'routes', title: `${open} ${open === 1 ? 'rota ainda aberta' : 'rotas ainda abertas'}`, href: '/rotas' });
  if (input.unconfirmedWrites) steps.push({ id: 'writes', title: `${input.unconfirmedWrites} ${input.unconfirmedWrites === 1 ? 'registro sem confirmação' : 'registros sem confirmação'}`, href: '/mais/diagnostico' });
  else if (input.serverQueuePending) steps.push({ id: 'writes', title: 'Alterações ainda não enviadas ao servidor', href: '/mais/diagnostico' });
  return steps;
}
