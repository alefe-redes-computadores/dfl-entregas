import type { Delivery, Route } from '@/types';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { countsForCourier } from '@/lib/operation/order-cancellation';
import { routeStartedAt } from '@/lib/operational-time';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';

/**
 * Pedidos cancelados continuam no histórico e na checagem de IDs remotos,
 * mas não representam parada pendente nem impedem fechamento.
 */
export const activeRouteDeliveries = (deliveries: Delivery[]): Delivery[] =>
  deliveries.filter((delivery) => !isCancelledSiteDelivery(delivery));

/** Pagamento e dinheiro do motoboy: inclui o que foi entregue antes de cancelar (o serviço foi prestado). */
export const courierDeliveries = (deliveries: Delivery[]): Delivery[] => deliveries.filter(countsForCourier);

/**
 * Fechamento AUTOMÁTICO exige pelo menos uma entrega real concluída.
 * Uma rota só com cancelamentos nunca é encerrada silenciosamente.
 */
export const canAutoCloseRoute = (route: Route | undefined, deliveries: Delivery[]): boolean => {
  if (!route || route.status !== 'aberta' || !routeStartedAt(route)) return false;
  const active = activeRouteDeliveries(deliveries);
  return active.length > 0 && active.every((delivery) => delivery.completed === true || isAwaitingRedelivery(delivery));
};
