import type { Delivery } from '@/types';
import { isPlatformManagedPayment, isPrepaidPlatformOrigin, platformEncoding, platformPaid } from '@/lib/delivery-finance';

/** Correção de quem entrega em pedido de plataforma já concluído. Muda só a logística: quem recebeu, a
 * situação do pagamento, os valores e a baixa permanecem. Entrega DFL exige rota; as demais saem da rota. */
type Next = Pick<Delivery, 'fulfillment_mode' | 'receipt_authority' | 'origin' | 'route_id' | 'is_paid' | 'payment_state' | 'payment_method' | 'payment_splits' | 'change_for'>;

const MODES = ['delivery', 'pickup', 'external_delivery'];
// A ordem dos campos vinda do servidor difere da do aparelho: compara o conteúdo.
const stable = (value: unknown) => JSON.stringify(value ?? null, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([x], [y]) => x.localeCompare(y))) : item);
const same = (a: unknown, b: unknown) => stable(a) === stable(b);

export function canCorrectClassification(previous: Delivery, next: Pick<Delivery, 'fulfillment_mode' | 'origin' | 'route_id'>): boolean {
  if (previous.completed !== true || previous.source_system === 'dfl_site' || previous.payment_splits?.length) return false;
  if (!isPrepaidPlatformOrigin(previous.origin) || next.origin !== previous.origin) return false;
  const from = previous.fulfillment_mode || 'delivery', to = next.fulfillment_mode || 'delivery';
  if (from === to || !MODES.includes(from) || !MODES.includes(to)) return false;
  return to === 'delivery' ? Boolean(next.route_id) : !next.route_id;
}

/** Quem recebeu e em que situação, independentemente de como a modalidade obriga a gravar. */
const situation = (value: Next) => isPlatformManagedPayment(value)
  ? ['plataforma', platformPaid(value)]
  : ['loja', value.is_paid === true, value.payment_method ?? null, value.payment_state ?? null, value.payment_splits ?? null, value.change_for ?? null];

const MONEY = ['is_paid', 'payment_method', 'payment_state', 'payment_splits', 'change_for', 'receipt_authority', 'platform_informed_method', 'pix_confirmation_notify_requested'] as const;

export function classificationPatch(previous: Delivery, patch: Partial<Delivery>, actorUid: string, at: string, settlementRecorded = false): Partial<Delivery> {
  const next: Partial<Delivery> = { ...patch };
  for (const field of MONEY) delete next[field];
  const mode = next.fulfillment_mode || previous.fulfillment_mode || 'delivery';
  if (isPlatformManagedPayment(previous)) {
    const informed = previous.platform_informed_method ?? previous.payment_method ?? null;
    Object.assign(next, platformEncoding(mode, platformPaid(previous)), informed ? { platform_informed_method: informed } : {});
  } else if (mode === 'external_delivery') next.receipt_authority = 'store';
  else if (previous.receipt_authority) next.receipt_authority = null;
  next.classification_correction = { at, actor_uid: actorUid, previous_fulfillment_mode: previous.fulfillment_mode ?? null,
    previous_logistics_provider: previous.logistics_provider ?? null, previous_route_id: previous.route_id || null, settlement_recorded: settlementRecorded };
  return next;
}

/** Última barreira, também usada pelo armazenamento: recusa correção que mude dinheiro, valor ou baixa. */
export function assertClassificationPatch(previous: Delivery, patch: Partial<Delivery>): void {
  const merged = { ...previous, ...patch };
  if (!patch.classification_correction?.actor_uid || !canCorrectClassification(previous, merged)) throw Error('Esta correção de modalidade não é permitida para o pedido.');
  if (!same(situation(previous), situation(merged)) || !same(previous.completed, merged.completed) ||
      Number(previous.value) !== Number(merged.value) || Number(previous.customer_charge ?? previous.value) !== Number(merged.customer_charge ?? merged.value) ||
      Number(previous.ifood_subsidy || 0) !== Number(merged.ifood_subsidy || 0))
    throw Error('A correção de modalidade não altera valor, pagamento nem baixa. Salve essas mudanças separadamente.');
}
