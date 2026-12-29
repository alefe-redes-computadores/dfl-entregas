import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { deliveryFeeSummary, type FeeSummary } from '@/lib/operation/delivery-fee';
import type { Delivery, Motoboy, Route } from '@/types';
import { distanceMeters, type LatLngPoint } from '@/lib/maps';
import { deliveryStopKey, groupDeliveriesByStop } from '@/lib/route-stops';
import { calculateMotoboyFee } from '@/lib/motoboy-analytics';
import { routeStartedAt } from '@/lib/operational-time';

/**
 * L05 e L18: custo de encaixar um pedido numa rota e custo logístico da rota.
 * Só lê o que já está em memória. A distância é geométrica (linha reta), nunca
 * quilometragem rodoviária, e sem coordenada confiável nada é calculado.
 */
type Located = (delivery: Delivery) => LatLngPoint | null;

/** Diferença menor que esta não orienta escolha nenhuma. */
export const IRRELEVANT_METERS = 300;

export type RouteInsertion = { routeId: string; line: string; best: boolean };

const km = (meters: number) => (meters / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const stopLabel = (delivery: Delivery) =>
  delivery.order_id?.trim() ? `#${delivery.order_id.trim().replace(/^#/, '')}` : delivery.customer_name?.trim() || 'a parada anterior';

export function routeInsertions(input: {
  origin: LatLngPoint | null;
  destination: { point: LatLngPoint | null; address: string };
  routes: readonly Route[];
  deliveries: readonly Delivery[];
  pointOf: Located;
  /** Pedido em edição: não conta como parada já existente. */
  ignoreDeliveryId?: string;
}): Map<string, RouteInsertion> {
  const result = new Map<string, RouteInsertion>();
  const { origin, destination } = input;
  if (!origin || !destination.point) return result;
  const computed: { routeId: string; extra: number; detail: string; started: boolean }[] = [];
  for (const route of input.routes) {
    const stops = groupDeliveriesByStop(input.deliveries.filter(d => d.route_id === route.id && d.id !== input.ignoreDeliveryId));
    const pending = stops.filter(stop => stop.pending.length > 0);
    const points = pending.map(stop => input.pointOf(stop.representative));
    if (points.some(point => !point)) continue;
    // Rota na rua: o pedido ainda está na loja, então ele só entra depois de o motoboy voltar.
    if (routeStartedAt(route)) {
      computed.push({ routeId: route.id, started: true, extra: 2 * distanceMeters(origin, destination.point), detail: 'já saiu · o motoboy precisa voltar à loja para levar' });
      continue;
    }
    const key = deliveryStopKey({ id: '', route_id: route.id, address_string: destination.address } as Delivery);
    if (pending.some(stop => stop.key === key)) {
      computed.push({ routeId: route.id, started: false, extra: 0, detail: 'mesmo endereço de uma parada · sem parada nova' });
      continue;
    }
    const path = [origin, ...(points as LatLngPoint[]), origin];
    let extra = Infinity, after = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const added = distanceMeters(path[i], destination.point) + distanceMeters(destination.point, path[i + 1]) - distanceMeters(path[i], path[i + 1]);
      if (added < extra) { extra = added; after = i; }
    }
    computed.push({
      routeId: route.id, started: false, extra: Math.max(0, extra),
      detail: `+1 parada · ${after === 0 ? 'entra no começo' : `entra após ${stopLabel(pending[after - 1].representative)}`}`,
    });
  }
  // Uma só rota comparável, ou diferença irrelevante: silêncio.
  if (computed.length < 2) return result;
  computed.sort((a, b) => a.extra - b.extra);
  if (computed[computed.length - 1].extra - computed[0].extra < IRRELEVANT_METERS) return result;
  // Só se recomenda rota que ainda está na loja, e quando ela é claramente melhor que as demais.
  const waiting = computed.filter(row => !row.started);
  const best = waiting.length && computed.every(row => row === waiting[0] || row.extra - waiting[0].extra >= IRRELEVANT_METERS) ? waiting[0].routeId : null;
  computed.forEach(row => result.set(row.routeId, { routeId: row.routeId, best: row.routeId === best, line: `+${km(row.extra)} km em linha reta · ${row.detail}` }));
  return result;
}

export type RouteCost = {
  /** Remuneração atribuível a esta rota; `null` quando a regra é por dia. */
  pay: number | null;
  payNote: string;
  meters: number | null;
  /** Só existe com o valor por km declarado pelo dono e a distância completa. */
  displacement: number | null;
  total: number | null;
  perStop: number | null;
};

export function routeCost(input: {
  origin: LatLngPoint | null;
  deliveries: readonly Delivery[];
  driver?: Pick<Motoboy, 'type' | 'payment_rule'> | null;
  costPerKm?: number | null;
  pointOf: Located;
}): RouteCost | null {
  const stops = groupDeliveriesByStop([...input.deliveries]);
  if (!stops.length) return null;
  const points = stops.map(stop => input.pointOf(stop.representative));
  let meters: number | null = null;
  if (input.origin && points.every(Boolean)) {
    const path = [input.origin, ...(points as LatLngPoint[]), input.origin];
    meters = path.slice(1).reduce((sum, point, i) => sum + distanceMeters(path[i], point), 0);
  }
  const rule = input.driver?.payment_rule;
  const perDelivery = rule?.type === 'per_delivery';
  const pay = perDelivery ? calculateMotoboyFee(rule, stops.length).amount : null;
  const payNote = !rule ? 'regra de pagamento não configurada'
    : perDelivery ? calculateMotoboyFee(rule, stops.length).description
    : 'pagamento por dia, não rateado por rota';
  const rate = typeof input.costPerKm === 'number' && Number.isFinite(input.costPerKm) && input.costPerKm > 0 ? input.costPerKm : null;
  const displacement = rate !== null && meters !== null ? Math.round(rate * meters / 10) / 100 : null;
  const total = pay !== null && displacement !== null ? Math.round((pay + displacement) * 100) / 100 : null;
  if (pay === null && meters === null) return null;
  return { pay, payNote, meters, displacement, total, perStop: total !== null ? Math.round(total * 100 / stops.length) / 100 : null };
}

/** Receita logística informada × custo estimado. O resultado só aparece com taxa de todos os pedidos e custo completo. */
export function routeLogisticBalance(deliveries: readonly Delivery[], cost: Pick<RouteCost, 'total'> | null): { fees: FeeSummary; result: number | null } {
  const fees = deliveryFeeSummary(deliveries.filter(delivery => !isCancelledSiteDelivery(delivery)));
  const complete = fees.orders > 0 && fees.known === fees.orders && cost?.total != null;
  return { fees, result: complete ? Math.round((fees.total - cost!.total!) * 100) / 100 : null };
}

/** L17: nas paradas concluídas com taxa informada, a taxa cobriu a remuneração por entrega? Uma parada é paga uma vez. */
export function feeCoverageFact(input: { deliveries: readonly Delivery[]; routes: readonly Route[]; motoboys: readonly Motoboy[] }): string | null {
  const ruleOfRoute = new Map(input.routes.map(route => [route.id, input.motoboys.find(driver => driver.id === route.motoboy_id)?.payment_rule]));
  const done = input.deliveries.filter(delivery => delivery.completed && !isCancelledSiteDelivery(delivery) && deliveryFeeSummary([delivery]).orders === 1);
  let compared = 0, short = 0, free = 0, missingCents = 0, unknown = 0;
  for (const stop of groupDeliveriesByStop([...done])) {
    const rule = ruleOfRoute.get(stop.representative.route_id);
    if (rule?.type !== 'per_delivery') continue;
    const fees = deliveryFeeSummary(stop.deliveries);
    if (fees.known < fees.orders) { unknown += 1; continue; }
    compared += 1;
    const gap = Math.round((calculateMotoboyFee(rule, 1).amount - fees.total) * 100);
    if (gap <= 0) continue;
    short += 1; missingCents += gap;
    if (fees.total === 0) free += 1;
  }
  if (compared < 3 || !short) return null;
  const missing = (missingCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return `A taxa de entrega não pagou o motoboy em ${short} de ${compared} paradas: a loja completou ${missing}${free ? ` (${free} com entrega grátis)` : ''}.${unknown ? ` Sem taxa anotada, ${unknown} ${unknown === 1 ? 'parada ficou' : 'paradas ficaram'} fora da conta.` : ''}`;
}
