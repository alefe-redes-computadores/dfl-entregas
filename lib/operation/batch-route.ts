import type { Delivery, Route } from '@/types';
import { isDeliveryFulfillment, getFulfillmentMode } from '@/lib/delivery-mode';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isSyntheticOperationalRoute, routeOperationalDateKey, routeStartedAt } from '@/lib/operational-time';
import { orderOperationalDate } from '@/lib/operation/contextual-orders';

/** DS49: só entra no lote o pedido em que a ação vale para todos: entrega própria, sem rota, do dia e ainda aberta. */
export const batchRoutable = (delivery: Delivery, day: string, routes: ReadonlyMap<string, Route>) =>
  isDeliveryFulfillment(delivery) && getFulfillmentMode(delivery) === 'delivery' &&
  delivery.completed !== true && !isCancelledSiteDelivery(delivery) && !delivery.route_id &&
  !delivery.return_to_store && !delivery.redelivery_closure && !delivery.operational_dismissed_at &&
  orderOperationalDate(delivery, routes) === day;

/** Destino do lote: rota aberta do mesmo dia que ainda não saiu. Rota na rua continua pelo pedido, um a um. */
export const batchTargets = (routes: readonly Route[], day: string) => routes.filter(route =>
  route.status === 'aberta' && !isSyntheticOperationalRoute(route) && !routeStartedAt(route) &&
  routeOperationalDateKey(route) === day);
