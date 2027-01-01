/**
 * R85 — linha do tempo relacional de cliente somente-leitura.
 * Nunca transforma a associação de uma rota em prova de saída de cada entrega.
 * Evita tempos de updated_at, forecast, horários do aplicativo e estados inferidos.
 */
import type { Delivery, Route } from '@/types';

export type CustomerHistoryEvent = Readonly<{
  id: string;
  label: string;
  at: string;
  origin: 'site' | 'entregas' | 'rota';
}>;

const stamp = (value: unknown): string | null => {
  if (typeof value !== 'string' || !/T\d{2}:\d{2}/.test(value) ||
      !/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return null;
  const at = Date.parse(value);
  return Number.isFinite(at) ? new Date(at).toISOString() : null;
};

const statusName = (status: unknown): string | null => {
  const normalized = String(status || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s_-]+/g, ' ').trim();
  if (!normalized) return null;
  if (/cancel|rejeitad/.test(normalized)) return 'Pedido cancelado';
  if (/^(?:pendente|recebido|novo|cadastrado)$/.test(normalized)) return 'Pedido recebido';
  if (/aceit|confirmad/.test(normalized)) return 'Pedido aceito';
  if (/produc|prepar/.test(normalized)) return 'Preparo iniciado';
  if (/pront/.test(normalized)) return 'Pedido pronto';
  if (/finaliz|concluid|entregue|retirad/.test(normalized)) return 'Conclusão comercial';
  return null;
};

export function customerOrderTimeline360(delivery: Delivery, route?: Route): CustomerHistoryEvent[] {
  const events: CustomerHistoryEvent[] = [];
  const seen = new Set<string>();
  const add = (label: string, value: unknown, origin: CustomerHistoryEvent['origin'], id: string) => {
    const at = stamp(value);
    if (!at) return;
    const key = `${label}|${at}`;
    if (seen.has(key)) return;
    seen.add(key);
    events.push({id, label, at, origin});
  };
  add('Pedido registrado', delivery.created_at || delivery.createdAt, 'entregas', 'created');
  if (delivery.source_system === 'dfl_site') {
    for (const row of delivery.site_order_timeline || []) {
      const label = statusName(row.status);
      if (label) add(label, row.occurred_at, 'site', `site:${row.event_id}`);
    }
    if (!(delivery.site_order_timeline || []).length) {
      const label = statusName(delivery.site_order_status);
      if (label) add(label, delivery.site_order_status_updated_at, 'site', 'site:current');
    }
  }
  add('Preparo registrado', delivery.preparation_started_at, 'entregas', 'local:prep');
  add('Pedido pronto confirmado', delivery.preparation_ready_at, 'entregas', 'local:ready');
  add('Retirada pronta', delivery.pickup_ready_at, 'entregas', 'local:pickup');
  // Pedido sem rota não tem eventos de rota: undefined === undefined não é vínculo.
  if (route && route.id === delivery.route_id) {
    const routeStarted = stamp(route.started_at || route.departure_time);
    const orderCreated = stamp(delivery.created_at || delivery.createdAt);
    // Rota criada e iniciada antes da inclusão do pedido NÃO prova saída deste pedido.
    if (routeStarted && (!orderCreated || routeStarted >= orderCreated)) {
      add('Rota iniciada (vínculo atual)', routeStarted, 'rota', 'route:started');
    }
  }
  if (delivery.completed === true) add('Entrega concluída', delivery.completed_at, 'entregas', 'completed');
  return events.sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id)).slice(-30);
}
