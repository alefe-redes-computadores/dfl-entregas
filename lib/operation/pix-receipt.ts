import { deliveryCustomerCharge, deriveDeliveryPaymentState } from '@/lib/delivery-finance';
import { getFulfillmentMode } from '@/lib/delivery-mode';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import type { Delivery } from '@/types';

/** Autoridade única da conferência de Pix: ficha do pedido e card expandido usam a mesma regra. */
export const canConfirmPixReceipt = (delivery: Delivery, isTrackingOwner: boolean) => {
  const charge = deliveryCustomerCharge(delivery);
  return getFulfillmentMode(delivery) !== 'external_delivery' && !delivery.receipt_authority && isTrackingOwner
    && !isCancelledSiteDelivery(delivery) && delivery.payment_method === 'pix'
    && deriveDeliveryPaymentState(delivery) !== 'paid' && !delivery.payment_splits?.length
    && Number.isFinite(charge) && charge > 0
    && (delivery.source_system === 'dfl_site' || (!delivery.external_order_id && !delivery.operational_dismissed_at && !delivery.developer_test && !delivery.owner_order_context));
};

export const canRequestPixNoticeFor = (delivery: Delivery) => delivery.source_system === 'dfl_site'
  || (!delivery.completed && delivery.notify_whatsapp === true && delivery.manual_messaging_opt_in_v1 === true && ['delivery', 'pickup'].includes(getFulfillmentMode(delivery)));
