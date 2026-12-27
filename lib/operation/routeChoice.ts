/** E12: o que a escolha de rota mostra. Só fatos dos registros: sem distância, sem região presumida. */
import type { Delivery, Route } from '@/types';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { neighborhoodForReport } from '@/lib/operation/neighborhood-intelligence';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { routeStartedAt } from '@/lib/operational-time';

export type RouteChoice = { id: string; name: string; motoboy: string; started: boolean; destinations: string[]; area?: string; note?: string; insertion?: { line: string; best: boolean } };

export const addressArea = (address?: string | null): string =>
  (address && neighborhoodForReport(canonicalizeOperationalAddress(address).neighborhood)) || '';

/** Bairros das entregas já vinculadas, do mais frequente ao menos; vazio quando nenhum endereço informa. */
export function routeAreaLabel(stops: readonly Pick<Delivery, 'address_string'>[]): string {
  const counts = new Map<string, number>();
  for (const stop of stops) { const area = addressArea(stop.address_string); if (area) counts.set(area, (counts.get(area) || 0) + 1); }
  const names = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).map(([name]) => name);
  return names.length > 2 ? `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}` : names.join(', ');
}

export function routeChoice(route: Route, deliveries: readonly Delivery[]): RouteChoice {
  const stops = deliveries.filter(item => item.route_id === route.id && !isCancelledSiteDelivery(item));
  return { id: route.id, name: route.name, motoboy: route.motoboy_name || 'Sem motoboy', started: Boolean(routeStartedAt(route)),
    area: routeAreaLabel(stops), destinations: stops.map(item => [item.customer_name, item.address_string].filter(Boolean).join(' · ') || 'Destino sem descrição') };
}
