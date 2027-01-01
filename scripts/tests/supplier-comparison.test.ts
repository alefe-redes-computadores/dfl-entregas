import assert from 'node:assert/strict';
import { productPurchaseComparison, supplierPriceKey } from '../../lib/stock-supplier-insights';

// Caso do print (DS05): 100 pães; São Jorge R$0,80; Fornecedor B R$1,05; compra atual R$1,50.
const item = { id: 'i1', stock_product_id: 'pao', unit: 'un', purchase_unit: 'un', conversion_quantity: 1, quantity: 100, purchase_quantity: 100, purchase_unit_price: 0.8, total_price: 80 };
const supply = (id: string, supplier: string, unitPrice: number, occurred: string, supplier_id?: string) =>
  ({ id, supplier, supplier_id, status: 'recebido', occurred_at: occurred, items: [{ ...item, purchase_unit_price: unitPrice, total_price: unitPrice * 100 }] }) as never;
const key = supplierPriceKey(item as never);
const supplies = [supply('a', 'São Jorge', 0.8, '2026-12-01T10:00:00Z', 'sj'), supply('b', 'Fornecedor B', 1.05, '2026-12-02T10:00:00Z', 'fb'), supply('c', 'Fornecedor B', 1.0, '2026-11-01T10:00:00Z', 'fb')];

const r = productPurchaseComparison({ supplies: supplies as never, key, currentUnit: 1.5, quantity: 100, currentSupplierName: 'Atual' });
assert.ok(r);
assert.deepEqual(r!.rows.map((x) => x.unit), [0.8, 1.05, 1.5]);            // último preço por fornecedor, ordenado
assert.deepEqual(r!.rows.map((x) => Math.round(x.total)), [80, 105, 150]);  // total por fornecedor
assert.equal(Math.round(r!.potential * 100) / 100, 70);                       // R$70 de economia POTENCIAL
assert.equal(r!.rows.find((x) => x.current)?.name, 'Atual');

// Sem compra atual abaixo da melhor: potencial zero, nunca negativo.
const none = productPurchaseComparison({ supplies: supplies as never, key, currentUnit: 0.5, quantity: 100, currentSupplierName: 'Atual' });
assert.equal(none!.potential, 0);
// Sem histórico: null (não inventa sugestão).
assert.equal(productPurchaseComparison({ supplies: [] as never, key, currentUnit: 1.5, quantity: 100, currentSupplierName: 'x' }), null);
console.log('supplier-comparison OK');
