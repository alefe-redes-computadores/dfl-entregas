import type { Delivery } from '@/types';

/**
 * R229: documentos que efetivamente precisam ser escritos após uma mudança
 * de sequência. Preserva os metadados históricos das posições não alteradas.
 * Se a operação explicitamente altera travas, compara esse campo também.
 * Não confunde a atualização visual local com confirmação do Firestore.
 */
export function changedRouteOrderDocuments(
  previous: readonly Delivery[],
  normalized: readonly Delivery[],
  metadata?: { order_locked?: boolean; order_smart_route_id?: string },
): Delivery[] {
  const byId = new Map(previous.map((item) => [item.id, item] as const));
  return normalized.filter((candidate) => {
    const original = byId.get(candidate.id);
    if (!original) return true;
    if (original.order_index !== candidate.order_index) return true;
    if (!candidate.completed && metadata?.order_smart_route_id && original.order_smart_route_id !== metadata.order_smart_route_id) return true;
    return metadata?.order_locked !== undefined &&
      original.order_locked !== metadata.order_locked;
  });
}

/** Same numeric/legacy ordering authority as groupDeliveriesByStop. */
export function routeSequenceValue(item:Pick<Delivery,'order_index'|'created_at'|'createdAt'|'updated_at'>):number {
  if(item.order_index!=null&&Number.isFinite(Number(item.order_index)))return Number(item.order_index);
  const stamp=new Date(item.created_at||item.createdAt||item.updated_at||0).getTime();
  return Number.isFinite(stamp)?stamp:Number.MAX_SAFE_INTEGER;
}
export function nextRouteInsertionIndex(bound:number,urgent=false):number {
  const step=Math.max(1,Math.ceil(Math.abs(bound)*Number.EPSILON));
  return urgent?bound-step:bound+step;
}
export function routeHasProtectedOrder(items:readonly Pick<Delivery,'order_locked'|'order_source'|'order_updated_at'|'is_urgent'>[]):boolean {
  return items.some(d=>d.order_locked===true||d.is_urgent===true||(d.order_source==='manual'&&Boolean(d.order_updated_at)));
}
