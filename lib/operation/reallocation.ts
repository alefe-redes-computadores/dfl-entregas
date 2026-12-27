/**
 * OI12: realocar uma entrega para outra rota. Só oferece destinos que a loja aceitaria; a gravação
 * continua sendo de `updateDelivery`, que é a autoridade das travas de rota.
 */
import type { Delivery, Route } from '@/types';
import { deliveryOperationalDateKey, routeOperationalDateKey } from '@/lib/operational-time';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';

export function reallocationTargets(delivery: Delivery | null | undefined, routes: readonly Route[]): Route[] {
  if (!delivery?.route_id || delivery.completed || isCancelledSiteDelivery(delivery) || isAwaitingRedelivery(delivery)) return [];
  const day = deliveryOperationalDateKey(delivery);
  if (!day) return [];
  return routes.filter(route => route.id !== delivery.route_id && route.status === 'aberta' && routeOperationalDateKey(route) === day);
}
