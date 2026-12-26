// L14: o dinheiro do turno por camada de certeza. As camadas nunca são somadas num total,
// e nada é promovido a "confirmado" sem baixa registrada.
import type { Delivery, Route } from '@/types';
import { deliveryCustomerCharge, deriveDeliveryPaymentState } from '@/lib/delivery-finance';
import { deliveryOperationalDateKey, routeStartedAt } from '@/lib/operational-time';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isPaymentMethodSuggested } from '@/lib/payment-evidence';

export type CertaintyLayerId = 'pix_confirmed' | 'on_route' | 'awaiting' | 'delivered_open';
export const CERTAINTY_LABEL: Record<CertaintyLayerId, string> = {
  pix_confirmed: 'Pix com baixa registrada',
  on_route: 'A cobrar em rota',
  delivered_open: 'Entregue, falta dar baixa',
  awaiting: 'Pix aguardando conferência',
};
export type CertaintyLayer = { id: CertaintyLayerId; cents: number; orders: { id: string; name: string; cents: number }[] };

export function cashCertainty(deliveries: readonly Delivery[], routes: readonly Route[], dateKey: string): CertaintyLayer[] {
  const onStreet = new Set(routes.filter(r => r.status === 'aberta' && routeStartedAt(r)).map(r => r.id));
  const layers = new Map<CertaintyLayerId, CertaintyLayer>();
  const add = (id: CertaintyLayerId, delivery: Delivery, cents: number) => {
    if (cents <= 0) return;
    const layer = layers.get(id) ?? { id, cents: 0, orders: [] };
    layer.cents += cents;
    layer.orders.push({ id: delivery.id, name: delivery.customer_name?.trim() || 'Cliente', cents });
    layers.set(id, layer);
  };
  for (const delivery of deliveries) {
    if (delivery.developer_test === true || isCancelledSiteDelivery(delivery) || delivery.operational_dismissed_at != null) continue;
    if (deliveryOperationalDateKey(delivery) !== dateKey) continue;
    const state = deriveDeliveryPaymentState(delivery);
    if (state === 'platform_managed') continue;
    const total = Math.round(deliveryCustomerCharge(delivery) * 100);
    const parts = delivery.payment_splits?.length
      ? delivery.payment_splits.map(part => ({ pix: part.method === 'pix', cents: part.amountCents }))
      : [{ pix: delivery.payment_method === 'pix', cents: total }];
    // Pago com Pix apenas sugerido não é "Pix com baixa": o meio não foi comprovado.
    if (state === 'paid' && isPaymentMethodSuggested(delivery)) continue;
    for (const part of parts) {
      if (state === 'paid') { if (part.pix) add('pix_confirmed', delivery, part.cents); }
      else if (part.pix) add('awaiting', delivery, part.cents);
      else if (delivery.completed) add('delivered_open', delivery, part.cents);
      else if (delivery.route_id && onStreet.has(delivery.route_id)) add('on_route', delivery, part.cents);
    }
  }
  return (['pix_confirmed', 'on_route', 'delivered_open', 'awaiting'] as const).flatMap(id => layers.get(id) ?? []);
}
