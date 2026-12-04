/** Only sorts labels in rendered settlement reports. Never mutates the accounting input. */
const routeCollator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
export function settlementRouteOrder<T extends { label: string }>(routes: readonly T[]): T[] {
  return [...routes].sort((a, b) => routeCollator.compare(a.label, b.label));
}

/** Ordenação exclusivamente de apresentação. Uma parada multipedido tem a
 * hora da última baixa, pois só então foi concluída fisicamente.
 * Sem todos os horários válidos, conserva a ordem de cadastro do grupo.
 */
export function settlementStopsByRoute<R extends {routeId:string;label:string}, S extends {deliveries:readonly {route_id:string;completed_at?:string|null;order_index?:number}[] }>(routes:readonly R[],stops:readonly S[]){
  const time=(stop:S)=>{const values=stop.deliveries.map(d=>Date.parse(d.completed_at||''));return values.length&&values.every(Number.isFinite)?Math.max(...values):null;};
  const index=(stop:S)=>Math.min(...stop.deliveries.map(d=>typeof d.order_index==='number'&&Number.isFinite(d.order_index)?d.order_index:Number.MAX_SAFE_INTEGER));
  return settlementRouteOrder(routes).map(route=>{
    const members=stops.filter(stop=>stop.deliveries.some(d=>d.route_id===route.routeId));
    const chronological=members.length>0&&members.every(stop=>time(stop)!==null);
    const ordered=[...members].sort((a,b)=>chronological?(time(a)!-time(b)!||index(a)-index(b)):index(a)-index(b));
    return {route,stops:ordered,chronological};
  });
}
