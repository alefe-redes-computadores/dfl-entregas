import type { Delivery } from '@/types';

/**
 * Número comercial de pedido MANUAL (Loja/WhatsApp/balcão) gerado pelo Entregas.
 * Autoridade única: o Entregas grava o número em `order_id` na criação e a mensageria
 * apenas o propaga como `order_number`. Formato `AAMMDD-NNN` (sequência do dia local,
 * nunca fragmento de UUID). Pedidos do Site e de plataformas mantêm seus números.
 *
 * Unicidade distribuída (Local First): cada aparelho numera apenas dentro do SEU espaço
 * (`tag`), alocado uma única vez de forma transacional (`lib/device-slot.ts`). Espaços são
 * disjuntos, então dois aparelhos offline jamais geram o mesmo número e nada precisa ser
 * renumerado na sincronização. Aparelho 1 = `AAMMDD-NNN` (formato original); demais =
 * `AAMMDD-BNNN`, `AAMMDD-CNNN`…; enquanto o aparelho ainda não obteve espaço usa um espaço
 * provisório aleatório `AAMMDD-0XXXX-NNN`.
 */
const NUMBER_PATTERN = /^(\d{6})-([A-Z]{1,3}|0[0-9A-Z]{4}-)?(\d{3,})$/;

const asText = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export function needsManualOrderNumber(
  delivery: Pick<Delivery, 'origin' | 'order_id' | 'ifood_id' | 'external_order_id' | 'source_system'>,
): boolean {
  if (delivery.origin !== 'loja') return false;
  if (delivery.source_system === 'dfl_site' || asText(delivery.external_order_id)) return false;
  return !asText(delivery.order_id) && !asText(delivery.ifood_id);
}

export function manualOrderDateKey(at: Date): string {
  const yy = String(at.getFullYear() % 100).padStart(2, '0');
  const mm = String(at.getMonth() + 1).padStart(2, '0');
  const dd = String(at.getDate()).padStart(2, '0');
  return yy + mm + dd;
}

/** Próximo número livre do dia NO ESPAÇO do aparelho (`tag`), considerando todos os já conhecidos (inclusive reservados no lote). */
export function nextManualOrderNumber(knownOrderIds: Iterable<string | undefined | null>, at: Date, tag = ''): string {
  const key = manualOrderDateKey(at);
  let max = 0;
  for (const raw of knownOrderIds) {
    const match = NUMBER_PATTERN.exec(asText(raw));
    if (match && match[1] === key && (match[2] || '') === tag) max = Math.max(max, Number(match[3]));
  }
  return `${key}-${tag}${String(max + 1).padStart(3, '0')}`;
}

/** Pedidos distintos que compartilham o mesmo número comercial (diagnóstico; nunca renumera). */
export function findDuplicateOrderNumbers(deliveries: readonly Pick<Delivery, 'id' | 'order_id'>[]): Map<string, string[]> {
  const byNumber = new Map<string, string[]>();
  for (const item of deliveries) {
    const number = asText(item.order_id);
    if (!number || !NUMBER_PATTERN.test(number)) continue;
    byNumber.set(number, [...(byNumber.get(number) || []), item.id]);
  }
  return new Map([...byNumber].filter(([, ids]) => new Set(ids).size > 1));
}

/**
 * Atribui número a um pedido manual sem número. Idempotente: se o mesmo documento (id) já existe
 * localmente com número, reutiliza; nunca altera pedido que já tem número nem pedido histórico.
 */
export function withManualOrderNumber<T extends Delivery>(
  delivery: T,
  existing: readonly Delivery[],
  at: Date,
  reserved: Iterable<string> = [],
  tag = '',
): T {
  if (!needsManualOrderNumber(delivery)) return delivery;
  const sameDocument = existing.find(item => item.id === delivery.id);
  const kept = asText(sameDocument?.order_id);
  if (kept) return { ...delivery, order_id: kept };
  const number = nextManualOrderNumber([...existing.map(item => item.order_id), ...reserved], at, tag);
  return { ...delivery, order_id: number };
}
