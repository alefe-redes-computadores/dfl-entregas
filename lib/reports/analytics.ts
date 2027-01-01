import type { ReportDelivery, RouteTimingRow } from './types';
import { reportOrderStatus } from './report-order-status';

/** Leituras agregadas compartilhadas pela tela e pela exportação: uma só conta para as duas. */
export const WEEK = [
  { key: '1', label: 'Seg' }, { key: '2', label: 'Ter' }, { key: '3', label: 'Qua' }, { key: '4', label: 'Qui' },
  { key: '5', label: 'Sex' }, { key: '6', label: 'Sáb' }, { key: '0', label: 'Dom' },
] as const;

export type HeatColumn = { start: number; end: number; label: string };
export type Heatmap = {
  columns: HeatColumn[];
  rows: { key: string; label: string; cells: number[] }[];
  max: number; total: number;
  /** Faixa de horas com mais pedidos; nula quando a amostra não sustenta a leitura. */
  peak: { label: string; count: number } | null;
};

export const PEAK_MINIMUM_SAMPLE = 8;
const soldOrders = (deliveries: readonly ReportDelivery[]) => deliveries.filter(item => reportOrderStatus(item) !== 'Cancelado');
const hourLabel = (hour: number) => `${String(hour % 24).padStart(2, '0')}h`;

export function weekHourHeatmap(deliveries: readonly ReportDelivery[], maxColumns = 7): Heatmap {
  const timed = soldOrders(deliveries).filter(item => item.reportHour != null && item.reportDateKey);
  if (!timed.length) return { columns: [], rows: [], max: 0, total: 0, peak: null };
  const hours = timed.map(item => item.reportHour as number);
  let first = Math.min(...hours), last = Math.max(...hours);
  // Poucas horas viram uma coluna gigante: mostra ao menos seis, em volta do que aconteceu.
  if (last - first < 5) { first = Math.max(0, Math.min(first - 2, 18)); last = Math.max(last, first + 5); }
  const step = Math.max(1, Math.ceil((last - first + 1) / maxColumns));
  const columns: HeatColumn[] = [];
  for (let start = first; start <= last; start += step) columns.push({ start, end: start + step, label: hourLabel(start) });
  const rows = WEEK.map(day => ({ key: day.key, label: day.label, cells: columns.map(() => 0) }));
  for (const item of timed) {
    const weekday = String(new Date(`${item.reportDateKey}T12:00:00Z`).getUTCDay());
    const row = rows.find(entry => entry.key === weekday);
    if (row) row.cells[Math.floor(((item.reportHour as number) - first) / step)] += 1;
  }
  const totals = columns.map((_, index) => rows.reduce((sum, row) => sum + row.cells[index], 0));
  const best = totals.indexOf(Math.max(...totals));
  return {
    columns, rows, total: timed.length,
    max: Math.max(...rows.flatMap(row => row.cells)),
    peak: timed.length >= PEAK_MINIMUM_SAMPLE ? { label: `entre ${hourLabel(columns[best].start)} e ${hourLabel(columns[best].end)}`, count: totals[best] } : null,
  };
}

export type TeamRow = { name: string; deliveries: number; recovered: number; averageRouteMinutes: number | null; timedRoutes: number };

/** Volume, tempo e recuperação por entregador. Não é ranking: rotas e distâncias diferem. */
export function teamPerformance(deliveries: readonly ReportDelivery[], timings: readonly RouteTimingRow[]): TeamRow[] {
  const rows = new Map<string, TeamRow & { minutes: number }>();
  const row = (name: string) => {
    let entry = rows.get(name);
    if (!entry) { entry = { name, deliveries: 0, recovered: 0, averageRouteMinutes: null, timedRoutes: 0, minutes: 0 }; rows.set(name, entry); }
    return entry;
  };
  for (const item of soldOrders(deliveries)) {
    const name = item.route?.motoboy_name?.trim();
    if (!name || item.completed !== true) continue;
    const entry = row(name);
    entry.deliveries += 1;
    if (item.delivery_attempts?.length) entry.recovered += 1;
  }
  for (const timing of timings) {
    const entry = rows.get(timing.motoboyName.trim());
    if (entry) { entry.minutes += timing.durationMinutes; entry.timedRoutes += 1; }
  }
  return [...rows.values()].map(({ minutes, ...entry }) => ({ ...entry, averageRouteMinutes: entry.timedRoutes ? Math.round(minutes / entry.timedRoutes) : null }))
    .sort((a, b) => b.deliveries - a.deliveries || a.name.localeCompare(b.name, 'pt-BR'));
}
