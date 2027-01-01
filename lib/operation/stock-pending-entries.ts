/**
 * Compra × saldo: o que foi comprado e ainda NÃO entrou no estoque, por identidade do produto.
 * Só "lançar no estoque" altera o saldo; aqui nada é somado, apenas explicado e levado à ação.
 */
import type { StockMovement, StockProduct, StockSupply } from '@/types';
import { roundStockQuantity } from '@/lib/stock-precision';

export interface PendingStockEntry { productId: string; received: number; ordered: number; receivedSupplyId?: string; orderedSupplyId?: string }

const isPosted = (supply: StockSupply) => Boolean(supply.stock_integrated_at || supply.stock_reversed_at);
/** 'conferido' sem integração é registro legado: a mercadoria chegou, mas o saldo nunca subiu. */
export const awaitsStockPosting = (supply: StockSupply) => !isPosted(supply) && (supply.status === 'recebido' || supply.status === 'conferido');

export function pendingStockEntries(supplies: readonly StockSupply[]): Map<string, PendingStockEntry> {
  const out = new Map<string, PendingStockEntry>();
  for (const supply of [...supplies].sort((a, b) => (a.occurred_at || '').localeCompare(b.occurred_at || ''))) {
    const received = awaitsStockPosting(supply);
    if (!received && (isPosted(supply) || (supply.status !== 'solicitado' && supply.status !== 'em_compra'))) continue;
    for (const item of supply.items || []) {
      const quantity = Number(item.quantity);
      if (!item.stock_product_id || !Number.isFinite(quantity) || quantity <= 0) continue;
      const entry = out.get(item.stock_product_id) || { productId: item.stock_product_id, received: 0, ordered: 0 };
      if (received) { entry.received = roundStockQuantity(entry.received + quantity); entry.receivedSupplyId ??= supply.id; }
      else { entry.ordered = roundStockQuantity(entry.ordered + quantity); entry.orderedSupplyId ??= supply.id; }
      out.set(item.stock_product_id, entry);
    }
  }
  return out;
}

const amount = (value: number, unit: string) => `${value.toLocaleString('pt-BR', { maximumFractionDigits: 4 })} ${unit}`;

export function pendingEntryText(entry: PendingStockEntry, unit: string): string {
  return entry.received > 0 ? `${amount(entry.received, unit)} recebidos aguardam lançamento no estoque`
    : `${amount(entry.ordered, unit)} em compra, ainda não recebidos`;
}

export function pendingEntryHref(entry: PendingStockEntry): string {
  return entry.receivedSupplyId ? stockPostingHref(entry.receivedSupplyId) : `/abastecimentos/detalhes?id=${encodeURIComponent(entry.orderedSupplyId || '')}`;
}
/** Abre a compra direto na conferência de entrada. */
export const stockPostingHref = (supplyId: string) => `/abastecimentos/detalhes?id=${encodeURIComponent(supplyId)}&lancar=1`;

/** Produtos abaixo do mínimo que já têm mercadoria recebida fora do saldo. O alerta continua até o lançamento. */
export function lowProductsAwaitingPosting(products: readonly StockProduct[], supplies: readonly StockSupply[]): { product: StockProduct; entry: PendingStockEntry }[] {
  const pending = pendingStockEntries(supplies);
  return products.flatMap(product => {
    const entry = pending.get(product.id);
    return product.active && product.minimum_quantity > 0 && product.current_quantity < product.minimum_quantity && entry && entry.received > 0 ? [{ product, entry }] : [];
  });
}

/** Diagnóstico histórico, somente leitura: nunca ajusta saldo. */
export type StockEntryFinding = { supplyId: string; kind: 'aguardando_lancamento' | 'sem_vinculo' | 'lancada_sem_movimento' };
export function diagnoseStockEntries(supplies: readonly StockSupply[], movements: readonly StockMovement[]): StockEntryFinding[] {
  const movementIds = new Set(movements.map(m => m.id));
  return supplies.flatMap((supply): StockEntryFinding[] => {
    if (supply.stock_reversed_at) return [];
    const items = supply.items || [];
    if (supply.stock_integrated_at)
      return items.some(item => !movementIds.has(`supply-${supply.id}-${item.id}`)) ? [{ supplyId: supply.id, kind: 'lancada_sem_movimento' }] : [];
    if (!awaitsStockPosting(supply) || !items.length) return [];
    return [{ supplyId: supply.id, kind: items.some(item => !item.stock_product_id) ? 'sem_vinculo' : 'aguardando_lancamento' }];
  });
}

/** Compras recebidas fora do saldo, de qualquer mês, com o que falta em cada uma. Somente leitura. */
export function pendingStockPurchases(supplies: readonly StockSupply[]): { supply: StockSupply; note: string }[] {
  const byId = new Map(supplies.map(supply => [supply.id, supply]));
  return diagnoseStockEntries(supplies, []).flatMap(finding => {
    const supply = byId.get(finding.supplyId);
    if (!supply || finding.kind === 'lancada_sem_movimento') return [];
    const note = finding.kind === 'sem_vinculo' ? 'Falta vincular produtos'
      : supply.status === 'conferido' ? 'Registro antigo: estoque não atualizado' : 'Estoque não atualizado';
    return [{ supply, note }];
  }).sort((a, b) => (b.supply.occurred_at || '').localeCompare(a.supply.occurred_at || ''));
}
