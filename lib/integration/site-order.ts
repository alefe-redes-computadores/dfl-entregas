// lib/integration/site-order.ts
import { readUnitComposition } from '@/lib/operation/order-composition';
import type {
  Customer,
  Delivery,
  FulfillmentMode,
  PaymentMethod,
  SiteOrderCommercialSnapshot,
} from '@/types';

import {
  INTEGRATION_SCHEMA_VERSION,
  isIntegrationEventEnvelope,
  type IntegrationEventEnvelope,
} from './contracts';
import { legacySiteOrderCanPreserveContent } from './site-combo-unit-guard';
import { parseBeverageTokens } from '@/lib/operation/beverage-normalization';

export interface DflSiteCustomerSnapshotV1 {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  phoneE164?: string | null;
}

export interface DflSiteDeliverySnapshotV1 {
  cep?: string | null;
  street?: string | null;
  number?: string | null;
  district?: string | null;
  complement?: string | null;
  reference?: string | null;
}

export interface DflSiteOrderEventPayloadV1 {
  commercialRevisionRef?: {revision:number;eventId:string};
  /** Só homologação: marca de pedido de teste (C05). */
  hmlSynthetic?: boolean;
  /** A loja afirma no Site que, depois do retorno `attemptId`, houve nova tentativa entregue. */
  returnResolution?: { kind: 'delivered_new_attempt'; attemptId: string | null; at: string };
  orderId: string;
  sourceSystem: 'dfl_site';
  orderSchemaVersion: number;
  userId: string;
  /** Opcional e retrocompatível: envelope tipado do Bão (L28). */
  agreement?: unknown;

  customerSnapshot: DflSiteCustomerSnapshotV1 | null;
  tipoEntrega: 'delivery' | 'pickup';
  deliverySnapshot: DflSiteDeliverySnapshotV1 | null;

  observacao?: string | null;
  itens: unknown;
  subtotal: number;
  taxaEntrega: number;
  desconto: number;
  cupom: unknown;
  rewardId: unknown;
  total: number;
  metodoPagamento: string;
  /** Pix: o cliente escolheu pagar antes da saída ou ao receber. Ausente em pedidos sem a escolha. */
  pixMoment?: 'antecipado' | 'entrega';
  /** Atualização que só troca o momento do Pix: não é etapa do pedido. */
  paymentMomentOnly?: true;
  trocoPara: string | number | null;
  status: string;
  isAgendamento: boolean;

  // order.created nasce antes de qualquer transição administrativa de status.
  // Nesse caso o Site envia null; order.updated poderá trazer timestamp.
  statusUpdatedAt: string | null;
  commercialAcceptedAt?: string;
  acceptanceOnly?: true;
  paymentConfirmed?: true;
  scheduledFor?: string | null;
  scheduledLabel?: string | null;
  scheduleWindowMinutes?: number | null;
}

export type DflSiteOrderCreatedEvent =
  IntegrationEventEnvelope<DflSiteOrderEventPayloadV1> & {
    event_type: 'order.created';
    source_system: 'dfl_site';
    entity_type: 'order';
    schema_version: typeof INTEGRATION_SCHEMA_VERSION;
  };

export type DflSiteOrderUpdatedEvent =
  IntegrationEventEnvelope<DflSiteOrderEventPayloadV1> & {
    event_type: 'order.updated';
    source_system: 'dfl_site';
    entity_type: 'order';
    schema_version: typeof INTEGRATION_SCHEMA_VERSION;
  };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const finiteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export function normalizeSiteChangeFor(value: unknown): number | undefined {
  if (value == null || value === '') return undefined;
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const clean = value.trim().replace(/R\$/gi, '').replace(/\s/g, '');
  if (!clean) return undefined;
  const normalized = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

const requiredText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

function isCustomerSnapshot(
  value: unknown,
): value is DflSiteCustomerSnapshotV1 {
  if (!isRecord(value)) return false;

  return (
    requiredText(value.id) &&
    requiredText(value.name) &&
    (value.email == null || typeof value.email === 'string') &&
    (value.phone == null || typeof value.phone === 'string') &&
    (value.phoneE164 == null || typeof value.phoneE164 === 'string')
  );
}

function isDeliverySnapshot(
  value: unknown,
): value is DflSiteDeliverySnapshotV1 {
  if (!isRecord(value)) return false;

  return [
    'cep',
    'street',
    'number',
    'district',
    'complement',
    'reference',
  ].every((key) => value[key] == null || typeof value[key] === 'string');
}

export function isDflSiteOrderPayloadV1(
  value: unknown,
): value is DflSiteOrderEventPayloadV1 {
  // R242: only v1/v2 without unit-level drafts can use the legacy Site consumer.
  // Reject incompatible future payloads BEFORE transactional identity/persistence.
  if (!isRecord(value) || !legacySiteOrderCanPreserveContent(value)) return false;

  const revision=value.commercialRevisionRef;
  if(revision!==undefined&&(!isRecord(revision)||!Number.isSafeInteger(revision.revision)||Number(revision.revision)<1||typeof revision.eventId!=="string"||typeof value.orderId!=="string"||!revision.eventId.startsWith("evt-v1__order.updated__"+encodeURIComponent(value.orderId)+"__commercial-")||! /^[a-zA-Z0-9-]{16,80}$/.test(revision.eventId.split("__commercial-").pop()||"")))return false;
  const tipoEntrega = value.tipoEntrega;

  if (tipoEntrega !== 'delivery' && tipoEntrega !== 'pickup') {
    return false;
  }

  if (
    tipoEntrega === 'delivery' &&
    !isDeliverySnapshot(value.deliverySnapshot)
  ) {
    return false;
  }

  if (
    tipoEntrega === 'pickup' &&
    value.deliverySnapshot !== null &&
    !isDeliverySnapshot(value.deliverySnapshot)
  ) {
    return false;
  }

  return (
    requiredText(value.orderId) &&
    value.sourceSystem === 'dfl_site' &&
    finiteNumber(value.orderSchemaVersion) &&
    value.orderSchemaVersion >= 1 &&
    requiredText(value.userId) &&
    (value.customerSnapshot === null ||
      isCustomerSnapshot(value.customerSnapshot)) &&
    finiteNumber(value.subtotal) &&
    finiteNumber(value.taxaEntrega) &&
    finiteNumber(value.desconto) &&
    finiteNumber(value.total) &&
    requiredText(value.metodoPagamento) &&
    (value.trocoPara === null || normalizeSiteChangeFor(value.trocoPara) !== undefined) &&
    requiredText(value.status) &&
    typeof value.isAgendamento === 'boolean' &&
    (value.statusUpdatedAt === null ||
      (typeof value.statusUpdatedAt === 'string' &&
        value.statusUpdatedAt.trim().length > 0))
  );
}

export function assertDflSiteOrderCreatedEvent(
  value: unknown,
): asserts value is DflSiteOrderCreatedEvent {
  if (!isIntegrationEventEnvelope(value)) {
    throw new Error('Envelope de integração inválido.');
  }

  if (value.schema_version !== 1) {
    throw new Error('schema_version não suportado.');
  }

  if (value.source_system !== 'dfl_site') {
    throw new Error('source_system inválido para order.created.');
  }

  if (value.event_type !== 'order.created') {
    throw new Error('Evento não é order.created.');
  }

  if (value.entity_type !== 'order') {
    throw new Error('entity_type inválido para order.created.');
  }

  if (!isDflSiteOrderPayloadV1(value.payload)) {
    throw new Error('Payload DFL Site Order V1 inválido.');
  }

  if (value.entity_id.trim() !== value.payload.orderId.trim()) {
    throw new Error('entity_id e payload.orderId divergem.');
  }
}

/** Strict proof of acceptance from the signed Site envelope, not notification consent. */
export function commercialAcceptanceProof(payload: DflSiteOrderEventPayloadV1, occurredAt: string): string | null {
  if (payload.acceptanceOnly === undefined && payload.commercialAcceptedAt === undefined) return null;
  const stamp = payload.commercialAcceptedAt;
  if (payload.acceptanceOnly !== true || typeof stamp !== 'string' ||
      !Number.isFinite(Date.parse(stamp)) || stamp !== occurredAt || stamp !== payload.statusUpdatedAt ||
      !['pendente','agendado'].includes(normalizeSiteOrderStatus(payload.status)))
    throw new Error('Prova de aceite comercial inválida.');
  return stamp;
}

export function assertDflSiteOrderUpdatedEvent(
  value: unknown,
): asserts value is DflSiteOrderUpdatedEvent {
  if (!isIntegrationEventEnvelope(value)) throw new Error('Envelope de integração inválido.');
  if (value.schema_version !== 1) throw new Error('schema_version não suportado.');
  if (value.source_system !== 'dfl_site') throw new Error('source_system inválido para order.updated.');
  if (value.event_type !== 'order.updated') throw new Error('Evento não é order.updated.');
  if (value.entity_type !== 'order') throw new Error('entity_type inválido para order.updated.');
  if (!isDflSiteOrderPayloadV1(value.payload)) throw new Error('Payload DFL Site Order V1 inválido.');
  if (value.entity_id.trim() !== value.payload.orderId.trim()) throw new Error('entity_id e payload.orderId divergem.');
  commercialAcceptanceProof(value.payload,value.occurred_at);
}

const text = (value?: string | null) => value?.trim() || '';

export function dflSiteAddressString(
  snapshot: DflSiteDeliverySnapshotV1 | null,
): string {
  if (!snapshot) return '';

  const street = text(snapshot.street);
  const number = text(snapshot.number);
  const district = text(snapshot.district);
  const main = [street, number].filter(Boolean).join(', ');
  return [main, district].filter(Boolean).join(' - ');
}

function dflSiteAddressObservation(snapshot: DflSiteDeliverySnapshotV1 | null) {
  if (!snapshot) return undefined;
  const complement = text(snapshot.complement);
  const reference = text(snapshot.reference);
  return [complement, reference ? `Ref.: ${reference}` : ''].filter(Boolean).join(' · ') || undefined;
}

export function normalizeSitePaymentMethod(
  raw: string,
): PaymentMethod {
  const value = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]+/g, '_');

  if (value.includes('pix')) return 'pix';
  if (value.includes('dinheiro')) return 'dinheiro';
  if (value.includes('debito')) return 'cartao_debito';
  if (value.includes('credito')) return 'cartao_credito';
  if (value.includes('cartao')) return 'cartao';

  throw new Error(
    `Método de pagamento do Site não suportado: ${raw}`,
  );
}

const safeIdPart = (value: string) =>
  encodeURIComponent(value.trim());

export function siteDeliveryId(orderId: string): string {
  const clean = orderId.trim();
  if (!clean) throw new Error('orderId vazio.');

  const id = `site-order-v1__${safeIdPart(clean)}`;

  if (id.length > 1400) {
    throw new Error('ID externo excede limite seguro.');
  }

  return id;
}

/** Canonical imported Site identity; reject malformed encoding or foreign IDs. */
export function isSiteDeliveryId(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 1400 ||
      !value.startsWith('site-order-v1__')) return false;
  try {
    return siteDeliveryId(decodeURIComponent(value.slice('site-order-v1__'.length))) === value;
  } catch {
    return false;
  }
}

export function siteGuestCustomerId(orderId: string): string {
  return `site-guest-v1__${safeIdPart(orderId)}`;
}

export function fulfillmentFromSite(
  tipoEntrega: DflSiteOrderEventPayloadV1['tipoEntrega'],
): FulfillmentMode {
  return tipoEntrega === 'pickup' ? 'pickup' : 'delivery';
}

export function customerDraftFromSite(
  payload: DflSiteOrderEventPayloadV1,
  id: string,
  now: string,
): Customer {
  const snapshot = payload.customerSnapshot;
  const address =
    payload.tipoEntrega === 'delivery'
      ? dflSiteAddressString(payload.deliverySnapshot)
      : undefined;

  return {
    id,
    name: snapshot?.name?.trim() || 'Cliente do Site',
    phone:
      snapshot?.phoneE164?.trim() ||
      snapshot?.phone?.trim() ||
      undefined,
    origin: 'loja',
    address: address || undefined,
    observation: dflSiteAddressObservation(payload.deliverySnapshot),
    createdAt: now,
    updated_at: now,
  };
}

const recordValue = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const moneyValue = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

const positiveQuantity = (value: unknown): number => {
  const parsed = Math.floor(Number(value));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
};

const optionalString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const clean = value.trim();
  return clean || undefined;
};

function normalizeSiteAddons(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index) => {
    if (typeof item === 'string') {
      const name = item.trim();
      return name ? [{ id: `legacy-${index}`, name, price: 0 }] : [];
    }
    const raw = recordValue(item);
    if (!raw) return [];
    const name = optionalString(raw.name ?? raw.nome);
    if (!name) return [];
    return [{ id: optionalString(raw.id), name, price: moneyValue(raw.price ?? raw.preco) }];
  });
}

function siteComposition(row:Record<string,unknown>, lineQuantity:number) {
  const detailsTitle=optionalString(row.detailsTitle ?? row.details_title);
  const includedExtras=optionalString(row.includedExtras ?? row.included_extras);
  const list=row.detailsItems ?? row.details_items;
  const detailsItems=Array.isArray(list)?list.map(optionalString).filter((s):s is string=>!!s):[];
  const components=Array.isArray(row.components)?row.components.flatMap(value=>{
    const c=recordValue(value);
    if(!c)return [];
    const id=optionalString(c.id),name=optionalString(c.name);
    if(!id||!name)return [];
    return [{id,name,quantity:positiveQuantity(c.quantity)*(c.quantityScope==='per_unit'?lineQuantity:1),
      category:optionalString(c.category)??null,origin:optionalString(c.origin)??null,note:optionalString(c.note)??null}];
  }):[];
  const composition=readUnitComposition(row.composition);
  return {...(composition?{composition}:{}),...(detailsTitle?{detailsTitle}:{}),...(includedExtras?{includedExtras}:{}),
    ...(detailsItems.length?{detailsItems}:{}),...(components.length?{components}:{}),
    ...(row.compositionSnapshotVersion===2?{compositionSnapshotVersion:2 as const}:{}),
    ...(Number.isSafeInteger(row.compositionMissingCount)&&Number(row.compositionMissingCount)>0?{compositionMissingCount:Number(row.compositionMissingCount)}:{})};
}

export function commercialSnapshotFromSite(payload: DflSiteOrderEventPayloadV1): SiteOrderCommercialSnapshot {
  const source = Array.isArray(payload.itens) ? payload.itens : [];
  const items = source.flatMap((item) => {
    const raw = recordValue(item);
    if (!raw) return [];
    const name = optionalString(raw.name ?? raw.nome);
    if (!name) return [];
    const quantity = positiveQuantity(raw.quantity ?? raw.qtd);
    // O Site V22.3R usa unitPrice/lineTotal; price/preco permanecem como compatibilidade.
    const unitPrice = moneyValue(raw.unitPrice ?? raw.unit_price ?? raw.price ?? raw.preco);
    const explicitLineTotal = moneyValue(raw.lineTotal ?? raw.line_total);
    return [{
      id: optionalString(raw.id),
      name,
      quantity,
      unit_price: unitPrice,
      line_total: explicitLineTotal > 0 ? explicitLineTotal : unitPrice * quantity,
      ...siteComposition(raw,quantity),
      selected_addons: normalizeSiteAddons(raw.selectedAddons ?? raw.selected_addons ?? raw.adicionais),
      observation: optionalString(raw.observation ?? raw.observacao),
    }];
  });
  return {
    ...(optionalString(payload.observacao) ? { order_note: optionalString(payload.observacao) } : {}),
    schema_version: 1, items, subtotal: payload.subtotal, delivery_fee: payload.taxaEntrega,
    discount: payload.desconto, coupon_code: optionalString(payload.cupom), reward_id: optionalString(payload.rewardId),
    total: payload.total, payment_method_raw: payload.metodoPagamento, change_for: normalizeSiteChangeFor(payload.trocoPara),
    scheduled: payload.isAgendamento,
  };
}

const siteRecord=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const siteText=(v:unknown)=>String(v??'').trim();
const siteMoney=(v:unknown)=>{const n=Number(v);return Number.isFinite(n)?n:0};
export function siteOrderItemsFromPayload(value:unknown):import('@/types').SiteOrderItemSnapshot[]{
 if(!Array.isArray(value))return[];
 return value.flatMap(raw=>{const i=siteRecord(raw),id=siteText(i.id),name=siteText(i.name ?? i.nome);if(!id||!name)return[];const quantity=Math.max(1,Math.trunc(siteMoney(i.quantity ?? i.qtd)||1));const unitPrice=Math.max(0,siteMoney(i.unitPrice??i.unit_price??i.price??i.preco));const detailsItems=Array.isArray(i.detailsItems)?i.detailsItems.map(siteText).filter(Boolean):[];const selectedAddons=normalizeSiteAddons(i.selectedAddons ?? i.selected_addons ?? i.adicionais);return[{
  id,
  name,
  quantity,

  // Formato canônico V22.3R
  unit_price: unitPrice,
  line_total: Math.max(0, siteMoney(i.lineTotal??i.line_total) || unitPrice * quantity),
  selected_addons: selectedAddons,
  observation: siteText(i.observation ?? i.observacao) || undefined,
  details_title: siteText(i.detailsTitle) || undefined,
  details_items: detailsItems,
  included_extras: siteText(i.includedExtras) || undefined,

  // Compatibilidade temporária com V22.3
  unitPrice,
  lineTotal: Math.max(0, siteMoney(i.lineTotal??i.line_total) || unitPrice * quantity),
  detailsTitle: siteText(i.detailsTitle) || null,
  detailsItems,
  includedExtras: siteText(i.includedExtras) || null,
  ...siteComposition(i,quantity),
  selectedAddons,
}]});
}
const siteDrinkCategory=(v:unknown)=>siteText(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()==='bebidas';
const SITE_DRINK_NAME=/\b(coca(?:-cola)?|guaran[aá]|kuat|fanta|sprite|suco|refrigerante|[aá]gua|schweppes|del\s+valle|pepsi)\b/i;
export function siteOrderDrinksFromPayload(value:unknown):string{
  if(!Array.isArray(value))return '';
  const drinks=new Map<string,{name:string;qty:number}>();
  const add=(name:string,qty:number)=>{
    const clean=siteText(name);
    if(!clean)return;
    const key=clean.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const prev=drinks.get(key);
    drinks.set(key,{name:prev?.name||clean,qty:(prev?.qty||0)+Math.max(1,Math.trunc(qty||1))});
  };
  value.forEach(raw=>{
    const i=siteRecord(raw);
    const qty=Math.max(1,Math.trunc(siteMoney(i.quantity)||1));
    const name=siteText(i.name);
    const authoritative=i.compositionSnapshotVersion===2;
    const isDrink=siteDrinkCategory(i.category)||(!authoritative&&SITE_DRINK_NAME.test(name));
    const parsedName=isDrink?parseBeverageTokens(name):[];
    const fromName=authoritative?parsedName.length===1?[{...parsedName[0],qty:1}]:[]:parsedName;
    const structured=new Map<string,{name:string;qty:number}>();
    const keyOf=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    // Site orderEvents.ts emits component.quantity already multiplied by line.quantity.
    // The structured component is authoritative; text is fallback, never additive
    // for the same canonical beverage. Explicit per_unit supports future producers.
    if(!siteDrinkCategory(i.category)&&Array.isArray(i.components))i.components.forEach(rawComponent=>{
      const c=siteRecord(rawComponent),cn=siteText(c.name??c.id);
      if(!(siteDrinkCategory(c.category)||(!authoritative&&SITE_DRINK_NAME.test(cn))))return;
      const units=Math.max(1,Math.trunc(siteMoney(c.quantity)||1))*(c.quantityScope==='per_unit'?qty:1);
      const parts=parseBeverageTokens(cn);
      const entries=authoritative?(parts.length===1?parts:[{name:cn,qty:1}]):parts.length?parts:siteDrinkCategory(c.category)?[{name:cn,qty:1}]:[];
      for(const item of entries){
        const key=keyOf(item.name),previous=structured.get(key);
        // A structured quantity is already the count; a numeric name is not a second multiplier.
        structured.set(key,{name:item.name,qty:(previous?.qty||0)+units});
      }
    });
    fromName.forEach(item=>{
      const key=keyOf(item.name),known=structured.get(key);
      if(known){add(known.name,known.qty);structured.delete(key);}else add(item.name,item.qty*qty);
    });
    for(const item of structured.values())add(item.name,item.qty);
    if(isDrink&&!fromName.length&&siteDrinkCategory(i.category))add(name,qty);
  });
  return [...drinks.values()].map(item=>`${item.qty}x ${item.name}`).join(', ');
}

export function normalizeSiteOrderStatus(value?: string | null): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('pt-BR')
    .replace(/[\s-]+/g, '_');
}

/**
 * Pendência de confirmação é uma ação comercial ainda executável:
 * pedido do Site + status `pendente` + delivery ainda não concluída.
 *
 * `completed` faz parte do contrato porque integrações/reparos históricos podem
 * já ter concluído operacionalmente a delivery enquanto o último snapshot
 * textual ainda permanece `pendente`. Esse resíduo não pode gerar alerta,
 * rota sintética ou contador fantasma.
 */
/** Apenas pedidos de retirada identificados como provenientes do DFL Site
 * podem publicar a ação de prontidão para o cliente. A origem do pedido é
 * autoridade; modalidade pickup isolada NÃO torna um pedido um pedido do site.
 */
export function canMarkSitePickupReady(delivery: Pick<Delivery, 'source_system' | 'fulfillment_mode' | 'completed' | 'site_order_status' | 'pickup_ready_at'>): boolean {
  return delivery.source_system === 'dfl_site' &&
    delivery.fulfillment_mode === 'pickup' &&
    delivery.completed !== true &&
    !isCancelledSiteDelivery(delivery) &&
    !Boolean(delivery.pickup_ready_at);
}

/** Prontidão LOCAL de retirada da loja. Não cria evento do Site nem envia WhatsApp. */
export function canMarkManualPickupReady(delivery: Pick<Delivery, 'source_system' | 'origin' | 'fulfillment_mode' | 'completed' | 'pickup_ready_at'>): boolean {
  return delivery.source_system !== 'dfl_site' &&
    delivery.origin === 'loja' &&
    delivery.fulfillment_mode === 'pickup' &&
    delivery.completed !== true && !Boolean(delivery.pickup_ready_at);
}

/** Cancelamento comercial nao equivale a entrega concluida. */
export function isCancelledSiteDelivery(delivery: Pick<Delivery, 'source_system' | 'site_order_status'> & { order_cancellation?: unknown }): boolean {
  // Vale também para o cancelamento feito no Entregas (DS23): todas as filas, totais e rotas usam esta autoridade.
  if (delivery.order_cancellation) return true;
  return delivery.source_system === 'dfl_site' &&
    ['cancelado', 'cancelada', 'cancelled', 'canceled'].includes(normalizeSiteOrderStatus(delivery.site_order_status));
}

export const sitePixMoment = (value: unknown): 'antecipado' | 'entrega' | undefined =>
  value === 'antecipado' || value === 'entrega' ? value : undefined;

export const SITE_PIX_HOLD_MESSAGE = 'Há Pix antecipado do Site ainda sem confirmação. Confirme o recebimento antes da saída ou da retirada.';

/** Regra do dono (28/12/2026): Pix antecipado só sai confirmado; Pix na entrega sai com cobrança pendente.
 * Pedido sem a escolha gravada não é bloqueado nem presumido pago; trocar a forma de cobrança libera. */
export function isSitePixAwaitingAdvance(
  delivery: Pick<Delivery, 'source_system' | 'site_pix_moment' | 'payment_method' | 'is_paid' | 'payment_state' | 'completed'>,
): boolean {
  return delivery.source_system === 'dfl_site' && delivery.completed !== true && delivery.site_pix_moment === 'antecipado' &&
    delivery.payment_method === 'pix' && delivery.is_paid !== true && delivery.payment_state !== 'paid';
}

export function isSiteOrderAwaitingConfirmation(
  delivery: Pick<Delivery, 'source_system' | 'site_order_status' | 'completed'>,
): boolean {
  return (
    delivery.source_system === 'dfl_site' &&
    delivery.completed !== true &&
    normalizeSiteOrderStatus(delivery.site_order_status) === 'pendente'
  );
}


/** Agrupamento visual: não altera confirmação nem liberação logística. */
export function isSiteOrderAwaitingHomeReview(
  delivery: Pick<Delivery, 'source_system' | 'site_order_status' | 'completed'>,
): boolean {
  if (delivery.source_system !== 'dfl_site' || delivery.completed === true)
    return false;
  const status = normalizeSiteOrderStatus(delivery.site_order_status);
  return status === 'pendente' || status === 'agendado';
}

export function isSiteOrderReleasedToLogistics(
  delivery: Pick<Delivery, 'source_system' | 'site_order_status'>,
): boolean {
  return (
    delivery.source_system === 'dfl_site' &&
    Boolean(normalizeSiteOrderStatus(delivery.site_order_status)) &&
    !isSiteOrderAwaitingConfirmation(delivery) &&
    !isCancelledSiteDelivery(delivery)
  );
}

export function deliveryDraftFromSite(
  payload: DflSiteOrderEventPayloadV1,
  customerId: string,
  now: string,
): Delivery {
  const fulfillmentMode = fulfillmentFromSite(payload.tipoEntrega);
  const customerName = payload.customerSnapshot?.name?.trim();
  const customerEmail = payload.customerSnapshot?.email?.trim().toLowerCase();
  const developerTest = customerEmail === 'alefejohsefe@gmail.com';
  const phone =
    payload.customerSnapshot?.phoneE164?.trim() ||
    payload.customerSnapshot?.phone?.trim();

  const address =
    fulfillmentMode === 'delivery'
      ? dflSiteAddressString(payload.deliverySnapshot)
      : '';

  return {
    id: siteDeliveryId(payload.orderId),
    route_id: '',
    fulfillment_mode: fulfillmentMode,

    // NÃO definir stop_group_id aqui.
    // Pedido externo independente continua parada independente
    // até uma decisão operacional explícita.
    origin: 'loja',
    source_system: 'dfl_site',
    external_order_id: payload.orderId,
    external_order_schema_version: payload.orderSchemaVersion,
    site_order_commercial: commercialSnapshotFromSite(payload),
    site_order_status: payload.status,
    site_order_status_updated_at: payload.statusUpdatedAt,
    scheduled_for: typeof payload.scheduledFor === 'string' ? payload.scheduledFor : null,
    scheduled_label: typeof payload.scheduledLabel === 'string' ? payload.scheduledLabel : null,
    schedule_window_minutes: typeof payload.scheduleWindowMinutes === 'number' ? payload.scheduleWindowMinutes : null,
    site_order_items: siteOrderItemsFromPayload(payload.itens),
    drinks: siteOrderDrinksFromPayload(payload.itens),
    site_order_subtotal: payload.subtotal,
    site_order_delivery_fee: payload.taxaEntrega,
    site_order_discount: payload.desconto,
    site_order_coupon: typeof payload.cupom === 'string' && payload.cupom.trim() ? payload.cupom.trim() : null,
    site_order_campaign_origin: typeof (payload as { campaignOrigin?: unknown }).campaignOrigin === 'string' && String((payload as { campaignOrigin?: unknown }).campaignOrigin).trim() ? String((payload as { campaignOrigin?: unknown }).campaignOrigin).trim() : null,
    site_order_reward_id: typeof payload.rewardId === 'string' && payload.rewardId.trim() ? payload.rewardId.trim() : null,

    customer_id: customerId,
    customer_name: customerName || undefined,
    external_customer_id: payload.userId || undefined,
    customer_email: customerEmail || undefined,
    developer_test: developerTest || undefined,
    exclude_customer_metrics: developerTest || undefined,

    value: payload.total,
    customer_charge: payload.total,
    is_paid: payload.paymentConfirmed===true&&normalizeSitePaymentMethod(payload.metodoPagamento)==='pix',
    ...(payload.paymentConfirmed===true&&normalizeSitePaymentMethod(payload.metodoPagamento)==='pix'?{payment_state:'paid' as const}:{}) ,
    payment_method: normalizeSitePaymentMethod(payload.metodoPagamento),
    ...(sitePixMoment(payload.pixMoment) ? { site_pix_moment: sitePixMoment(payload.pixMoment) } : {}),
    change_for: normalizeSiteChangeFor(payload.trocoPara),

    address_string: address,
    maps_link: '',
    phone: phone || undefined,
    observation: dflSiteAddressObservation(payload.deliverySnapshot),
    ...(parseSiteAgreement(payload.agreement) ? { site_agreement: parseSiteAgreement(payload.agreement) } : {}),

    completed: false,
    createdAt: now,
    created_at: now,
    updated_at: now,
  };
}

/**
 * L28 · "Combinado com o cliente": envelope tipado que o Site/Bão pode enviar
 * junto do pedido. Só fatos enumerados, com validade; sem texto livre e sem
 * conversa. Sem envelope válido, silêncio. Contrato em
 * docs/DFL-ONE-CONTRATO-COMBINADO-BAO-LIGEIRO.md.
 */
export type SiteAgreement = { version: 1; expires_at: string; facts: SiteAgreementFact[] };
export type SiteAgreementFact =
  | { type: 'without'; item: string }
  | { type: 'dropoff'; place: keyof typeof PLACES }
  | { type: 'window'; from: string; to: string };

const PLACES = { portaria: 'na portaria', porta: 'na porta', recepcao: 'na recepção', vizinho: 'no vizinho' } as const;
const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;
const ITEM = /^[\p{L}\p{N} ]{1,30}$/u;
// Só contém envelope abusivo: informação operacional válida não é descartada.
const MAX_FACTS = 20;

export function parseSiteAgreement(value: unknown): SiteAgreement | undefined {
  const raw = value as { version?: unknown; expiresAt?: unknown; expires_at?: unknown; facts?: unknown } | null;
  if (!raw || typeof raw !== 'object' || raw.version !== 1 || !Array.isArray(raw.facts)) return undefined;
  const expires = String(raw.expiresAt ?? raw.expires_at ?? '');
  if (!/^\d{4}-\d{2}-\d{2}T/.test(expires) || !Number.isFinite(Date.parse(expires))) return undefined;
  const facts = raw.facts.flatMap((entry): SiteAgreementFact[] => {
    const fact = entry as Record<string, unknown> | null;
    if (!fact || typeof fact !== 'object') return [];
    if (fact.type === 'without' && typeof fact.item === 'string' && ITEM.test(fact.item.trim())) return [{ type: 'without', item: fact.item.trim() }];
    if (fact.type === 'dropoff' && typeof fact.place === 'string' && Object.prototype.hasOwnProperty.call(PLACES, fact.place)) return [{ type: 'dropoff', place: fact.place as keyof typeof PLACES }];
    if (fact.type === 'window' && HOUR.test(String(fact.from)) && HOUR.test(String(fact.to))) return [{ type: 'window', from: String(fact.from), to: String(fact.to) }];
    return [];
  }).slice(0, MAX_FACTS);
  return facts.length ? { version: 1, expires_at: new Date(expires).toISOString(), facts } : undefined;
}

const agreementText = (fact: SiteAgreementFact) => fact.type === 'without' ? `sem ${fact.item}`
  : fact.type === 'dropoff' ? `entregar ${PLACES[fact.place]}`
  // Horário pedido é preferência do cliente, nunca compromisso assumido pela loja.
  : `prefere ${fact.from}–${fact.to} (não confirmado)`;

/** Linha do card: some quando vence, conclui ou uma tentativa falhou (a janela combinada caiu). */
export function agreementLine(order: { site_agreement?: unknown; completed?: boolean; delivery_attempts?: readonly unknown[] | null }, now = Date.now()): string | null {
  const agreement = parseSiteAgreement(order.site_agreement);
  if (!agreement || order.completed === true || Date.parse(agreement.expires_at) <= now) return null;
  const facts = order.delivery_attempts?.length ? agreement.facts.filter(fact => fact.type !== 'window') : agreement.facts;
  return facts.length ? facts.map(agreementText).join(' · ') : null;
}
