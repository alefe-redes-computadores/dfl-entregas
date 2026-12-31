/**
 * Pedido que voltou para a loja não é concluído como uma entrega comum.
 * A exceção (o cliente de fato recebeu) precisa de motivo, autor e horário,
 * amarrados à tentativa que voltou. Vale no aplicativo, na conferência com o
 * servidor e na integração.
 */
export const RETURN_HANDOVER_REASONS = ['Retirou na loja', 'Recebeu do motoboy', 'Retorno marcado por engano'] as const;

export type ReturnHandover = { attempt_id: string; reason: string; at: string; by: string };

type Returned = {
  completed?: boolean | null;
  route_id?: string | null;
  return_to_store?: { attempt_id?: string; route_id?: string } | null;
};

export const unresolvedReturn = (delivery: Returned) => {
  const value = delivery.return_to_store;
  return delivery.completed !== true && Boolean(value && value.attempt_id && value.route_id && value.route_id === delivery.route_id);
};

export const validReturnHandover = (handover: unknown, attemptId: string | undefined): handover is ReturnHandover => {
  const value = handover as Partial<ReturnHandover> | null | undefined;
  return Boolean(value && attemptId && value.attempt_id === attemptId && String(value.reason || '').trim().length >= 5 &&
    String(value.by || '').trim() && Number.isFinite(Date.parse(String(value.at || ''))));
};

export const completionBlockedByReturn = (current: Returned, patch: { completed?: boolean | null; return_handover?: unknown }) =>
  patch.completed === true && unresolvedReturn(current) && !validReturnHandover(patch.return_handover, current.return_to_store?.attempt_id);

export const RETURN_BLOCK_MESSAGE = 'Este pedido voltou para a loja. Resolva o retorno ou registre o motivo na ficha antes de concluir.';

export const buildReturnHandover = (current: Returned, reason: string, by: string | undefined, at: string): ReturnHandover => {
  const handover = { attempt_id: current.return_to_store?.attempt_id || '', reason: reason.trim().slice(0, 120), at, by: by || '' };
  if (!unresolvedReturn(current) || !validReturnHandover(handover, handover.attempt_id)) throw new Error('Informe o motivo para concluir um pedido que voltou.');
  return handover;
};

/** A loja marcou a saída pelo Site: o pedido continua operável aqui (caixa, rota e baixa). */
export const siteDeparted = (d: Parameters<typeof unresolvedReturn>[0] & { source_system?: string; completed?: boolean; fulfillment_mode?: string | null; site_order_status?: string | null; redispatch?: { after_attempt_id?: string; at?: string } | null }) =>
  d.source_system === 'dfl_site' && d.completed !== true && d.fulfillment_mode !== 'pickup' &&
  /saiu/i.test(String(d.site_order_status || '')) && !unresolvedReturn(d) && !d.redispatch;
