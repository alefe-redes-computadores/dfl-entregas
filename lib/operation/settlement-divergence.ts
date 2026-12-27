// L11: quando o valor declarado não bate com o esperado, apontar só registros ligados por ID.
// Hipótese não é fato: sem registro que explique, dizer que não há causa identificada.
import type { Delivery } from '@/types';
import { deliveryCustomerCharge, deriveDeliveryPaymentState } from '@/lib/delivery-finance';

export type DivergenceCause = { id: string; label: string; cents: number; href?: string };

export function settlementDivergenceCauses(input: {
  divergenceCents: number;
  routeIds: ReadonlySet<string>;
  deliveries: readonly Delivery[];
  adjustments: readonly { id: string; kind?: string; amount: number; description?: string; status?: string; created_at?: string }[];
}): DivergenceCause[] {
  const { divergenceCents } = input;
  if (divergenceCents <= 0) return [];
  const causes: DivergenceCause[] = [];
  for (const item of input.adjustments) {
    const cents = Math.round(Number(item.amount) * 100);
    if (item.kind !== 'advance' || item.status === 'cancelled' || !(cents > 0) || cents > divergenceCents) continue;
    const at = item.created_at && Number.isFinite(Date.parse(item.created_at))
      ? ` às ${new Date(item.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '';
    causes.push({ id: item.id, label: `Adiantamento registrado${at}`, cents });
  }
  for (const delivery of input.deliveries) {
    if (!delivery.route_id || !input.routeIds.has(delivery.route_id) || delivery.developer_test === true) continue;
    const cents = Math.round(deliveryCustomerCharge(delivery) * 100);
    // Só o pedido cujo valor é exatamente a diferença vira hipótese.
    if (cents !== divergenceCents) continue;
    const name = delivery.customer_name?.trim() || 'Cliente';
    const href = `/entregas/details?id=${encodeURIComponent(delivery.id)}`;
    if (delivery.payment_method === 'pix' && !delivery.deferred_payment && ['pending', 'collect_on_delivery'].includes(deriveDeliveryPaymentState(delivery))) causes.push({ id: delivery.id, label: `Pix de ${name} aguardando conferência, mesmo valor`, cents, href });
    else if (delivery.payment_method === 'dinheiro') causes.push({ id: delivery.id, label: `Pedido em dinheiro de ${name}, mesmo valor`, cents, href });
  }
  return causes;
}
