/** D04 — encerramento humano de um retorno sem nova entrega. Não cancela venda, não apaga pagamento nem devolve dinheiro. */
import type { Delivery } from '@/types';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { currentRedeliveryRequest } from '@/lib/operation/redelivery-request';

export type RefundMethod = 'pix' | 'dinheiro' | 'cartao' | 'plataforma';
/** Situação do dinheiro no encerramento. O pagamento original nunca é apagado. */
export type RefundSettlement = 'unpaid' | 'refunded' | 'refund_pending' | 'kept_by_agreement';
export type RedeliveryClosure = { attempt_id: string; at: string; reason: string; refund: { amount_cents: number; method: RefundMethod } | null;
  settlement?: RefundSettlement; pending_cents?: number; agreement?: string; refund_settled_at?: string;
  /** Pedido do Site: a operação encerrou, mas a venda segue aberta até o Admin do Site decidir. */
  commercial?: 'open_on_site' };

/** Fila de retornos: encerrados e cancelados no Site não pedem mais decisão. */
export const needsRedeliveryDecision = (delivery: Delivery) =>
  isAwaitingRedelivery(delivery) && !delivery.operational_dismissed_at && !isCancelledSiteDelivery(delivery);

/** Encerrados que ainda devem dinheiro ao cliente. */
export const hasPendingRefund = (delivery: Pick<Delivery, 'redelivery_closure' | 'order_cancellation'>) =>
  delivery.redelivery_closure?.settlement === 'refund_pending' || delivery.order_cancellation?.settlement === 'refund_pending';

export const paidBeforeDelivery = (delivery: Pick<Delivery, 'is_paid' | 'manual_pix_confirmed_at'>) =>
  delivery.is_paid === true || Boolean(delivery.manual_pix_confirmed_at);

const chargedCents = (delivery: Delivery) => Math.round(Number(delivery.customer_charge ?? delivery.value) * 100);
const validAmount = (cents: unknown, delivery: Delivery) => {
  if (!Number.isSafeInteger(cents) || (cents as number) <= 0 || (cents as number) > chargedCents(delivery)) throw new Error('O reembolso deve ser maior que zero e não passar do valor cobrado.');
  return cents as number;
};

type ClosureInput = { reason: string; refund?: { amountCents: number; method: RefundMethod } | null; pendingCents?: number | null; agreement?: string | null };

export function closeRedelivery(delivery: Delivery, input: ClosureInput, at: string) {
  if (!needsRedeliveryDecision(delivery)) throw new Error('Este pedido não está aguardando decisão.');
  const reason = input.reason.trim().slice(0, 200);
  if (reason.length < 3) throw new Error('Informe o motivo do encerramento.');
  const refund = input.refund || null, agreement = input.agreement?.trim().slice(0, 240) || '';
  const pending = input.pendingCents ?? null;
  const choices = Number(Boolean(refund)) + Number(pending !== null) + Number(Boolean(agreement));
  let settlement: RefundSettlement = 'unpaid';
  if (paidBeforeDelivery(delivery)) {
    if (choices !== 1) throw new Error('Pedido pago: registre o reembolso, deixe-o pendente ou anote o acordo de manter o valor.');
    if (refund) { validAmount(refund.amountCents, delivery); settlement = 'refunded'; }
    else if (pending !== null) { validAmount(pending, delivery); settlement = 'refund_pending'; }
    else { if (agreement.length < 5) throw new Error('Descreva o acordo feito com o cliente.'); settlement = 'kept_by_agreement'; }
  } else if (choices) throw new Error('Este pedido não consta como pago; não há reembolso a registrar.');
  const closure: RedeliveryClosure = { attempt_id: delivery.return_to_store!.attempt_id, at, reason,
    refund: refund ? { amount_cents: refund.amountCents, method: refund.method } : null, settlement,
    ...(settlement === 'refund_pending' ? { pending_cents: pending as number } : {}),
    ...(settlement === 'kept_by_agreement' ? { agreement } : {}),
    ...(delivery.source_system === 'dfl_site' ? { commercial: 'open_on_site' as const } : {}) };
  // Encerrar responde o pedido do cliente: sem isso ele ficaria aguardando a loja para sempre (ou aceitaria
  // taxa de um retorno encerrado). Taxa já recebida não é alterada aqui: devolver é decisão humana.
  const request = currentRedeliveryRequest(delivery);
  const feePaid = (delivery.redelivery_fee_receipts || []).some(item => item.attempt_id === request?.attempt_id);
  const answered = request && request.status !== 'declined' && !feePaid
    ? { redelivery_request: { ...request, status: 'declined' as const, fee_cents: null, fee_state: 'none' as const, decided_at: at } } : {};
  return { operational_dismissed_at: at, operational_dismissal_reason: reason, operational_dismissal_source: 'manual' as const, redelivery_closure: closure, ...answered };
}

/** Registra a devolução que ficou pendente; o motivo e a data do encerramento permanecem. */
export function settlePendingRefund(delivery: Delivery, refund: { amountCents: number; method: RefundMethod }, at: string) {
  const closure = delivery.redelivery_closure;
  if (!closure || !hasPendingRefund(delivery)) throw new Error('Não há reembolso pendente neste pedido.');
  if (refund.amountCents !== closure.pending_cents) throw new Error('O valor devolvido deve ser o que ficou pendente.');
  const { pending_cents, ...rest } = closure;
  return { redelivery_closure: { ...rest, settlement: 'refunded' as const, refund: { amount_cents: refund.amountCents, method: refund.method }, refund_settled_at: at } };
}
