import type { Delivery, Route } from '@/types';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
import { dateKey, deliveryDate, isSyntheticOperationalRoute, routeOperationalDateKey } from '@/lib/operational-time';

/** Competência operacional, não alteração do timestamp comercial original.
 * Uma entrega DFL vinculada pertence à rota real; os demais pedidos à criação.
 * Nunca resolver relação por nome, origem ou rota sintética. */
export function operationalRouteIndex(routes: Route[]): Map<string, Route> {
 return new Map(routes.filter(r=>!isSyntheticOperationalRoute(r.id)).map(r=>[r.id,r]));
}
export function orderOperationalDate(order: Delivery, routes: ReadonlyMap<string, Route>): string {
 const route=isDeliveryFulfillment(order)&&order.route_id?routes.get(order.route_id):undefined;
 if(route){const key=routeOperationalDateKey(route);if(key)return key;}
 const created=deliveryDate(order);
 return created?dateKey(created):'';
}
export function orderMatchesDriver(order: Delivery, routes: ReadonlyMap<string, Route>, driverId?: string|null): boolean {
 return !driverId||(isDeliveryFulfillment(order)&&Boolean(order.route_id)&&routes.get(order.route_id)?.motoboy_id===driverId);
}
export function ordersForContext(orders: Delivery[], routes: ReadonlyMap<string, Route>, day: string, driverId?:string|null): Delivery[] {
 const seen=new Set<string>();
 return orders.filter(order=>{
  if(!order.id||seen.has(order.id)||orderOperationalDate(order,routes)!==day||!orderMatchesDriver(order,routes,driverId))return false;
  seen.add(order.id);return true;
 });
}
