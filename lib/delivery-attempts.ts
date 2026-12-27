/** Tentativa não representa conclusão, cancelamento nem confirmação iFood. */
export const DELIVERY_ATTEMPT_REASONS = [
  { value: 'customer_absent', label: 'Cliente ausente' },
  { value: 'no_response', label: 'Cliente não atendeu' },
  { value: 'wrong_address', label: 'Endereço não localizado' },
  { value: 'later_requested', label: 'Pediu para entregar mais tarde' },
  { value: 'other', label: 'Outra ocorrência' },
] as const;

export type DeliveryAttemptReason = (typeof DELIVERY_ATTEMPT_REASONS)[number]['value'];
export type DeliveryAttempt = { id: string; reason: DeliveryAttemptReason; at: string; note?: string; route_id?: string; motoboy_id?: string; motoboy_name?: string; operational_date?: string; physical_visit_confirmed?: boolean; returned_to_store?: boolean };
export const deliveryAttemptLabel = (reason: DeliveryAttemptReason): string =>
  DELIVERY_ATTEMPT_REASONS.find(item => item.value === reason)?.label || 'Outra ocorrência';

/** Recomendações operacionais: não geram visita, taxa ou cobrança automaticamente. */
export const DELIVERY_ATTEMPT_NOTE_SUGGESTIONS = [
  'Ligar novamente antes de retornar',
  'Confirmar número e complemento do endereço',
  'Combinar novo horário com o cliente',
  'Aguardar orientação da loja',
] as const;

export function deliveryAttemptSummary(history: DeliveryAttempt[] | undefined) {
  const items = [...(history || [])].filter(item => Number.isFinite(Date.parse(item.at)))
    .sort((a, b) => b.at.localeCompare(a.at));
  return { count: items.length, latest: items[0] || null, history: items };
}

/** Never silently discard operational history or mutate the existing array. */
export function appendDeliveryAttempt(history: DeliveryAttempt[] | undefined, item: DeliveryAttempt): DeliveryAttempt[] {
  const previous = history || [];
  if (previous.some(value => value.id === item.id)) return previous;
  if (previous.length >= 50) throw new Error('Histórico de tentativas cheio. Revise o pedido antes de continuar.');
  if (!Number.isFinite(Date.parse(item.at))) throw new Error('Data de tentativa inválida.');
  if (!DELIVERY_ATTEMPT_REASONS.some(value => value.value === item.reason)) throw new Error('Motivo de tentativa inválido.');
  const { note, ...base } = item;
  const normalizedNote = String(note || '').trim().slice(0, 240);
  return [...previous, { ...base, ...(normalizedNote ? { note: normalizedNote } : {}) }];
}

/** Uma linha por tentativa registrada, em ordem de ocorrência; nenhuma sobrescreve outra. */
export function deliveryAttemptTimeline(history: DeliveryAttempt[] | undefined) {
  return deliveryAttemptSummary(history).history.reverse().map((item, index) => ({
    key: 'attempt:' + item.id,
    at: item.at,
    label: `${index + 1}ª tentativa não concluída`,
    detail: [deliveryAttemptLabel(item.reason), item.motoboy_name, item.returned_to_store ? 'voltou à loja' : '', item.note].filter(Boolean).join(' · '),
  }));
}

/** A identidade da nova tentativa em uma só frase, para rota, parada, ficha, conferência e histórico.
 * Vazio fora de uma nova saída (inclusive quando o pedido voltou outra vez e espera decisão). */
export function retryAttemptLabel(delivery: { redispatch?: { after_attempt_id?: string } | null; return_to_store?: unknown; delivery_attempts?: readonly unknown[] }): string {
  if (!delivery.redispatch?.after_attempt_id || delivery.return_to_store) return '';
  return `${(delivery.delivery_attempts?.length || 1) + 1}ª tentativa`;
}
