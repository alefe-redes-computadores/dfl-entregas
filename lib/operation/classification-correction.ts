import type { Delivery } from '@/types';

/** Correção de modalidade em pedido já concluído e pago: só entre retirada/balcão e
 * entregador da plataforma com recebimento pela loja. Não há rota, acerto de motoboy
 * nem cobrança envolvidos, e nenhum dado financeiro ou de baixa pode mudar. */
type Next = Pick<Delivery, 'fulfillment_mode' | 'receipt_authority' | 'origin' | 'route_id'>;

const local = (mode: Delivery['fulfillment_mode']) => mode === 'pickup' || mode === 'counter';
const platformStore = (value: Pick<Delivery, 'fulfillment_mode' | 'receipt_authority'>) => value.fulfillment_mode === 'external_delivery' && value.receipt_authority === 'store';

export function canCorrectClassification(previous: Delivery, next: Next): boolean {
  if (previous.completed !== true || previous.is_paid !== true) return false;
  if (previous.source_system === 'dfl_site' || previous.payment_splits?.length) return false;
  if (!['ifood', 'food99', 'keeta'].includes(String(previous.origin)) || next.origin !== previous.origin) return false;
  if (previous.route_id || next.route_id) return false;
  return (local(previous.fulfillment_mode) && platformStore(next)) || (platformStore(previous) && local(next.fulfillment_mode));
}

const MONEY = ['is_paid', 'payment_method', 'payment_method_assumed', 'payment_state', 'payment_splits', 'change_for', 'pix_confirmation_notify_requested'] as const;

/** Retira da gravação tudo o que é dinheiro (fica exatamente o que já estava) e anexa o registro da correção. */
export function classificationPatch(previous: Delivery, patch: Partial<Delivery>, actorUid: string, at: string): Partial<Delivery> {
  const next: Partial<Delivery> = { ...patch };
  for (const field of MONEY) delete next[field];
  next.classification_correction = { at, actor_uid: actorUid, previous_fulfillment_mode: previous.fulfillment_mode ?? null, previous_logistics_provider: previous.logistics_provider ?? null };
  return next;
}

/** Última barreira, também usada pelo armazenamento: recusa correção que mude dinheiro, valor ou baixa. */
export function assertClassificationPatch(previous: Delivery, patch: Partial<Delivery>): void {
  const merged = { ...previous, ...patch };
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  if (!patch.classification_correction?.actor_uid || !canCorrectClassification(previous, merged)) throw Error('Esta correção de modalidade não é permitida para o pedido.');
  if (MONEY.some(field => !same(previous[field], merged[field])) || !same(previous.completed, merged.completed) ||
      Number(previous.value) !== Number(merged.value) || Number(previous.customer_charge ?? previous.value) !== Number(merged.customer_charge ?? merged.value) ||
      Number(previous.ifood_subsidy || 0) !== Number(merged.ifood_subsidy || 0))
    throw Error('A correção de modalidade não altera valor, pagamento nem baixa. Salve essas mudanças separadamente.');
}
