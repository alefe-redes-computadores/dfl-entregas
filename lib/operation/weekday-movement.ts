/** Desenho 01: horários que costumam ter mais pedidos neste dia da semana. Só com amostra suficiente. */
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import type { Delivery } from '@/types';

export const MIN_WEEKDAYS = 4;
export const MIN_ORDERS = 20;

const clock = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
const local = (at: number) => {
  const part = Object.fromEntries(clock.formatToParts(at).map(item => [item.type, item.value]));
  return { date: `${part.year}-${part.month}-${part.day}`, hour: Number(part.hour) };
};
const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

export interface WeekdayMovement { weekday: number; days: number; orders: number; peakHour: number; hours: { hour: number; count: number }[]; since: string }

export function weekdayMovement(deliveries: readonly Delivery[], now: number, lookbackDays = 84): WeekdayMovement | null {
  const today = local(now).date, weekday = weekdayOf(today), from = now - lookbackDays * 86_400_000;
  const counts = new Map<number, number>(), days = new Set<string>();
  let orders = 0, since = today;
  for (const item of deliveries) {
    const at = Date.parse(item.created_at || item.createdAt || '');
    if (!Number.isFinite(at) || at < from || at > now || item.exclude_from_reports || isCancelledSiteDelivery(item)) continue;
    const { date, hour } = local(at);
    if (date === today || weekdayOf(date) !== weekday) continue;
    counts.set(hour, (counts.get(hour) || 0) + 1);
    days.add(date); orders += 1;
    if (date < since) since = date;
  }
  if (days.size < MIN_WEEKDAYS || orders < MIN_ORDERS) return null;
  const peakHour = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  // Janela curta em torno do pico, sem horas inventadas fora do que foi registrado.
  const recorded = [...counts.keys()].sort((a, b) => a - b);
  const first = Math.max(recorded[0], peakHour - 3), last = Math.min(recorded[recorded.length - 1], first + 5);
  const hours = Array.from({ length: last - first + 1 }, (_, i) => ({ hour: first + i, count: counts.get(first + i) || 0 }));
  return { weekday, days: days.size, orders, peakHour, hours, since };
}
