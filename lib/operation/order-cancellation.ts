/** DS23 — cancelar não é excluir. O pedido, os recebimentos e o histórico ficam; nada é devolvido sozinho.
 * Pedido do Site só é cancelado no Site (autoridade comercial); aqui entram os pedidos lançados no Entregas. */
import type { Delivery } from '@/types';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import type { RefundMethod, RefundSettlement } from '@/lib/operation/redelivery-closure';

export type OrderCancellation = {
  at: string; reason: string; by_uid: string; by_name: string;
  /** O pedido já tinha sido entregue: o serviço do motoboy foi prestado e continua remunerado. */
  delivered_before: boolean;
  /** Só quando havia sido entregue: o produto voltou para a loja? Sem isso o estoque não é devolvido. */
  stock_recovered: boolean | null;
  settlement: RefundSettlement;
  refund: { amount_cents: number; method: RefundMethod } | null;
  pending_cents?: number; agreement?: string; refund_settled_at?: string;
};

type Cancellable = Pick<Delivery, 'source_system' | 'site_order_status' | 'completed'> &
  Partial<Pick<Delivery, 'order_cancellation' | 'completed_at' | 'site_order_cancelled_at'>>;

/** `site`: abrir o pedido no Admin do Site. `none`: já está cancelado. */
export const cancellationChannel = (delivery: Cancellable): 'local' | 'site' | 'none' =>
  isCancelledSiteDelivery(delivery) ? 'none' : delivery.source_system === 'dfl_site' ? 'site' : 'local';

/** Entrega feita antes do cancelamento (comprovada pelos horários). Cadastro antigo sem horário não conta:
 *  cancelamento nunca vira conclusão. */
export function performedBeforeCancellation(delivery: Cancellable): boolean {
  if (delivery.completed !== true) return false;
  if (delivery.order_cancellation) return delivery.order_cancellation.delivered_before === true;
  if (!isCancelledSiteDelivery(delivery)) return false;
  const done = Date.parse(delivery.completed_at || ''), cancelled = Date.parse(delivery.site_order_cancelled_at || '');
  return Number.isFinite(done) && Number.isFinite(cancelled) && done <= cancelled;
}

/** Conta para o motoboy (pagamento e dinheiro em mãos): não cancelado, ou entregue antes de cancelar. */
export const countsForCourier = (delivery: Cancellable) =>
  !isCancelledSiteDelivery(delivery) || performedBeforeCancellation(delivery);

export const receivedCents = (delivery: Pick<Delivery, 'is_paid' | 'manual_pix_confirmed_at' | 'customer_charge' | 'value' | 'completed' | 'payment_state'>) =>
  delivery.is_paid === true || delivery.payment_state === 'paid' || Boolean(delivery.manual_pix_confirmed_at)
    ? Math.round(Number(delivery.customer_charge ?? delivery.value) * 100) || 0 : 0;

type CancelInput = {
  reason: string; stockRecovered?: boolean | null;
  refund?: { amountCents: number; method: RefundMethod } | null; agreement?: string | null;
};

export function cancelOrder(delivery: Delivery, input: CancelInput, actor: { uid: string; name: string }, at: string): { order_cancellation: OrderCancellation } {
  const channel = cancellationChannel(delivery);
  if (channel === 'site') throw new Error('Pedido do Site é cancelado no Site, para o cliente ser avisado corretamente.');
  if (channel === 'none') throw new Error('Este pedido já está cancelado.');
  if (!actor.uid) throw new Error('Entre na conta para cancelar o pedido.');
  const reason = input.reason.trim().slice(0, 200);
  if (reason.length < 3) throw new Error('Informe o motivo do cancelamento.');
  const delivered = delivery.completed === true;
  if (delivered && typeof input.stockRecovered !== 'boolean') throw new Error('Informe se os produtos voltaram para a loja.');
  const received = receivedCents(delivery), refund = input.refund || null, agreement = input.agreement?.trim().slice(0, 240) || '';
  let settlement: RefundSettlement = 'unpaid';
  if (refund) {
    if (!received) throw new Error('Este pedido não consta como pago; não há estorno a registrar.');
    if (!Number.isSafeInteger(refund.amountCents) || refund.amountCents <= 0 || refund.amountCents > received) throw new Error('O estorno deve ser maior que zero e não passar do valor recebido.');
    settlement = 'refunded';
  } else if (received) {
    if (agreement && agreement.length < 5) throw new Error('Descreva o acordo feito com o cliente.');
    settlement = agreement ? 'kept_by_agreement' : 'refund_pending';
  }
  return { order_cancellation: {
    at, reason, by_uid: actor.uid, by_name: actor.name.trim().slice(0, 80) || 'Operação',
    delivered_before: delivered, stock_recovered: delivered ? input.stockRecovered! : null, settlement,
    refund: refund ? { amount_cents: refund.amountCents, method: refund.method } : null,
    ...(settlement === 'refund_pending' ? { pending_cents: received } : {}),
    ...(settlement === 'kept_by_agreement' ? { agreement } : {}),
  } };
}

export function settleCancellationRefund(delivery: Delivery, refund: { amountCents: number; method: RefundMethod }, at: string): { order_cancellation: OrderCancellation } {
  const current = delivery.order_cancellation;
  if (current?.settlement !== 'refund_pending') throw new Error('Não há estorno pendente neste pedido.');
  if (!Number.isSafeInteger(refund.amountCents) || refund.amountCents <= 0 || refund.amountCents > (current.pending_cents || 0)) throw new Error('O estorno deve ser maior que zero e não passar do valor pendente.');
  return { order_cancellation: { ...current, settlement: 'refunded', refund: { amount_cents: refund.amountCents, method: refund.method }, refund_settled_at: at } };
}
