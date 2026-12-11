import type { Delivery, Route } from '@/types';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
import { deliveryOperationalDateKey, isSyntheticOperationalRoute, routeOperationalDateKey } from '@/lib/operational-time';

/** Competência operacional, não alteração do timestamp comercial original.
 * Uma entrega DFL vinculada pertence à rota real; os demais pedidos à criação.
 * Nunca resolver relação por nome, origem ou rota sintética. */
export function operationalRouteIndex(routes: Route[]): Map<string, Route> {
 return new Map(routes.filter(r=>!isSyntheticOperationalRoute(r.id)).map(r=>[r.id,r]));
}
export function orderOperationalDate(order: Delivery, routes: ReadonlyMap<string, Route>): string {
 const route=isDeliveryFulfillment(order)&&order.route_id?routes.get(order.route_id):undefined;
 if(route){const key=routeOperationalDateKey(route);if(key)return key;}
 return deliveryOperationalDateKey(order);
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

/** Commercial grouping for contextual queries: missing origin is not proof of iFood. */
export const CONTEXT_ORIGINS=['ifood','food99','keeta','site','loja','whatsapp','unknown'] as const;
export type ContextOrigin=typeof CONTEXT_ORIGINS[number];
export const CONTEXT_ORIGIN_LABEL:Record<ContextOrigin,string>={ifood:'iFood',food99:'99Food',keeta:'Keeta',site:'Site',loja:'Loja',whatsapp:'WhatsApp',unknown:'Origem não informada'};
export function contextualCommercialOrigin(order:Pick<Delivery,'origin'|'source_system'|'manual_commercial_channel'>):ContextOrigin{
 if(order.source_system==='dfl_site')return 'site';
 if(order.origin==='loja'&&order.manual_commercial_channel==='whatsapp')return 'whatsapp';
 if(order.origin==='ifood'||order.origin==='food99'||order.origin==='keeta'||order.origin==='loja')return order.origin;
 return 'unknown';
}
export function countContextOrigins(orders:readonly Pick<Delivery,'origin'|'source_system'|'manual_commercial_channel'>[]):Record<ContextOrigin,number>{
 const counts:Record<ContextOrigin,number>={ifood:0,food99:0,keeta:0,site:0,loja:0,whatsapp:0,unknown:0};
 for(const order of orders)counts[contextualCommercialOrigin(order)]++;
 return counts;
}
