/**
 * Desenho "Estoque inteligente": produto que está saindo mais rápido, pelas baixas registradas.
 * Sem quatro semanas de histórico carregado, não há afirmação.
 */
import type { StockMovement, StockProduct } from '@/types';

const WEEK = 7 * 86_400_000;

export interface ConsumptionTrend {
  product: StockProduct;
  /** Saídas das quatro últimas semanas, da mais antiga para a mais recente. */
  weeks: number[];
  growthPercent: number;
  estimatedDemand: number;
  suggested: number;
}

export function fasterConsumption(input: { products: readonly StockProduct[]; movements: readonly StockMovement[]; committed?: ReadonlyMap<string, number>; now?: number }): ConsumptionTrend | null {
  const now = input.now ?? Date.now();
  const start = now - 4 * WEEK;
  if (!input.movements.some(movement => Date.parse(movement.created_at) <= start)) return null;
  const weekly = new Map<string, number[]>();
  for (const movement of input.movements) {
    const at = Date.parse(movement.created_at);
    if (movement.type !== 'saida' || movement.supply_id || !(movement.quantity > 0) || !(at > start && at <= now)) continue;
    const weeks = weekly.get(movement.product_id) || [0, 0, 0, 0];
    weeks[Math.min(3, Math.floor((at - start) / WEEK))] += movement.quantity;
    weekly.set(movement.product_id, weeks);
  }
  const round = (value: number) => Math.round(value * 100) / 100;
  const found = input.products.flatMap(product => {
    const weeks = weekly.get(product.id);
    if (!product.active || !weeks || weeks.filter(Boolean).length < 3) return [];
    const previous = weeks[0] + weeks[1], recent = weeks[2] + weeks[3];
    if (!previous || recent < previous * 1.2) return [];
    const estimatedDemand = round(weeks[3]);
    const suggested = round(estimatedDemand - Math.max(0, product.current_quantity) - Math.max(0, input.committed?.get(product.id) || 0));
    if (suggested <= 0) return [];
    return [{ product, weeks: weeks.map(round), growthPercent: Math.round((recent - previous) / previous * 100), estimatedDemand, suggested }];
  });
  return found.sort((a, b) => b.suggested / b.estimatedDemand - a.suggested / a.estimatedDemand || b.growthPercent - a.growthPercent)[0] || null;
}
