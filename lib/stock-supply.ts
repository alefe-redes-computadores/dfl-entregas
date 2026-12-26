// lib/stock-supply.ts
import type { StockSupply, StockSupplyStatus, StockSupplyUnit } from '@/types';

export const SUPPLY_STATUS_LABELS: Record<StockSupplyStatus, string> = {
  solicitado: 'Solicitado',
  em_compra: 'Em compra',
  recebido: 'Recebido',
  conferido: 'Conferido',
};

/** Registro antigo ou externo pode trazer um estado fora da lista; a tela nunca mostra vazio nem "undefined". */
export const supplyStatusLabel = (status: string | null | undefined): string =>
  SUPPLY_STATUS_LABELS[status as StockSupplyStatus] || 'Situação não informada';

export const SUPPLY_UNIT_LABELS: Record<StockSupplyUnit, string> = {
  un: 'Unidade', kg: 'Quilo', g: 'Grama', l: 'Litro', ml: 'Mililitro',
  cx: 'Caixa', pct: 'Pacote', fardo: 'Fardo',
};

export const supplyDate = (item: Pick<StockSupply, 'occurred_at' | 'created_at'>) => {
  const date = new Date(item.occurred_at || item.created_at);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
};

export const supplyTotal = (item: Pick<StockSupply, 'items' | 'total_amount'>) => {
  const itemTotal = item.items.reduce((sum, current) => sum + (current.total_price || 0), 0);
  return Number((item.total_amount || itemTotal).toFixed(2));
};

export const money = (value = 0) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function buildStockSupplyMetrics(items: StockSupply[]) {
  return {
    count: items.length,
    totalAmount: Number(items.reduce((sum, item) => sum + supplyTotal(item), 0).toFixed(2)),
    itemCount: items.reduce((sum, item) => sum + item.items.length, 0),
    pendingCount: items.filter((item) => item.status === 'solicitado' || item.status === 'em_compra').length,
    uncheckedCount: items.filter((item) => item.status === 'recebido').length,
  };
}

/** Read-only preview; the existing purchase normalization remains financial authority. */
export function purchaseWeightPreview(unit: StockSupplyUnit, packages: number, factor: number, packagePrice: number) {
  if ((unit !== 'kg' && unit !== 'g') || ![packages,factor,packagePrice].every(Number.isFinite) || packages <= 0 || factor <= 0 || packagePrice < 0) return null;
  const quantity = Number((packages * factor).toFixed(4));
  const kilograms = unit === 'g' ? quantity / 1000 : quantity;
  const total = Number((packages * packagePrice).toFixed(2));
  if (kilograms <= 0 || !Number.isFinite(total)) return null;
  return { kilograms, total, costPerKg: total / kilograms };
}
