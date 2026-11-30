/** Suggest only a commercial 99Food order identifier, never a security code.
 * One observed order permits a tentative next number; later records must agree
 * with the consecutive pattern. No automatic filling, saving or external calls.
 */
import type { Delivery } from '@/types';
import { firstValidTimestamp, saoPauloDateKey } from '@/lib/reports/time';

export function suggestFood99CommercialCode(
  deliveries: readonly Pick<Delivery,'id'|'origin'|'order_id'|'created_at'|'createdAt'|'developer_test'|'exclude_from_reports'>[],
  day: string,
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const orders = deliveries.flatMap(order => {
    if (order.origin !== 'food99' || order.developer_test || order.exclude_from_reports || !/^\d{6}$/.test(order.order_id || '')) return [];
    const at = firstValidTimestamp(order.created_at, order.createdAt);
    return at && saoPauloDateKey(at) === day ? [{id: order.id, code: Number(order.order_id), at: at.getTime()}] : [];
  }).sort((a,b)=>a.at-b.at || a.id.localeCompare(b.id));
  if (!orders.length || new Set(orders.map(order=>order.code)).size !== orders.length) return null;
  const last = orders[orders.length-1], previous = orders[orders.length-2];
  if (previous && (last.at === previous.at || last.code !== previous.code + 1)) return null;
  const next = last.code + 1;
  if (next > 999999 || orders.some(order=>order.code===next)) return null;
  return String(next).padStart(6,'0');
}
