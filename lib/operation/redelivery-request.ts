/** D02/D01 (dono, 23/12/2026): o cliente PEDE a nova tentativa, a loja decide; cobrança só com aceite antes da saída. */
export interface RedeliveryRequest {
  attempt_id: string;
  version: number;
  requested_at: string;
  note?: string;
  reference?: string;
  location?: { lat: number; lng: number };
  status: 'requested' | 'confirmed' | 'declined';
  fee_cents: number | null;
  fee_state: 'none' | 'proposed' | 'accepted';
  decided_at?: string;
  /** Presente quando o operador registrou o retorno recebido fora do Site. */
  channel?: 'whatsapp' | 'ligacao' | 'outro';
}

type Holder = {
  completed?: unknown;
  return_to_store?: { attempt_id?: string } | null;
  redispatch?: { after_attempt_id?: string } | null;
  redelivery_request?: RedeliveryRequest | null;
  redelivery_closure?: unknown;
};

const clip = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const positiveInteger = (value: unknown) => Number.isInteger(value) && (value as number) >= 1;

/** O pedido vale só para a falha atual; versão repetida ou antiga não altera nada. Endereço original nunca é trocado. */
export function applyRedeliveryRequest(delivery: Holder, payload: Record<string, unknown>, at: string): RedeliveryRequest | null {
  const attempt = delivery.return_to_store?.attempt_id;
  if (delivery.completed === true || !attempt || delivery.redelivery_closure || payload.attemptId !== attempt) throw new Error('REDELIVERY_ATTEMPT_CONFLICT');
  if (!positiveInteger(payload.version) || !Number.isFinite(Date.parse(at))) throw new Error('REDELIVERY_REQUEST_INVALID');
  const current = delivery.redelivery_request?.attempt_id === attempt ? delivery.redelivery_request : null;
  if (current && (payload.version as number) <= current.version) return null;
  // Cobrança já proposta ou aceita não é apagada por um reenvio do cliente.
  if (current && current.fee_state !== 'none') throw new Error('REDELIVERY_ALREADY_PRICED');
  // Contrato bilateral com o Site: campo ausente mantém; texto vazio ou localização nula remove
  // (o Site envia o estado completo; versões anteriores apenas omitiam). `clear` também remove.
  const clear = Array.isArray(payload.clear) ? payload.clear : [];
  const text = (key: 'note' | 'reference', max: number) => typeof payload[key] === 'string'
    ? clip(payload[key], max)
    : clear.includes(key) ? '' : current?.[key] || '';
  const note = text('note', 240), reference = text('reference', 160);
  const place = payload.location as { lat?: unknown; lng?: unknown } | null | undefined;
  const lat = Number(place?.lat), lng = Number(place?.lng);
  const sent = typeof place?.lat === 'number' && typeof place?.lng === 'number' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  // Posição ilegível não é pedido de remoção: só o nulo explícito (ou `clear`) apaga.
  const location = sent ? { lat, lng } : place === null || clear.includes('location') ? undefined : current?.location;
  // Repetição idêntica (falha de transporte, toque duplo) não reabre a decisão já tomada pela loja.
  if (current && note === (current.note || '') && reference === (current.reference || '') &&
      location?.lat === current.location?.lat && location?.lng === current.location?.lng) {
    return { ...current, version: payload.version as number };
  }
  return {
    attempt_id: attempt, version: payload.version as number, requested_at: at,
    ...(note ? { note } : {}), ...(reference ? { reference } : {}), ...(location ? { location } : {}),
    status: 'requested', fee_cents: null, fee_state: 'none',
  };
}

/** Aceite do cliente: precisa bater com a falha, a versão e o valor propostos pela loja. */
export function acceptRedeliveryFee(delivery: Holder, payload: Record<string, unknown>): RedeliveryRequest | null {
  const current = delivery.redelivery_request;
  if (delivery.completed === true || !current || current.attempt_id !== delivery.return_to_store?.attempt_id ||
      payload.attemptId !== current.attempt_id || current.status !== 'confirmed' ||
      payload.version !== current.version || payload.feeCents !== current.fee_cents) throw new Error('REDELIVERY_FEE_CONFLICT');
  if (current.fee_state === 'accepted') return null;
  if (current.fee_state !== 'proposed') throw new Error('REDELIVERY_FEE_CONFLICT');
  return { ...current, fee_state: 'accepted' };
}

/** Pedido da falha atual; um pedido de tentativa anterior não vale mais. */
export function currentRedeliveryRequest(delivery: Holder): RedeliveryRequest | null {
  const request = delivery.redelivery_request;
  return request && request.attempt_id === delivery.return_to_store?.attempt_id ? request : null;
}

/** Com cobrança proposta e sem aceite não há nova saída. */
export const redispatchNeedsAcceptance = (delivery: Holder) => currentRedeliveryRequest(delivery)?.fee_state === 'proposed';

/** Decisão da loja. Grátis por padrão; taxa só quando informada. Uma taxa ainda não aceita pode ser dispensada. */
export function decideRedelivery(delivery: Holder, choice: { decision: 'confirmed' | 'declined'; feeCents?: number | null }, at: string): RedeliveryRequest {
  const current = currentRedeliveryRequest(delivery);
  if (delivery.completed === true || !current || current.fee_state === 'accepted') throw new Error('Este pedido do cliente não pode mais ser alterado.');
  const fee = choice.decision === 'confirmed' && choice.feeCents ? choice.feeCents : null;
  if (fee !== null && !positiveInteger(fee)) throw new Error('Informe uma taxa válida.');
  return { ...current, status: choice.decision, fee_cents: fee, fee_state: fee === null ? 'none' : 'proposed', decided_at: at };
}

/** Decisão a informar ao Site, inclusive quando a loja já reenviou o pedido logo em seguida. */
export function decisionToReport(delivery: Holder): RedeliveryRequest | null {
  const request = delivery.redelivery_request;
  // Versão 0 foi registrada pelo operador: o Site não conhece esse pedido e não recebe decisão sobre ele.
  if (delivery.completed === true || !request || request.version < 1 || request.status === 'requested' || !request.decided_at) return null;
  return request.attempt_id === delivery.return_to_store?.attempt_id || request.attempt_id === delivery.redispatch?.after_attempt_id ? request : null;
}

/** Taxa aceita e efetivamente recebida: o que o Site precisa para parar de cobrá-la. */
export function settledFeeToReport(delivery: { redelivery_request?: RedeliveryRequest | null;
  redelivery_fee_receipts?: Array<{ attempt_id: string; amount_cents: number; received_at: string }> | null }) {
  const request = delivery.redelivery_request;
  if (!request || request.version < 1 || request.fee_state !== 'accepted' || !request.fee_cents) return null;
  const receipt = (delivery.redelivery_fee_receipts || []).find(item => item.attempt_id === request.attempt_id);
  if (!receipt || receipt.amount_cents !== request.fee_cents || !Number.isFinite(Date.parse(receipt.received_at))) return null;
  return { attemptId: request.attempt_id, version: request.version, feeCents: request.fee_cents, receivedAt: receipt.received_at };
}
