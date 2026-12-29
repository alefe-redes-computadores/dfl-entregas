import type { Delivery } from '@/types';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { normalizeCustomerAddress } from '@/lib/customer-identity';

// L09: mesmo prédio ou condomínio, unidades diferentes. Só quando há rua e número antes da unidade.
const UNIT_PART = /\b(?:ap|apt|apto|apartamento|bloco|bl|torre|casa|sala|andar|fundos|sobrado)\b(?: [a-z]?\d+[a-z]?| [a-z]\b)?/g;
export const buildingKey = (value?: string) => {
  const full = normalizeCustomerAddress(canonicalizeOperationalAddress(value).address);
  const base = full.replace(UNIT_PART, ' ').replace(/\s+/g, ' ').trim();
  return base !== full && /[a-z]{3,}.* \d/.test(base) ? base : '';
};

type Stop = { key: string; deliveries: Delivery[]; pending: Delivery[] };
export type VisitSuggestion = { ids: string[]; groupId: string; stops: number };

const visitOf = (stop: Stop) => stop.deliveries.find(d => d.visit_group_id)?.visit_group_id || '';
const buildingOf = (stop: Stop) => stop.pending.map(d => buildingKey(d.address_string)).find(Boolean) || '';

/** Paradas pendentes do mesmo prédio ainda separadas. Não junta sozinho. */
export function visitSuggestions(stops: readonly Stop[]): VisitSuggestion[] {
  const buildings = new Map<string, Stop[]>();
  for (const stop of stops) {
    const key = stop.pending.length ? buildingOf(stop) : '';
    if (key) buildings.set(key, [...(buildings.get(key) || []), stop]);
  }
  return [...buildings.values()].flatMap(found => {
    if (found.length < 2) return [];
    const visits = new Set(found.map(visitOf));
    if (visits.size === 1 && !visits.has('')) return [];
    const deliveries = found.flatMap(stop => stop.pending);
    return [{ ids: deliveries.map(d => d.id), groupId: found.map(visitOf).find(Boolean) || `visit-${deliveries.map(d => d.id).sort()[0]}`, stops: found.length }];
  });
}

/** Mantém juntas, na ordem em que a primeira aparece, as paradas da mesma visita. Desfazer devolve a ordem salva. */
export function keepVisitsTogether<T extends Stop & { locked?: boolean }>(stops: T[]): T[] {
  const placed = new Set<T>();
  return stops.flatMap(stop => {
    if (placed.has(stop)) return [];
    const visit = visitOf(stop);
    const together = visit ? stops.filter(other => !placed.has(other) && (other === stop || (!other.locked && visitOf(other) === visit))) : [stop];
    together.forEach(item => placed.add(item));
    return together;
  });
}
