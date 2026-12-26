import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import type { Delivery } from '@/types';
import { deriveDeliveryPaymentState, deliveryCustomerCharge, redeliveryFeeDueCents } from '@/lib/delivery-finance';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';

/** A receber (não significa dinheiro em espécie): nunca confundir pedido entregue com pedido pago. */
export function routeOutstandingPayment(delivery: Delivery): { pending: boolean; amount: number } {
  // Quem voltou à loja não tem nada a receber nesta rota.
  if (isCancelledSiteDelivery(delivery) || isAwaitingRedelivery(delivery)) return { pending: false, amount: 0 };
  // Taxa de nova tentativa aceita continua a receber mesmo com o pedido já pago.
  const fee = redeliveryFeeDueCents(delivery), paid = deriveDeliveryPaymentState(delivery) === 'paid';
  if (paid && !fee) return { pending: false, amount: 0 };
  return { pending: true, amount: (Math.round((paid ? 0 : deliveryCustomerCharge(delivery)) * 100) + fee) / 100 };
}
