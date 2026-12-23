/** D04 — encerramento humano de um retorno sem nova entrega. Não cancela venda, não apaga pagamento nem devolve dinheiro. */
import type { Delivery } from '@/types';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';

export type RefundMethod = 'pix' | 'dinheiro' | 'cartao' | 'plataforma';
export type RedeliveryClosure = { attempt_id: string; at: string; reason: string; refund: { amount_cents: number; method: RefundMethod } | null };

/** Fila de retornos: encerrados e cancelados no Site não pedem mais decisão. */
export const needsRedeliveryDecision = (delivery: Delivery) =>
  isAwaitingRedelivery(delivery) && !delivery.operational_dismissed_at && !isCancelledSiteDelivery(delivery);

export const paidBeforeDelivery = (delivery: Pick<Delivery, 'is_paid' | 'manual_pix_confirmed_at'>) =>
  delivery.is_paid === true || Boolean(delivery.manual_pix_confirmed_at);

export function closeRedelivery(delivery: Delivery, input: { reason: string; refund?: { amountCents: number; method: RefundMethod } | null }, at: string) {
  if (!needsRedeliveryDecision(delivery)) throw new Error('Este pedido não está aguardando decisão.');
  if (delivery.source_system === 'dfl_site') throw new Error('Pedido do Site: cancele pelo Admin do Site.');
  const reason = input.reason.trim().slice(0, 200);
  if (reason.length < 3) throw new Error('Informe o motivo do encerramento.');
  const limit = Math.round(Number(delivery.customer_charge ?? delivery.value) * 100);
  const refund = input.refund || null;
  if (paidBeforeDelivery(delivery)) {
    if (!refund) throw new Error('Pedido pago: registre o reembolso antes de encerrar.');
    if (!Number.isSafeInteger(refund.amountCents) || refund.amountCents <= 0 || refund.amountCents > limit) throw new Error('O reembolso deve ser maior que zero e não passar do valor cobrado.');
  } else if (refund) throw new Error('Este pedido não consta como pago; não há reembolso a registrar.');
  const closure: RedeliveryClosure = { attempt_id: delivery.return_to_store!.attempt_id, at, reason,
    refund: refund ? { amount_cents: refund.amountCents, method: refund.method } : null };
  return { operational_dismissed_at: at, operational_dismissal_reason: reason, operational_dismissal_source: 'manual' as const, redelivery_closure: closure };
}
