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
const NUMBER_PATTERN = /^(\d{6})-([A-Z]{1,3}|0[0-9A-Z]{4,8}-)?(\d{3,})$/;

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
 * Livro-razão local do aparelho (autoridade da sequência). Garante, SEM rede:
 * - sequência monotônica por dia+espaço que nunca regride (exclusão de pedido, cache restaurado/limpo);
 * - exclusão mútua síncrona entre chamadas concorrentes no mesmo aparelho (JS é single-thread; leitura+escrita
 *   ocorrem no mesmo tique, antes de qualquer `await`);
 * - idempotência por id: o mesmo pedido reprocessado/reenviado após ACK perdido recebe o MESMO número.
 */
export interface ManualNumberLedger {
  counter(dayKey: string, tag: string): number;
  setCounter(dayKey: string, tag: string, value: number): void;
  assigned(deliveryId: string): string | undefined;
  remember(deliveryId: string, number: string): void;
}

const LEDGER_KEY = 'dfl:manual-number-ledger:v1';
const KEEP_ASSIGNED = 300;

export function createStorageLedger(storage: Pick<Storage, 'getItem' | 'setItem'> | null): ManualNumberLedger {
  type Data = { counters: Record<string, number>; assigned: Record<string, string> };
  let memory: Data = { counters: {}, assigned: {} };
  const read = (): Data => {
    try {
      const parsed = JSON.parse(storage?.getItem(LEDGER_KEY) || 'null') as Data | null;
      if (parsed && typeof parsed === 'object') return { counters: parsed.counters || {}, assigned: parsed.assigned || {} };
    } catch { /* ledger ilegível: recomeça só com a memória + números conhecidos */ }
    return memory;
  };
  const write = (data: Data) => {
    memory = data;
    try { storage?.setItem(LEDGER_KEY, JSON.stringify(data)); } catch { /* quota: segue na memória */ }
  };
  return {
    counter: (day, tag) => Math.max(read().counters[`${day}|${tag}`] || 0, memory.counters[`${day}|${tag}`] || 0),
    setCounter(day, tag, value) {
      const data = read();
      const keepFrom = Number(day) - 7;
      for (const key of Object.keys(data.counters)) if (Number(key.split('|')[0]) < keepFrom) delete data.counters[key];
      data.counters[`${day}|${tag}`] = value;
      write(data);
    },
    assigned: id => read().assigned[id] || memory.assigned[id],
    remember(id, number) {
      const data = read();
      data.assigned[id] = number;
      const ids = Object.keys(data.assigned);
      for (const old of ids.slice(0, Math.max(0, ids.length - KEEP_ASSIGNED))) delete data.assigned[old];
      write(data);
    },
  };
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
  ledger?: ManualNumberLedger,
): T {
  if (!needsManualOrderNumber(delivery)) return delivery;
  const sameDocument = existing.find(item => item.id === delivery.id);
  const kept = asText(sameDocument?.order_id) || asText(ledger?.assigned(delivery.id));
  if (kept) return { ...delivery, order_id: kept };
  const day = manualOrderDateKey(at);
  let number = nextManualOrderNumber([...existing.map(item => item.order_id), ...reserved], at, tag);
  if (ledger) {
    // Nunca regride abaixo do que este aparelho já emitiu (exclusão, cache restaurado, chamadas concorrentes).
    const emitted = ledger.counter(day, tag);
    const known = Number(number.slice(number.lastIndexOf('-') + 1).replace(/\D/g, '')) || 1;
    const next = Math.max(known, emitted + 1);
    number = `${day}-${tag}${String(next).padStart(3, '0')}`;
    ledger.setCounter(day, tag, next);
    ledger.remember(delivery.id, number);
  }
  return { ...delivery, order_id: number };
}
