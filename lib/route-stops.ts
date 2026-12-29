// lib/route-stops.ts
import type { Delivery } from '@/types';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { normalizeCustomerAddress } from '@/lib/customer-identity';
import { keepVisitsTogether } from '@/lib/operation/visit-group';

const normalizeStopAddress = (value?: string) =>
  normalizeCustomerAddress(
    canonicalizeOperationalAddress(value).address,
  );

/**
 * Uma parada é física, não comercial.
 *
 * `stop_group_id` continua sendo persistido para fluxos multi-pedido, mas o
 * endereço canônico é a identidade operacional primária. Assim, dois pedidos
 * cadastrados separadamente para o mesmo endereço e na mesma rota não viram
 * duas paradas para o motoboy.
 */
export const deliveryStopKey = (delivery: Delivery) => {
  const address = normalizeStopAddress(delivery.address_string);
  if (delivery.route_id && address) {
    return `address:${delivery.route_id}:${address}`;
  }

  return delivery.stop_group_id?.trim() || delivery.id;
};

const fallbackOrder = (delivery: Delivery) => {
  const value = new Date(
    delivery.created_at ||
      delivery.createdAt ||
      delivery.updated_at ||
      0,
  ).getTime();

  return Number.isFinite(value)
    ? value
    : Number.MAX_SAFE_INTEGER;
};

// Valores legados do Site podem chegar como string ou índice não finito.
// Todos os canais precisam participar da mesma sequência numérica.
const orderValue = (delivery: Delivery) => {
  const raw = delivery.order_index;
  if (raw !== undefined && raw !== null) {
    const numeric = Number(raw);
    if (Number.isFinite(numeric)) return numeric;
  }
  return fallbackOrder(delivery);
};

export type DeliveryStopGroup = {
  key: string;
  deliveries: Delivery[];
  representative: Delivery;
  pending: Delivery[];
  completed: Delivery[];
  urgent: boolean;
  locked: boolean;
};

export function groupDeliveriesByStop(
  deliveries: Delivery[],
): DeliveryStopGroup[] {
  // A mesma identidade persistida pode aparecer em mais de uma projeção.
  // A parada deve contar pedidos distintos, nunca instâncias do mesmo documento.
  const unique = new Map<string, Delivery>();
  for (const item of deliveries) {
    const previous = unique.get(item.id);
    if (!previous || fallbackOrder(item) >= fallbackOrder(previous)) unique.set(item.id, item);
  }
  const sorted = [...unique.values()].filter((item) => !isCancelledSiteDelivery(item)).sort((a, b) => {
    // Firestore e integrações antigas podem representar uma entrega pendente
    // tanto com completed=false quanto sem o campo. Comparar false com
    // undefined diretamente viola a antissimetria do Array.sort e separava,
    // na prática, pedidos locais e pedidos do Site em blocos diferentes.
    const aCompleted = a.completed === true;
    const bCompleted = b.completed === true;
    if (aCompleted !== bCompleted) {
      return aCompleted ? 1 : -1;
    }

    const diff = orderValue(a) - orderValue(b);
    if (diff !== 0) return diff;

    return a.id.localeCompare(b.id);
  });

  const groups = new Map<string, DeliveryStopGroup>();

  for (const delivery of sorted) {
    const key = deliveryStopKey(delivery);
    const current = groups.get(key);

    if (current) {
      current.deliveries.push(delivery);
      if (delivery.completed) current.completed.push(delivery);
      else current.pending.push(delivery);
      current.urgent ||= delivery.is_urgent === true;
      current.locked ||= delivery.order_locked === true;
      continue;
    }

    groups.set(key, {
      key,
      deliveries: [delivery],
      representative: delivery,
      pending: delivery.completed ? [] : [delivery],
      completed: delivery.completed ? [delivery] : [],
      urgent: delivery.is_urgent === true,
      locked: delivery.order_locked === true,
    });
  }

  // `order_index` é a autoridade final da sequência. Uma entrega urgente já
  // entra no topo pelo índice automático definido no store; depois disso, uma
  // decisão manual precisa continuar valendo. Repartir os grupos novamente
  // entre urgente/normal aqui fazia a UI desfazer a ordem recém-salva.
  // Uma parada totalmente concluída vai abaixo das pendentes, mesmo que
  // antes fosse urgente e estivesse fixada. Nunca mexer na ordem relativa
  // das paradas que ainda possuem pelo menos um pedido pendente.
  const orderedGroups = [...groups.values()];
  const activeStops = orderedGroups.filter((group) => group.pending.length > 0);
  const finishedStops = orderedGroups.filter((group) => group.pending.length === 0);
  // Mesmo uma parada urgente/fixada termina no historico quando TODOS
  // os pedidos estao concluidos. A ordem ativa e preservada sem novo sort.
  return [...keepVisitsTogether(activeStops), ...finishedStops];
}

/**
 * Preserva o índice das paradas fixadas na sequência real. Reordenação manual,
 * organizador e desfazer compartilham este contrato. Uma parada multipedido é
 * atômica, ainda que apenas uma de suas entregas esteja fixada.
 */
export function keepPinnedStopPositions(pending: Delivery[], wantedIds: string[]): string[] {
  const original = groupDeliveriesByStop(pending);
  if (!original.some((group) => group.locked)) return wantedIds;
  const byId = new Map(pending.map((delivery) => [delivery.id, delivery] as const));
  const keyToGroup = new Map(original.map((group) => [group.key, group] as const));
  const visited = new Set<string>();
  const requestedFree: typeof original = [];
  for (const id of wantedIds) {
    const delivery = byId.get(id);
    if (!delivery) continue;
    const key = deliveryStopKey(delivery);
    if (visited.has(key)) continue;
    visited.add(key);
    const group = keyToGroup.get(key);
    if (group && !group.locked) requestedFree.push(group);
  }
  for (const group of original) {
    if (!group.locked && !visited.has(group.key)) requestedFree.push(group);
  }
  let cursor = 0;
  return original.flatMap((group) =>
    (group.locked ? group : requestedFree[cursor++] || group)
      .deliveries.map((delivery) => delivery.id),
  );
}

export function expandStopOrder(
  orderedIds: string[],
  deliveries: Delivery[],
): string[] {
  const byId = new Map(
    deliveries.map((delivery) => [delivery.id, delivery] as const),
  );

  const groups = groupDeliveriesByStop(deliveries);
  const byKey = new Map(
    groups.map((group) => [group.key, group] as const),
  );

  const seen = new Set<string>();
  const keys: string[] = [];

  for (const id of orderedIds) {
    const delivery = byId.get(id);
    if (!delivery) continue;

    const key = deliveryStopKey(delivery);
    if (seen.has(key)) continue;

    seen.add(key);
    keys.push(key);
  }

  for (const group of groups) {
    if (seen.has(group.key)) continue;
    seen.add(group.key);
    keys.push(group.key);
  }

  return keys.flatMap(
    (key) =>
      byKey.get(key)?.deliveries.map((delivery) => delivery.id) || [],
  );
}

/**
 * Reordena paradas físicas, nunca pedidos isolados de uma mesma parada.
 *
 * `targetIndex` sempre representa a posição visual entre paradas. A função é
 * pura para que setas, gesto, urgência e otimizador compartilhem exatamente o
 * mesmo contrato e possam ser testados sem Firestore.
 */
export function moveStopToIndex(
  deliveries: Delivery[],
  deliveryId: string,
  targetIndex: number,
): string[] {
  const groups = groupDeliveriesByStop(deliveries.filter((item) => !item.completed));
  const selected = deliveries.find((item) => item.id === deliveryId);
  if (!selected || groups.length < 2) {
    return groups.flatMap((group) => group.deliveries.map((item) => item.id));
  }

  const currentIndex = groups.findIndex(
    (group) => group.key === deliveryStopKey(selected),
  );
  if (currentIndex < 0) {
    return groups.flatMap((group) => group.deliveries.map((item) => item.id));
  }

  const boundedTarget = Math.max(0, Math.min(targetIndex, groups.length - 1));
  if (boundedTarget === currentIndex) {
    return groups.flatMap((group) => group.deliveries.map((item) => item.id));
  }

  const [moved] = groups.splice(currentIndex, 1);
  groups.splice(boundedTarget, 0, moved);
  return groups.flatMap((group) => group.deliveries.map((item) => item.id));
}

export function stopDeliveryIds(deliveries: Delivery[], deliveryId: string) {
  const selected = deliveries.find((item) => item.id === deliveryId);
  if (!selected) return [];
  const key = deliveryStopKey(selected);
  return deliveries
    .filter((item) => deliveryStopKey(item) === key)
    .map((item) => item.id);
}

export function stopNumberMap(deliveries: Delivery[]) {
  return new Map(
    groupDeliveriesByStop(deliveries).map(
      (group, index) => [group.key, index + 1] as const,
    ),
  );
}
