import type { Delivery, StockMovement, StockProduct } from '@/types';
import type { StockMovementDraft } from '@/lib/stock-mutation-plan';
import { performedBeforeCancellation } from '@/lib/operation/order-cancellation';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { beverageAutoHandled, isBeverageAutoReceipt, isBeverageReviewReceipt, buildBeverageCatalog, resolveDeliveryBeveragesDetailed } from '@/lib/stock-beverage-reconciliation';

/** EI01 — baixa automática de bebidas na efetivação do pedido (`completed`).
 *  Idempotente por id determinístico; edição aplica só a diferença; cancelamento/reabertura reverte uma vez.
 *  O saldo líquido aplicado é derivado dos próprios movimentos (fonte única), então reprocessar, repetir
 *  toque, importar de novo ou sincronizar nunca duplica. Produto desconhecido/ambíguo não baixa nada. */
export const BEVERAGE_AUTO_PREFIX = 'bev-auto:';
const eligibleOrder = (d: Delivery) => d.completed && !isCancelledSiteDelivery(d) && !d.operational_dismissed_at && !d.developer_test && !d.exclude_from_reports;

const countedAfter = (p: StockProduct, d: Delivery) =>
  Boolean(p.last_counted_at && d.completed_at && Date.parse(p.last_counted_at) > Date.parse(d.completed_at));

export function planBeverageAutoDeductions(deliveries: Delivery[], products: StockProduct[], movements: StockMovement[]): StockMovementDraft[] {
  const applied = new Map<string, number>(); // `${deliveryId}|${productId}` -> líquido baixado
  const counts = new Map<string, number>();
  const appliedProducts = new Map<string, Set<string>>(); // pedido -> produtos já movimentados
  const manualOrders = new Set<string>();
  for (const m of movements) {
    if (isBeverageReviewReceipt(m)) for (const id of m.source_delivery_ids ?? []) manualOrders.add(id);
    if (!isBeverageAutoReceipt(m)) continue;
    const deliveryId = m.source_delivery_ids?.[0] ?? m.id.split(':')[1];
    const key = `${deliveryId}|${m.product_id}`;
    applied.set(key, (applied.get(key) ?? 0) + (m.type === 'saida' ? m.quantity : m.type === 'entrada' ? -m.quantity : 0));
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (!appliedProducts.has(deliveryId)) appliedProducts.set(deliveryId, new Set());
    appliedProducts.get(deliveryId)!.add(m.product_id);
  }
  const catalog = buildBeverageCatalog(products);
  const drafts: StockMovementDraft[] = [];
  const byId = new Map(deliveries.map(d => [d.id, d]));
  const productById = new Map(products.map(p => [p.id, p]));
  const touched = new Set<string>(appliedProducts.keys());
  for (const d of deliveries) if (beverageAutoHandled(d) && d.drinks?.trim()) touched.add(d.id);
  for (const deliveryId of touched) {
    const d = byId.get(deliveryId);
    if (!d) continue; // pedido removido: sem reversão silenciosa de histórico
    // A previous manual review may cover a grouped quantity. Do not infer an automatic delta.
    if (manualOrders.has(d.id)) continue;
    // Cancelado depois de entregue: só volta ao estoque o que a operação confirmou que voltou (DS23).
    if (performedBeforeCancellation(d) && d.order_cancellation?.stock_recovered !== true) continue;
    // A corrected/missing timestamp alone cannot authorize undoing an existing receipt.
    if (eligibleOrder(d) && !beverageAutoHandled(d)) continue;
    const desired = new Map<string, { qty: number; label: string }>();
    const active = eligibleOrder(d) && beverageAutoHandled(d);
    let complete = true;
    if (active) {
      const resolved = resolveDeliveryBeveragesDetailed(d, products, catalog);
      complete = resolved.complete;
      for (const r of resolved.items) desired.set(r.product.id, { qty: r.quantity, label: r.label });
    }
    const productIds = new Set([...desired.keys(), ...(appliedProducts.get(deliveryId) ?? [])]);
    for (const productId of productIds) {
      const product = productById.get(productId);
      if (!product) continue;
      const key = `${deliveryId}|${productId}`;
      const delta = (desired.get(productId)?.qty ?? 0) - (applied.get(key) ?? 0);
      if (!delta) continue;
      // E14: uma contagem física feita depois da entrega já reflete essa venda; baixar agora descontaria duas vezes.
      if (delta > 0 && !applied.has(key) && countedAfter(product, d)) continue;
      // Pedido ainda efetivado: só reverte quando a resolução atual é certa. Mudança de catálogo
      // (produto desativado/unidade trocada/nome ambíguo ou desconhecido) nunca devolve estoque em massa.
      if (delta < 0 && active && (!complete || (!desired.has(productId) && (!product.active || product.unit !== 'un')))) continue;
      const label = desired.get(productId)?.label ?? 'pedido alterado/cancelado';
      drafts.push({
        id: `${BEVERAGE_AUTO_PREFIX}${deliveryId}:${productId}:${(counts.get(key) ?? 0) + 1}`,
        product_id: productId, product_name: product.name,
        type: delta > 0 ? 'saida' : 'entrada', quantity: Math.abs(delta),
        reason: delta > 0 ? `Baixa automática do pedido (${label})` : 'Reversão automática: pedido editado, reaberto ou cancelado',
        source_kind: 'delivery_beverage_auto', source_delivery_ids: [deliveryId], source_labels: [label], source_confidence: 'alta',
      } as StockMovementDraft);
    }
  }
  return drafts;
}
