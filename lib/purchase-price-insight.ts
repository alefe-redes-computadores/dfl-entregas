// CP09–CP11: leitura pura dos preços de uma compra. Compara só o que o histórico permite (mesma
// embalagem e conversão); sem histórico não é o mesmo que sem economia.
import type { SupplierPurchaseComparison } from '@/lib/stock-supplier-insights';

/** Um produto da compra atual frente ao que o histórico permite comparar (mesma embalagem e conversão). */
export type PurchasePriceEntry = {
  id: string;
  name: string;
  currentUnit: number;
  quantity: number;
  /** Último preço comparável neste fornecedor, quando há. */
  reference: number | null;
  comparison: SupplierPurchaseComparison | null;
};

export const readPurchasePrice = (entry: PurchasePriceEntry) => {
  const others = entry.comparison?.rows.filter(row => !row.current) ?? [];
  const reference = entry.reference ?? (others.length ? Math.min(...others.map(row => row.unit)) : null);
  if (reference === null || !(entry.currentUnit > 0)) return { kind: 'sem-historico' as const, saved: 0, potential: 0, above: 0 };
  const saved = Math.max(0, reference - entry.currentUnit) * entry.quantity;
  const potential = entry.comparison?.potential ?? 0;
  const above = Math.max(0, entry.currentUnit - reference) * entry.quantity;
  return { kind: saved >= 0.005 ? 'abaixo' as const : potential >= 0.005 || above >= 0.005 ? 'acima' as const : 'igual' as const, saved, potential, above };
};

export function summarizePurchasePrices(entries: PurchasePriceEntry[]) {
  const priced = entries.filter(entry => entry.currentUnit > 0).map(entry => ({ entry, info: readPurchasePrice(entry) }));
  const comparable = priced.filter(item => item.info.kind !== 'sem-historico');
  const below = comparable.filter(item => item.info.kind === 'abaixo');
  const above = comparable.filter(item => item.info.kind === 'acima');
  const potential = comparable.reduce((sum, item) => sum + item.info.potential, 0);
  const saved = below.reduce((sum, item) => sum + item.info.saved, 0);
  const summary = !comparable.length
    ? 'Ainda não há histórico comparável para estes preços, então não dá para dizer se há economia.'
    : [
        below.length ? `${below.length === 1 ? below[0].entry.name + ' está' : below.length + ' produtos estão'} abaixo do preço de referência.` : '',
        above.length ? `${above.length === 1 ? above[0].entry.name + ' está' : above.length + ' produtos estão'} acima do que já foi pago.` : '',
        !below.length && !above.length ? 'Os preços estão iguais aos do histórico comparável.' : '',
        comparable.length < priced.length ? `${priced.length - comparable.length} sem histórico comparável.` : '',
      ].filter(Boolean).join(' ');
  return { priced, comparable, below, above, potential, saved, summary };
}
