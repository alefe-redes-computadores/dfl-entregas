// L16: ruptura projetada dentro do turno, só pelo ritmo das baixas registradas. Sem amostra, silêncio.
import type { StockMovement, StockProduct } from '@/types';
import { isOperationalStockConsumption } from '@/lib/stock-movement-authority';

const HOUR = 3_600_000;
const WINDOW_HOURS = 3;
const HORIZON_HOURS = 6;

export type TonightRupture = { productId: string; name: string; runsOutAt: number; units: number; events: number; hours: number };

export function tonightRupture(product: StockProduct, movements: readonly StockMovement[], nowMs = Date.now()): TonightRupture | null {
  if (!product.active || !(product.current_quantity > 0)) return null;
  const from = nowMs - WINDOW_HOURS * HOUR;
  const recent = movements.filter(m => m.product_id === product.id && Date.parse(m.occurred_at) >= from && Date.parse(m.occurred_at) <= nowMs);
  const used = recent.filter(isOperationalStockConsumption);
  if (used.length < 3) return null;
  // Estorno da mesma entrega devolve saldo e não pode contar como ritmo.
  const reversed = new Set(recent.filter(m => m.type === 'entrada' && /estorno/i.test(m.reason || '')).flatMap(m => m.source_delivery_ids || []));
  const counted = used.filter(m => !(m.source_delivery_ids?.length && m.source_delivery_ids.every(id => reversed.has(id))));
  if (counted.length < 3) return null;
  const units = counted.reduce((sum, m) => sum + m.quantity, 0);
  const hours = Math.max(1, (nowMs - Math.min(...counted.map(m => Date.parse(m.occurred_at)))) / HOUR);
  const hoursLeft = product.current_quantity / (units / hours);
  if (hoursLeft > HORIZON_HOURS) return null;
  return { productId: product.id, name: product.name, runsOutAt: nowMs + hoursLeft * HOUR, units, events: counted.length, hours };
}

export function tonightRuptures(products: readonly StockProduct[], movements: readonly StockMovement[], nowMs = Date.now()): TonightRupture[] {
  return products.flatMap(p => tonightRupture(p, movements, nowMs) ?? []).sort((a, b) => a.runsOutAt - b.runsOutAt);
}

export function tonightText(row: TonightRupture): string {
  const at = new Date(row.runsOutAt).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
  const span = row.hours < 1.5 ? 'na última hora' : `nas últimas ${Math.round(row.hours)} horas`;
  return `${row.name} acaba perto das ${at} no ritmo atual (${row.units.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} em ${row.events} baixas ${span}).`;
}
