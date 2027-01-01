/**
 * CI-R15-05/07: lançamento coletivo de rascunhos da Caixa.
 * Mesmas regras do cadastro individual (Nova entrega): o que ainda depende de uma escolha
 * de quem opera não entra no lote e continua no individual, com o motivo à vista.
 */
import type { DeliveryInboxDraft } from '@/lib/delivery-inbox';
import { parseInboxMoney } from '@/lib/delivery-inbox';
import type { Delivery, FulfillmentMode, OrderOrigin } from '@/types';
import { defaultMarketplaceFulfillment, marketplaceLogisticsProvider, type MarketplaceDeliveryModes } from '@/lib/operation/marketplace-modes';
import { isPrepaidPlatformOrigin, paymentStateForInput, platformEncoding, platformPaymentRecord, importedPlatformPaid } from '@/lib/delivery-finance';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { deliverySearchMapLink } from '@/lib/operation/delivery-create-fastlane';
import { explicitBrazilPhone } from '@/lib/phone';
import { isKeetaCommercialId } from '@/lib/keeta-order';
import { normalizeBeverageList, reconcileBeverageCatalogLinks } from '@/lib/operation/beverage-normalization';
import { feeField, feeInputFrom } from '@/lib/operation/delivery-fee';
import { hasOwnerIdentity } from '@/lib/owner-order-context';
import { deliveryImportDocumentId } from '@/lib/operation/delivery-import-identity';

export const draftOrigin = (draft: Pick<DeliveryInboxDraft, 'source'>): OrderOrigin =>
  draft.source === 'ifood' || draft.source === 'food99' || draft.source === 'keeta' ? draft.source : 'loja';

export type InboxLaunchPlan =
  | { kind: 'batch'; mode: FulfillmentMode; value: number }
  | { kind: 'individual'; mode: FulfillmentMode; value: number; reason: string }
  | { kind: 'pending'; mode: FulfillmentMode; value: number; reason: string };

export function draftValue(draft: Pick<DeliveryInboxDraft, 'parsed'>): number {
  if (draft.parsed.financialReview) return 0;
  return Math.max(0, parseInboxMoney(draft.parsed.customerCharge || draft.parsed.value));
}

/** Review the pending draft against the current preference, without rewriting persisted
 * source evidence. A later preference change never touches a launched order. */
export function inboxDraftForMode(draft: DeliveryInboxDraft, modes?: Partial<MarketplaceDeliveryModes>): DeliveryInboxDraft {
  if(draft.status!=='ready'&&draft.status!=='review')return draft;
  const origin=draftOrigin(draft);
  const mode=defaultMarketplaceFulfillment(modes,origin);
  if(mode!=='external_delivery'||!importedPlatformPaid(origin,mode,draft.parsed)||!draft.missingFields.includes('forma de pagamento'))return draft;
  const missingFields=draft.missingFields.filter(field=>field!=='forma de pagamento');
  return {...draft,missingFields,status:missingFields.length||draft.duplicateDeliveryId||draft.importConflicts?.length?'review':'ready'};
}
export function planInboxLaunch(draft: DeliveryInboxDraft, modes?: Partial<MarketplaceDeliveryModes>): InboxLaunchPlan {
  draft = inboxDraftForMode(draft,modes);
  const origin = draftOrigin(draft);
  const mode = defaultMarketplaceFulfillment(modes, origin);
  const parsed = draft.parsed;
  const value = draftValue(draft);
  const pending = (reason: string): InboxLaunchPlan => ({ kind: 'pending', mode, value, reason });
  const individual = (reason: string): InboxLaunchPlan => ({ kind: 'individual', mode, value, reason });

  if (draft.duplicateDeliveryId) return pending('Possível duplicado');
  if (draft.source === 'texto') return pending('Origem a confirmar');
  if (draft.status !== 'ready') return pending(draft.status === 'launching' ? 'Aguardando retorno' : 'Falta revisar');

  if (parsed.financialReview || parsed.cashChangeReview || !(parsed.customerCharge || parsed.value)) return individual('Confira o valor');
  if (parsed.phone?.trim() && !explicitBrazilPhone(parsed.phone)) return individual('Confira o telefone');
  if (hasOwnerIdentity({ name: parsed.customerName, phone: parsed.phone })) return individual('Pedido no seu nome: classifique');
  if (mode === 'delivery' && !parsed.address?.trim()) return individual('Falta o endereço');
  if (origin === 'food99' && !/^(?:\d{4}|\d{6})$/.test(parsed.orderId || '')) return individual('Confira o número do pedido');
  if (origin === 'keeta' && !isKeetaCommercialId(parsed.orderId || '')) return individual('Confira o número do pedido');
  if (origin === 'ifood' && !parsed.orderId?.trim()) return individual('Confira o número do pedido');
  if (origin === 'ifood' && !/^\d{8}$/.test(parsed.ifoodId||'')) return individual('Confira o ID iFood');
  const prepaid = importedPlatformPaid(origin, mode, parsed);
  if (mode === 'external_delivery' && !prepaid) return individual('Confira pagamento e troco');
  if (mode !== 'external_delivery' && !prepaid && (!parsed.paymentMethod || parsed.paymentReview)) return individual('Escolha a forma de pagamento');
  return { kind: 'batch', mode, value };
}

export type InboxBuildContext = {
  mode: FulfillmentMode; routeId: string; customerId: string; now: string; revision: string;
  /** Usado só quando o pedido não tem identidade comercial da plataforma. */
  manualId: string; stopGroupId?: string;
};

export function inboxAddress(draft: Pick<DeliveryInboxDraft, 'parsed'>, mode: FulfillmentMode) {
  const parsed = draft.parsed;
  const normalized = mode === 'delivery' ? canonicalizeOperationalAddress(parsed.address || '') : { address: '', neighborhood: undefined, phone: undefined, observations: [] as string[] };
  const phone = explicitBrazilPhone(parsed.phone) || explicitBrazilPhone(normalized.phone) || '';
  const observation = Array.from(new Set([(parsed.observations || []).join(' - ').trim(), ...normalized.observations].filter(Boolean))).join(' - ');
  const street = mode === 'delivery' ? normalized.address : '';
  const address = mode === 'pickup' ? '' : mode === 'delivery' ? street : (parsed.address || '').trim();
  const link = (parsed.mapsLink || '').trim();
  const maps = mode === 'delivery' ? link || deliverySearchMapLink(street, link) : mode === 'pickup' ? '' : link;
  return { address, maps, phone, observation };
}

export function buildInboxDelivery(draft: DeliveryInboxDraft, context: InboxBuildContext): Delivery {
  const origin = draftOrigin(draft);
  const parsed = draft.parsed;
  const { mode, now } = context;
  const external = mode === 'external_delivery';
  const prepaid = importedPlatformPaid(origin, mode, parsed);
  const platformManaged = external || (isPrepaidPlatformOrigin(origin) && prepaid);
  const informed = prepaid ? parsed.paymentMethod ?? null : null;
  const charge = draftValue(draft);
  const subsidy = isPrepaidPlatformOrigin(origin) && parsed.subsidy ? Math.max(0, parseInboxMoney(parsed.subsidy)) : 0;
  const isPaid = Boolean(parsed.isPaid) && !parsed.paymentReview;
  const { address, maps, phone, observation } = inboxAddress(draft, mode);
  const name = (parsed.customerName || '').trim() || undefined;
  const orderId = origin === 'loja' ? undefined : parsed.orderId || undefined;
  const ifoodId = origin === 'ifood' ? parsed.ifoodId || undefined : undefined;
  const drinks = normalizeBeverageList(parsed.drinks || []).join(', ');

  const payment: Partial<Delivery> = !external && platformManaged
    ? { ...platformEncoding(mode, prepaid), ...(informed ? { platform_informed_method: informed } : {}) }
    : platformManaged
      ? { ...platformPaymentRecord(), ...(prepaid ? { receipt_authority: 'platform' as const, ...(informed ? { platform_informed_method: informed } : {}) } : {}) }
      : {
        is_paid: isPaid, payment_method: parsed.paymentMethod!,
        payment_state: paymentStateForInput(parsed.paymentMethod!, isPaid, external),
        change_for: !external && parsed.paymentMethod === 'dinheiro' && !isPaid && parsed.changeFor ? parseInboxMoney(parsed.changeFor) : undefined,
      };

  return {
    id: deliveryImportDocumentId({ origin, order_id: orderId, ifood_id: ifoodId, created_at: now }, draft.dayKey) ?? context.manualId,
    route_id: mode === 'delivery' ? context.routeId : '',
    fulfillment_mode: mode,
    logistics_provider: marketplaceLogisticsProvider(origin, mode),
    stop_group_id: context.stopGroupId,
    origin,
    ...(origin === 'loja' && draft.source === 'whatsapp' && draft.sourceEvidence ? { manual_commercial_channel: 'whatsapp' as const } : {}),
    order_id: orderId,
    ifood_id: ifoodId,
    confirmation_code: origin === 'ifood' ? parsed.confirmationCode || undefined : undefined,
    customer_id: context.customerId,
    customer_name: name,
    exclude_from_reports: false,
    exclude_customer_metrics: mode === 'pickup' && !name,
    value: charge + subsidy,
    customer_charge: charge,
    ifood_subsidy: subsidy || undefined,
    ...feeField(mode, parsed.deliveryFee ? feeInputFrom(parseInboxMoney(parsed.deliveryFee)) : ''),
    is_urgent: false,
    ...(payment as Pick<Delivery, 'is_paid' | 'payment_method'>),
    address_string: address,
    maps_link: maps,
    phone: phone || undefined,
    // Lote nunca autoriza mensagem: o consentimento é um gesto do cadastro individual.
    notify_whatsapp: false,
    manual_contact_revision: context.revision,
    manual_messaging_opt_in_v1: false,
    observation: observation || undefined,
    drinks,
    drinks_catalog_links: reconcileBeverageCatalogLinks(drinks, []),
    createdAt: now,
    created_at: now,
    updated_at: now,
  };
}

export type InboxBatchResult = { id: string; label: string; ok: boolean; reason?: string };

/** Só diz sucesso quando todos foram confirmados. */
export function inboxBatchSummary(results: readonly InboxBatchResult[]) {
  const done = results.filter(item => item.ok).length, failed = results.length - done;
  const plural = (count: number) => `${count} ${count === 1 ? 'entrega lançada' : 'entregas lançadas'}`;
  if (!failed) return { tone: 'success' as const, title: plural(done) };
  return { tone: done ? 'warning' as const : 'error' as const,
    title: done ? `${plural(done)}; ${failed} não` : failed === 1 ? 'O pedido não foi lançado' : 'Nenhum pedido foi lançado' };
}
