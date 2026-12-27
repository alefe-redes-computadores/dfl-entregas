import { locationOrigin } from '@/lib/operation/resolved-location';
/**
 * OI09–OI11: o que mudou desde a última cópia da rota. Só compara o que o motoboy usa (quem, onde,
 * instrução, cobrança e tentativa). Copiar não comprova que a mensagem chegou.
 */
import type { Delivery, Route } from '@/types';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';

export type SharedStop = { id: string; name: string; address: string; maps_link: string; observation: string; collection: string; attempts: number };
export type SharedRouteSnapshot = { at: string; motoboy_id: string; stops: SharedStop[] };
export type RouteUpdate = { kind: 'added' | 'removed' | 'destination' | 'instructions' | 'collection' | 'retry'; stop: SharedStop };

const text = (value: unknown) => String(value ?? '').trim();
const live = (route: Pick<Route, 'id'>, deliveries: readonly Delivery[]) => deliveries.filter(item => item.route_id === route.id && !isCancelledSiteDelivery(item) && !item.operational_dismissed_at);

export function routeShareSnapshot(route: Pick<Route, 'id' | 'motoboy_id'>, deliveries: readonly Delivery[], describe: (item: Delivery) => { name: string; collection: string }, at: string): SharedRouteSnapshot {
  return {
    at, motoboy_id: text(route.motoboy_id),
    // Retornado à loja segue ligado à rota: não é parada a fazer nem retirada.
    stops: live(route, deliveries).filter(item => !item.completed && !isAwaitingRedelivery(item)).map(item => {
      const { name, collection } = describe(item);
      return { id: item.id, name: text(name), address: text(item.address_string), maps_link: text(item.maps_link), observation: text(item.observation), collection: text(collection), attempts: item.delivery_attempts?.length || 0 };
    }),
  };
}

export function routeUpdates(snapshot: SharedRouteSnapshot | null | undefined, route: Pick<Route, 'id' | 'motoboy_id'>, deliveries: readonly Delivery[], describe: (item: Delivery) => { name: string; collection: string }): RouteUpdate[] {
  // Outro motoboy recebe a rota completa, não uma lista de diferenças.
  if (!snapshot || snapshot.motoboy_id !== text(route.motoboy_id)) return [];
  const now = routeShareSnapshot(route, deliveries, describe, snapshot.at).stops;
  const inRoute = new Set(live(route, deliveries).map(item => item.id));
  const before = new Map(snapshot.stops.map(stop => [stop.id, stop]));
  const updates: RouteUpdate[] = [];
  for (const stop of now) {
    const old = before.get(stop.id);
    if (!old) { updates.push({ kind: 'added', stop }); continue; }
    if (stop.attempts > old.attempts) updates.push({ kind: 'retry', stop });
    if (stop.address !== old.address || stop.maps_link !== old.maps_link) updates.push({ kind: 'destination', stop });
    else if (stop.observation !== old.observation) updates.push({ kind: 'instructions', stop });
    if (stop.collection !== old.collection) updates.push({ kind: 'collection', stop });
  }
  // Concluída continua na rota: não é retirada.
  for (const stop of snapshot.stops) if (!inRoute.has(stop.id)) updates.push({ kind: 'removed', stop });
  return updates;
}

const LABEL: Record<RouteUpdate['kind'], [string, string]> = {
  added: ['➕', 'Nova entrega'], removed: ['➖', 'Retirada da sua rota'], destination: ['📍', 'Novo destino'],
  instructions: ['📝', 'Nova instrução'], collection: ['💰', 'Cobrança atualizada'], retry: ['🔁', 'Nova tentativa'],
};

export function routeUpdatesSummary(updates: readonly RouteUpdate[]): string {
  const counts = new Map<RouteUpdate['kind'], number>();
  updates.forEach(item => counts.set(item.kind, (counts.get(item.kind) || 0) + 1));
  return Array.from(counts, ([kind, total]) => `${total} × ${LABEL[kind][1].toLocaleLowerCase('pt-BR')}`).join(' · ');
}

export function routeUpdatesMessage(route: Pick<Route, 'name' | 'motoboy_name'>, updates: readonly RouteUpdate[]): string {
  const lines = [`🛵 *ATUALIZAÇÃO · ${text(route.name) || 'Rota'}*`, `${text(route.motoboy_name).split(/\s+/)[0] || 'Olá'}, sua rota mudou.`];
  const byStop = new Map<string, RouteUpdate[]>();
  updates.forEach(item => byStop.set(item.stop.id, [...(byStop.get(item.stop.id) || []), item]));
  for (const items of Array.from(byStop.values())) {
    const stop = items[0].stop, kinds = items.map(item => item.kind);
    lines.push('', `${LABEL[kinds[0]][0]} *${stop.name || 'Cliente'} – ${kinds.map(kind => LABEL[kind][1]).join(' · ')}*`);
    if (kinds.includes('removed')) { lines.push('Não é necessário ir até o endereço.'); continue; }
    if (stop.observation) lines.push(stop.observation);
    lines.push(stop.address);
    if (locationOrigin(stop.maps_link) === 'point') lines.push(stop.maps_link);
    if (stop.collection) lines.push(stop.collection);
  }
  lines.push('', 'As demais entregas permanecem iguais.');
  return lines.join('\n');
}
