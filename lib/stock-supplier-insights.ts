import type { StockSupply, StockSupplyItem } from '@/types';
import { normalizeStockSearch } from '@/lib/stock-search';

export type SupplierPriceSuggestion = { price: number; date: string };
export type SupplierPurchaseInsights = {
  preferredProductIds: string[];
  latestPrices: ReadonlyMap<string, SupplierPriceSuggestion>;
};

/** Comparação conservadora: mesma unidade comercial, apresentação e fator. */
export function supplierPriceKey(item: Pick<StockSupplyItem, 'stock_product_id' | 'presentation_id' | 'purchase_unit' | 'unit' | 'conversion_quantity'>) {
  const factor = Number(item.conversion_quantity ?? 1);
  if (!item.stock_product_id || !Number.isFinite(factor) || factor <= 0) return null;
  return JSON.stringify([
    item.stock_product_id,
    item.presentation_id || '',
    item.purchase_unit || item.unit,
    Number(factor.toFixed(6)),
  ]);
}

export function supplierPurchaseInsights(
  supplies: readonly StockSupply[],
  supplierId: string,
  supplierName: string,
  excludeSupplyId?: string,
): SupplierPurchaseInsights {
  const name = normalizeStockSearch(supplierName);
  const counts = new Map<string, number>();
  const latestPrices = new Map<string, SupplierPriceSuggestion>();
  const timestamps = new Map<string, number>();
  if (!supplierId && !name) return { preferredProductIds: [], latestPrices };

  for (const supply of supplies) {
    if (supply.id === excludeSupplyId || (supply.status !== 'recebido' && supply.status !== 'conferido')) continue;
    // Se existe ID de fornecedor, não misturar fornecedores pelo nome parecido.
    if (supplierId ? supply.supplier_id !== supplierId : normalizeStockSearch(supply.supplier || '') !== name) continue;
    const time = Date.parse(supply.occurred_at);
    if (!Number.isFinite(time)) continue;
    for (const item of supply.items) {
      if (!item.stock_product_id) continue;
      counts.set(item.stock_product_id, (counts.get(item.stock_product_id) || 0) + 1);
      const key = supplierPriceKey(item);
      if (!key || (timestamps.get(key) ?? -Infinity) > time) continue;
      const quantity = Number(item.purchase_quantity ?? (Number(item.quantity) / Number(item.conversion_quantity || 1)));
      const directPrice = Number(item.purchase_unit_price);
      const totalPrice = Number(item.total_price);
      const price = Number.isFinite(directPrice) && directPrice > 0
        ? directPrice : Number.isFinite(quantity) && quantity > 0 && Number.isFinite(totalPrice) && totalPrice > 0
          ? totalPrice / quantity : 0;
      if (!Number.isFinite(price) || price <= 0) continue;
      timestamps.set(key, time);
      latestPrices.set(key, { price, date: supply.occurred_at });
    }
  }
  return {
    preferredProductIds: [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))
      .map(([id]) => id),
    latestPrices,
  };
}

/**
 * DS05 — comparação por fornecedor para um mesmo produto/apresentação (mesma chave de `supplierPriceKey`).
 * Usa o último preço unitário recebido de cada fornecedor e a compra atual. Economia é POTENCIAL: a
 * disponibilidade e o frete não são garantidos pelo histórico.
 */
export type SupplierPurchaseRow = { name: string; unit: number; total: number; current: boolean };
export type SupplierPurchaseComparison = { rows: SupplierPurchaseRow[]; bestUnit: number; potential: number };
export function productPurchaseComparison(input: {
  supplies: readonly StockSupply[];
  key: string | null;
  excludeSupplyId?: string;
  currentUnit: number;
  quantity: number;
  currentSupplierName: string;
}): SupplierPurchaseComparison | null {
  const { supplies, key, excludeSupplyId, currentUnit, quantity, currentSupplierName } = input;
  if (!key || !(currentUnit > 0) || !(quantity > 0)) return null;
  const latest = new Map<string, { name: string; unit: number; time: number }>();
  for (const supply of supplies) {
    if (supply.id === excludeSupplyId || (supply.status !== 'recebido' && supply.status !== 'conferido')) continue;
    const time = Date.parse(supply.occurred_at);
    if (!Number.isFinite(time)) continue;
    const name = (supply.supplier || '').trim();
    const supplierKey = supply.supplier_id || normalizeStockSearch(name);
    if (!supplierKey) continue;
    for (const item of supply.items) {
      if (supplierPriceKey(item) !== key) continue;
      const q = Number(item.purchase_quantity ?? (Number(item.quantity) / Number(item.conversion_quantity || 1)));
      const direct = Number(item.purchase_unit_price);
      const total = Number(item.total_price);
      const unit = Number.isFinite(direct) && direct > 0 ? direct : Number.isFinite(q) && q > 0 && total > 0 ? total / q : 0;
      if (!(unit > 0)) continue;
      const prev = latest.get(supplierKey);
      if (!prev || prev.time < time) latest.set(supplierKey, { name: name || 'Fornecedor', unit, time });
    }
  }
  if (latest.size === 0) return null;
  const rows: SupplierPurchaseRow[] = [...latest.values()].map((r) => ({ name: r.name, unit: r.unit, total: r.unit * quantity, current: false }));
  rows.push({ name: currentSupplierName || 'Compra atual', unit: currentUnit, total: currentUnit * quantity, current: true });
  rows.sort((a, b) => a.unit - b.unit || Number(a.current) - Number(b.current));
  const bestUnit = Math.min(...rows.map((r) => r.unit));
  return { rows, bestUnit, potential: Math.max(0, currentUnit - bestUnit) * quantity };
}

export type LastPurchaseEvidence = { supplier: string; price: number; unit: string; date: string };

/** Última compra recebida do produto, na unidade comercial registrada: evidência, não cotação atual. */
export function lastPurchaseEvidence(supplies: readonly StockSupply[], productId: string): LastPurchaseEvidence | null {
  let best: (LastPurchaseEvidence & { time: number }) | null = null;
  for (const supply of supplies) {
    if (supply.status !== 'recebido' && supply.status !== 'conferido') continue;
    const time = Date.parse(supply.occurred_at);
    if (!Number.isFinite(time) || (best && best.time >= time)) continue;
    for (const item of supply.items) {
      if (item.stock_product_id !== productId) continue;
      const quantity = Number(item.purchase_quantity ?? Number(item.quantity) / Number(item.conversion_quantity || 1));
      const direct = Number(item.purchase_unit_price);
      const total = Number(item.total_price);
      const price = Number.isFinite(direct) && direct > 0 ? direct : quantity > 0 && total > 0 ? total / quantity : 0;
      if (price > 0) best = { supplier: supply.supplier?.trim() || '', price, unit: item.purchase_unit || item.unit, date: supply.occurred_at, time };
    }
  }
  return best && { supplier: best.supplier, price: best.price, unit: best.unit, date: best.date };
}
