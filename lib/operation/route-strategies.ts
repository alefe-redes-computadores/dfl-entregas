import { distanceMeters, type LatLngPoint } from '@/lib/maps';
import type { RoadMatrix, RouteStop } from '@/lib/route-intelligence';

/** RT04: o menor percurso não é necessariamente a melhor ordem para quem está esperando.
 * Duas leituras da mesma matriz: (a) menor circuito, ida e volta; (b) entregas mais cedo, pela soma do
 * caminho até cada pedido. Urgentes e posições fixadas não saem do lugar. Sem rede e sem escrita. */
export type StrategyStop = { id: string; fixed: boolean; orders: number };
export type SequenceMetrics = { total: number; arrivals: number[]; meanArrival: number; meanArrivalSeconds: number | null; totalSeconds: number | null; arrivalSeconds: number[] | null };
export type RoutePlan = { shortest: string[]; earliest: string[]; recommended: 'shortest' | 'earliest'; differ: boolean };

/** "Mais cedo" só é recomendada se alonga pouco o percurso e se o caminho que os pedidos deixam de esperar
 * (somado) é maior que o caminho rodado a mais e não é irrelevante. */
export const EARLIEST_MAX_EXTRA_METERS = 1000;
export const EARLIEST_MAX_EXTRA_RATIO = 0.1;
export const EARLIEST_MIN_SAVED_METERS = 300;
export const EARLIEST_MIN_SAVED_SECONDS = 60;
const EXHAUSTIVE_LIMIT = 8;

export function geometricMatrix(origin: LatLngPoint | null, stops: readonly RouteStop[]): RoadMatrix | null {
  if (!origin || !stops.length || stops.some(stop => !stop.point)) return null;
  const points = [origin, ...stops.map(stop => stop.point as LatLngPoint)];
  return { ids: stops.map(stop => stop.delivery.id), distances: points.map(a => points.map(b => (a === b ? 0 : distanceMeters(a, b)))) };
}

export function sequenceMetrics(matrix: RoadMatrix, ids: readonly string[], weights: ReadonlyMap<string, number> = new Map()): SequenceMetrics | null {
  if (ids.length !== matrix.ids.length || new Set(ids).size !== ids.length) return null;
  let previous = 0, total = 0, seconds = 0, weighted = 0, weightedSeconds = 0, weight = 0;
  const arrivals: number[] = [], arrivalSeconds: number[] = [];
  for (const id of ids) {
    const index = matrix.ids.indexOf(id) + 1;
    if (!index) return null;
    total += matrix.distances[previous][index];
    if (matrix.times) seconds += matrix.times[previous][index];
    arrivals.push(total);
    arrivalSeconds.push(seconds);
    const orders = weights.get(id) || 1;
    weighted += total * orders;
    weightedSeconds += seconds * orders;
    weight += orders;
    previous = index;
  }
  total += matrix.distances[previous][0];
  if (matrix.times) seconds += matrix.times[previous][0];
  if (!Number.isFinite(total)) return null;
  return { total, arrivals, meanArrival: weighted / weight, meanArrivalSeconds: matrix.times ? weightedSeconds / weight : null, totalSeconds: matrix.times ? seconds : null, arrivalSeconds: matrix.times ? arrivalSeconds : null };
}

export function planRouteStrategies(matrix: RoadMatrix | null, current: readonly StrategyStop[]): RoutePlan | null {
  if (!matrix || current.length < 2 || current.length !== matrix.ids.length) return null;
  const ids = current.map(stop => stop.id);
  const weights = new Map(current.map(stop => [stop.id, Math.max(1, stop.orders)] as const));
  const base = sequenceMetrics(matrix, ids, weights);
  if (!base) return null;
  const slots = current.flatMap((stop, index) => (stop.fixed ? [] : [index]));
  const movable = slots.map(index => ids[index]);
  const fill = (order: readonly string[]) => { const next = [...ids]; slots.forEach((slot, i) => { next[slot] = order[i]; }); return next; };

  const solve = (score: (metrics: SequenceMetrics) => [number, number]) => {
    let best = ids, bestScore = score(base);
    const consider = (candidate: string[]) => {
      const metrics = sequenceMetrics(matrix, candidate, weights);
      if (!metrics) return false;
      const next = score(metrics);
      // Empate (menos de 1 m) conserva a ordem que já existe.
      if (next[0] < bestScore[0] - 1 || (next[0] < bestScore[0] + 1 && next[1] < bestScore[1] - 1)) { best = candidate; bestScore = next; return true; }
      return false;
    };
    if (movable.length <= EXHAUSTIVE_LIMIT) {
      const walk = (taken: string[], rest: string[]) => {
        if (!rest.length) { consider(fill(taken)); return; }
        rest.forEach((id, i) => walk([...taken, id], [...rest.slice(0, i), ...rest.slice(i + 1)]));
      };
      walk([], movable);
    } else {
      for (let pass = 0; pass < 6; pass++) {
        let changed = false;
        for (let i = 0; i < movable.length; i++) for (let j = 0; j < movable.length; j++) {
          if (i === j) continue;
          const order = slots.map(slot => best[slot]);
          const moved = [...order]; moved.splice(j, 0, moved.splice(i, 1)[0]);
          const swapped = [...order]; [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
          if (consider(fill(moved))) changed = true;
          if (consider(fill(swapped))) changed = true;
        }
        if (!changed) break;
      }
    }
    return best;
  };

  const shortest = solve(metrics => [metrics.total, metrics.meanArrival]);
  // RT03: com tempo viário disponível, "mais cedo" compara minutos; sem ele, o caminho rodado.
  const timed = base.meanArrivalSeconds !== null;
  const earliest = solve(metrics => [timed ? metrics.meanArrivalSeconds! : metrics.meanArrival, metrics.total]);
  const a = sequenceMetrics(matrix, shortest, weights)!, b = sequenceMetrics(matrix, earliest, weights)!;
  const differ = shortest.join() !== earliest.join();
  const extra = b.total - a.total;
  const orders = [...weights.values()].reduce((sum, value) => sum + value, 0);
  const saved = timed ? (a.meanArrivalSeconds! - b.meanArrivalSeconds!) * orders : (a.meanArrival - b.meanArrival) * orders;
  const paysOff = timed ? saved >= EARLIEST_MIN_SAVED_SECONDS && saved >= b.totalSeconds! - a.totalSeconds! : saved >= EARLIEST_MIN_SAVED_METERS && saved >= extra;
  const worthIt = differ && extra <= Math.max(EARLIEST_MAX_EXTRA_METERS, a.total * EARLIEST_MAX_EXTRA_RATIO) && paysOff;
  return { shortest, earliest, recommended: worthIt ? 'earliest' : 'shortest', differ };
}
