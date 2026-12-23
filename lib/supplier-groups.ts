import type { StockSupplier, StockSupply } from '@/types';

const norm = (text?: string) => (text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();

export type SupplierGroup = { primary: StockSupplier; others: StockSupplier[] };

/**
 * Ordem v2: cadastros repetidos aparecem como um fornecedor só. É apenas visão:
 * nada é fundido nem apagado, e cada cadastro mantém o próprio histórico.
 * Mesmo nome com endereços diferentes continua separado (são locais distintos).
 */
export function groupSuppliers(suppliers: readonly StockSupplier[], supplies: readonly Pick<StockSupply, 'supplier_id'>[]): SupplierGroup[] {
  const uses = new Map<string, number>();
  for (const supply of supplies) if (supply.supplier_id) uses.set(supply.supplier_id, (uses.get(supply.supplier_id) || 0) + 1);
  const ranked = [...suppliers].sort((a, b) => Number(b.active) - Number(a.active) || (uses.get(b.id) || 0) - (uses.get(a.id) || 0)
    || Number(Boolean(b.address)) - Number(Boolean(a.address)) || b.updated_at.localeCompare(a.updated_at));
  const groups: SupplierGroup[] = [];
  for (const supplier of ranked) {
    // O endereço do grupo é o primeiro conhecido: um cadastro sem endereço não junta dois locais.
    const group = groups.find(({ primary, others }) => {
      const address = [primary, ...others].map(item => norm(item.address)).find(Boolean);
      return norm(primary.name) === norm(supplier.name) && (!address || !norm(supplier.address) || address === norm(supplier.address));
    });
    if (group) group.others.push(supplier); else groups.push({ primary: supplier, others: [] });
  }
  return groups.sort((a, b) => a.primary.name.localeCompare(b.primary.name, 'pt-BR'));
}
