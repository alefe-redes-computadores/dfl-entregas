import type { Delivery } from '@/types';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
import { isFutureScheduledDelivery } from '@/lib/scheduled-delivery';

/**
 * Autoridade única das contagens do dia. "Em aberto" é o pedido sem baixa que
 * continua na operação (cancelado e retirado não contam). "Em ação" é o recorte
 * logístico que já pode ser trabalhado: entrega da loja, sem agendamento futuro;
 * pedido do Site sem rota ainda pertence à Caixa de Entrada.
 */
export const isOpenOrder = (delivery: Delivery) =>
  !delivery.completed && !delivery.operational_dismissed_at && !isCancelledSiteDelivery(delivery);

export const isDeliveryInAction = (delivery: Delivery, now = Date.now()) =>
  isOpenOrder(delivery) && isDeliveryFulfillment(delivery) && !isFutureScheduledDelivery(delivery, now) &&
  (delivery.source_system !== 'dfl_site' || Boolean(delivery.route_id));
