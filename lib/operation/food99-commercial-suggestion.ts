/** Tentative commercial 99Food number based on an observed, registered order.
 * A new observed range can establish a new anchor; never extrapolate into an
 * unobserved range, reuse a reserved number, fill automatically or save.
 */
import type { Delivery } from '@/types';
import { firstValidTimestamp } from '@/lib/reports/time';
import {deliveryOperationalDateKey} from '@/lib/operational-time';

export function food99CommercialSuggestion(
  deliveries: readonly Pick<Delivery,'id'|'origin'|'order_id'|'created_at'|'createdAt'|'developer_test'|'exclude_from_reports'|'operational_dismissed_at'|'operational_shift_date'|'operational_shift_opened_at'|'source_system'>[],
  day: string,
): {code:string;anchor:string;anchorId:string;recent: {id:string;code:string}[]} | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const orders = deliveries.flatMap(order => {
    if (order.origin !== 'food99' || order.source_system==='dfl_site' || order.developer_test || order.exclude_from_reports || !/^\d{6}$/.test(order.order_id || '')) return [];
    const at = firstValidTimestamp(order.created_at, order.createdAt);
    return at && deliveryOperationalDateKey(order) === day
      ? [{id: order.id, code: order.order_id!, at: at.getTime(), dismissed: Boolean(order.operational_dismissed_at)}] : [];
  }).sort((a,b)=>a.at-b.at || a.id.localeCompare(b.id));
  // A withdrawn order is not an anchor, but its registered number is reserved.
  const reserved = new Set(orders.map(order=>order.code));
  if (reserved.size !== orders.length) return null;
  const eligible = orders.filter(order=>!order.dismissed);
  if (!eligible.length) return null;
  const last = eligible[eligible.length-1], previous = eligible[eligible.length-2];
  if (previous && last.at === previous.at) return null;
  // Preserve the existing divergence guard within an observed range. A
  // different leading digit is new evidence, not a claimed platform rule.
  if (previous && last.code[0] === previous.code[0] && Number(last.code) !== Number(previous.code) + 1) return null;
  const number = Number(last.code) + 1;
  if (number > 999999) return null;
  const next = String(number).padStart(6,'0');
  if (next[0] !== last.code[0] || reserved.has(next)) return null;
  return {code:next,anchor:last.code,anchorId:last.id,recent:eligible.slice(-3).map(({id,code})=>({id,code}))};
}

export function suggestFood99CommercialCode(
  deliveries: Parameters<typeof food99CommercialSuggestion>[0],
  day: string,
): string | null {
  return food99CommercialSuggestion(deliveries,day)?.code??null;
}

