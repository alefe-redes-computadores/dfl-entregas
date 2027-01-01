// lib/delivery-finance.ts
import type { Delivery, DeliveryPaymentState, PaymentMethod } from '@/types';
import type { RedeliveryRequest } from '@/lib/operation/redelivery-request';

/**
 * Contrato financeiro canônico.
 *
 * value = valor econômico total do pedido.
 * customer_charge = quanto o cliente efetivamente paga.
 * ifood_subsidy = parcela econômica bancada pelo iFood.
 *
 * Registros históricos não possuem customer_charge; nesses casos,
 * value continua sendo o fallback compatível.
 */
/** Quem entrega não decide quem recebe. Entregador da plataforma presume recebimento
 * pela plataforma (todo o histórico), salvo quando o pedido registra expressamente
 * que a loja recebeu. 'platform' registra pedido já pago na plataforma, mesmo com entrega DFL. */
export const isPlatformManagedPayment = (input: Pick<Delivery,'fulfillment_mode'|'receipt_authority'>): boolean =>
  input.receipt_authority === 'platform' || (input.fulfillment_mode === 'external_delivery' && input.receipt_authority !== 'store');
/** "Pago" só quando há evidência registrada; entrega da plataforma sem ela informa apenas quem recebe. */
export const platformPaid = (input: Pick<Delivery,'receipt_authority'|'is_paid'|'payment_state'>): boolean =>
  input.receipt_authority === 'platform' && !(input.is_paid !== true && input.payment_state === 'pending');
export const platformPaymentLabel = (input: Pick<Delivery,'receipt_authority'|'is_paid'|'payment_state'>): string =>
  platformPaid(input) ? 'Pago pela plataforma' : 'Recebimento pela plataforma';
/** Registro de um recebimento que é da plataforma, para a modalidade escolhida. Trocar quem entrega só muda a
 * forma de gravar: quem recebe e a situação permanecem. Fora da entrega da plataforma o registro é comum
 * (sem contrato financeiro novo), porque o pagamento do cliente não é repasse recebido pela loja. */
export const platformEncoding = (mode: Delivery['fulfillment_mode'], paid: boolean) => mode === 'external_delivery'
  ? { payment_method: null, payment_state: 'platform_managed' as const, is_paid: false, receipt_authority: (paid ? 'platform' : null) as 'platform' | null }
  : { payment_method: null, payment_state: (paid ? 'paid' : 'pending') as 'paid' | 'pending', is_paid: paid, receipt_authority: 'platform' as const };
export const isPrepaidPlatformOrigin = (origin: unknown): boolean => origin === 'ifood' || origin === 'food99' || origin === 'keeta';
/** Regra do proprietário: "pago" vindo de plataforma não vira Pix nem Dinheiro. Contradição não classifica. */
export const platformPrepaidEvidence = (origin: unknown, read: {isPaid?: boolean; paymentReview?: boolean; changeFor?: string}): boolean =>
  isPrepaidPlatformOrigin(origin) && read.isPaid === true && !read.paymentReview && !read.changeFor;
/** Import only: the configured fulfillment of the new order supplies receipt authority.
 * Do not reinterpret historical records or hide explicit contradictory payment evidence. */
export const importedPlatformPaid = (origin: unknown, mode: string | undefined, read: {isPaid?: boolean; paymentReview?: boolean; changeFor?: string}): boolean =>
  isPrepaidPlatformOrigin(origin) && !read.paymentReview && !read.changeFor &&
  (mode === 'external_delivery' || platformPrepaidEvidence(origin, read));
export const platformPaymentRecord = () => ({payment_method:null,payment_state:'platform_managed' as const,is_paid:false});
/** O registro proposto é o formato canônico da plataforma para a modalidade, sem rebaixar "pago". */
export function isCanonicalPlatformEncoding(previous: Delivery, next: Delivery): boolean {
  if (next.payment_splits?.length || Number(next.change_for) > 0) return false;
  const expected = platformEncoding(next.fulfillment_mode, platformPaid(next));
  return next.payment_method === null && next.payment_state === expected.payment_state && next.is_paid === expected.is_paid &&
    (next.receipt_authority ?? null) === expected.receipt_authority && (!platformPaid(previous) || platformPaid(next));
}
/** Passar um recebimento da loja para a plataforma só sem dinheiro registrado, ou com a
 * correção expressa que guarda exatamente o que estava gravado. Confirmação bancária,
 * pedido do Site e parcelas nunca são apagados por aqui. */
export function canMoveReceiptToPlatform(previous:Delivery,correction?:Delivery['receipt_correction']):boolean{
  if(previous.payment_splits?.length||Number(previous.change_for)>0||previous.site_payment_confirmed_at||previous.manual_pix_confirmed_at||previous.source_system==='dfl_site'||previous.deferred_payment)return false;
  if(previous.completion_receipt_at||(!previous.is_paid&&previous.payment_state!=='paid'))return true;
  return Boolean(correction&&correction.actor_uid&&correction.previous_payment_method===(previous.payment_method??null)&&
    correction.previous_payment_state===(previous.payment_state??null)&&correction.previous_is_paid===(previous.is_paid===true));
}
export const hasDirectPaymentPending = (input: Pick<Delivery,'fulfillment_mode'|'receipt_authority'|'is_paid'|'payment_method'|'payment_state'|'deferred_payment'>):boolean => {
 // Combinado para depois não é cobrança na porta nem conferência pendente: aparece só na ficha do cliente.
 if(input.deferred_payment)return false;
 const state=deriveDeliveryPaymentState(input);return state==='pending'||state==='collect_on_delivery';
};
export const deriveDeliveryPaymentState = (
  input: Pick<Delivery, 'is_paid' | 'payment_method' | 'payment_state' | 'fulfillment_mode' | 'receipt_authority' | 'deferred_payment'>,
): DeliveryPaymentState => {
  // O campo booleano também é gravado por fluxos e importadores legados.
  // Uma atualização parcial pode deixar payment_state antigo após a quitação.
  // Nunca solicitar uma segunda cobrança quando a baixa is_paid já foi registrada.
  if (isPlatformManagedPayment(input)) return 'platform_managed';
  if (input.is_paid === true) return 'paid';
  if (input.deferred_payment) return 'pending';
  if (input.payment_state && input.payment_state !== 'platform_managed') return input.payment_state;

  // Dinheiro/cartão são cobrados fisicamente na entrega.
  if (
    input.payment_method === 'dinheiro' ||
    input.payment_method === 'cartao' ||
    input.payment_method === 'cartao_credito' ||
    input.payment_method === 'cartao_debito'
  ) {
    return 'collect_on_delivery';
  }

  // Pix não recebido ainda é pendência financeira, não "troco/maquininha".
  return 'pending';
};

export const paymentStateForInput = (
  paymentMethod: PaymentMethod | null,
  isPaid: boolean,
  externalCourier = false,
): DeliveryPaymentState => {
  if (!paymentMethod) throw Error('Informe a forma de pagamento sob responsabilidade DFL.');
  if (isPaid) return 'paid';
  // Entregador de fora não cobra pela loja: o que falta receber é pendência, não cobrança na porta.
  if (externalCourier) return 'pending';
  if (
    paymentMethod === 'dinheiro' ||
    paymentMethod === 'cartao' ||
    paymentMethod === 'cartao_credito' ||
    paymentMethod === 'cartao_debito'
  ) {
    return 'collect_on_delivery';
  }
  return 'pending';
};

export const deliveryPaymentStateLabel = (delivery: Delivery) => {
  const state = deriveDeliveryPaymentState(delivery);
  if (state === 'platform_managed') return platformPaymentLabel(delivery);
  if (state === 'paid') return 'Pago';
  if (delivery.deferred_payment) return 'Receber depois';
  if (delivery.completed) return 'Entregue · recebimento não confirmado';
  // Escolha do cliente no Site: antes da saída (aguarda confirmação) ou ao receber.
  if (delivery.source_system === 'dfl_site' && delivery.payment_method === 'pix' && delivery.site_pix_moment) {
    if (delivery.site_pix_moment === 'antecipado') return 'Pix antecipado · aguardando confirmação';
    return delivery.fulfillment_mode === 'pickup' ? 'Pix a receber na retirada' : 'Pix a receber na entrega';
  }
  // Regra do dono: Pix sem antecipação pedida é recebido na entrega ou na retirada; não é pendência.
  if (state === 'pending') {
    if (delivery.payment_method !== 'pix') return 'Pagamento pendente';
    return delivery.fulfillment_mode === 'pickup' ? 'Pix a receber na retirada' : 'Pix a receber na entrega';
  }
  if (delivery.payment_method === 'cartao' || delivery.payment_method === 'cartao_credito' || delivery.payment_method === 'cartao_debito') return 'Cartão a receber na entrega';
  if (delivery.payment_method === 'dinheiro') return 'Dinheiro a receber na entrega';
  return 'Cobrar na entrega';
};

export const deliveryEconomicValue = (delivery: Delivery): number => {
  const value = Number(delivery.value || 0);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
};

export const deliveryCustomerCharge = (delivery: Delivery): number => {
  const raw =
    delivery.customer_charge !== undefined
      ? delivery.customer_charge
      : delivery.value;

  const value = Number(raw || 0);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
};

export const deliveryIfoodSubsidy = (delivery: Delivery): number => {
  const explicit = Number(delivery.ifood_subsidy || 0);

  if (Number.isFinite(explicit) && explicit > 0) {
    return explicit;
  }

  /*
   * Não inventamos subsídio para registros antigos.
   * Só existe subsídio analítico quando foi salvo explicitamente.
   */
  return 0;
};

export const deliveryFinanceBreakdown = (delivery: Delivery) => ({
  economicValue: deliveryEconomicValue(delivery),
  customerCharge: deliveryCustomerCharge(delivery),
  subsidy: deliveryIfoodSubsidy(delivery),
});

export const sumDeliveryFinance = (deliveries: Delivery[]) =>
  deliveries.reduce(
    (acc, delivery) => {
      const current = deliveryFinanceBreakdown(delivery);
      acc.economicValue += current.economicValue;
      acc.customerCharge += current.customerCharge;
      acc.subsidy += current.subsidy;
      return acc;
    },
    {
      economicValue: 0,
      customerCharge: 0,
      subsidy: 0,
    },
  );

/** Existing manual Pix event, extended to a genuinely unpaid cash order.
 * The operator must explicitly request notice; recipient/consent validation
 * remains in buildAtomicManualPixRecord and the server handoff. */
export function isManualPixConfirmationTransition(previous:Delivery, patch:Partial<Delivery>):boolean {
  return previous.source_system!=='dfl_site'&&!previous.external_order_id&&previous.fulfillment_mode!=='external_delivery'&&
    patch.pix_confirmation_notify_requested===true&&patch.is_paid===true&&previous.is_paid!==true&&previous.payment_state!=='paid'&&
    !previous.manual_pix_confirmed_at&&!previous.site_payment_confirmed_at&&
    (previous.payment_method==='pix'||previous.payment_method==='dinheiro')&&(patch.payment_method??previous.payment_method)==='pix'&&
    !previous.payment_splits?.length&&!patch.payment_splits?.length;
}
/** The current Site receiver accepts only orders originally registered as Pix.
 * An operational override is not commercial confirmation. Never fabricate it. */
export function sitePixCommerciallyCompatible(previous:Delivery):boolean {
  if(previous.source_system!=='dfl_site')return false;
  const raw=previous.site_order_commercial?.payment_method_raw;
  return typeof raw==='string'&&raw.trim()?raw.toLowerCase().includes('pix'):previous.payment_method==='pix'&&!(previous as Delivery&{site_operational_payment_override?:boolean}).site_operational_payment_override;
}

/** Notice is distinct from payment confirmation. Restored drafts never authorize it. */
export function requestEditedPixNotice(input:{explicit:boolean;siteOwned:boolean;manualConsent:boolean;cashConversion:boolean;conversionNotice:boolean}):boolean{
 return input.explicit&&(input.siteOwned||(input.manualConsent&&(!input.cashConversion||input.conversionNotice)));
}

/** FIN01: only an explicitly unpaid canonical cash order can enter the bilateral conversion. */
export function siteCashPixConversionEligible(d:Delivery):boolean{
 const raw=d.site_order_commercial?.payment_method_raw;
 const cents=Math.round(Number(d.customer_charge??d.value)*100);
 return d.source_system==='dfl_site'&&typeof d.external_order_id==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(d.external_order_id)&&
 d.id==='site-order-v1__'+encodeURIComponent(d.external_order_id)&&
 (d.fulfillment_mode==='delivery'||d.fulfillment_mode==='pickup')&&d.payment_method==='dinheiro'&&
 typeof raw==='string'&&raw.trim().toLowerCase()==='dinheiro'&&d.is_paid===false&&d.payment_state!=='paid'&&
 d.payment_state!=='platform_managed'&&!d.payment_splits?.length&&!d.site_payment_confirmed_at&&!d.site_payment_confirmation_event_id&&
 !d.manual_pix_confirmed_at&&!d.site_cash_pix_conversion_v1&&!d.site_cash_pix_ack_event_id&&
 !/cancel|reembols|devolv/i.test(String(d.site_order_status||''))&&
 Number.isSafeInteger(cents)&&cents>0&&Math.round(Number(d.site_order_commercial?.total)*100)===cents&&Math.round(Number(d.value)*100)===cents;
}
/** New proof is computed from the previous canonical document, never from the event request. */
export function buildSiteCashPixProof(d:Delivery,at:string):NonNullable<Delivery['site_cash_pix_conversion_v1']>{
 if(!siteCashPixConversionEligible(d)||!Number.isFinite(Date.parse(at)))throw Error('Conversão Pix exige um pedido em dinheiro não recebido.');
 const change=d.change_for??d.site_order_commercial?.change_for??null;
 if(change!==null&&(!Number.isFinite(change)||change<0))throw Error('Troco anterior inválido.');
 return {previous_method:d.site_order_commercial!.payment_method_raw,previous_change_for:change,confirmed_at:at,amount_cents:Math.round(Number(d.customer_charge??d.value)*100)};
}
/** Exact same persisted proof and hash for client atomic outbox and server retry. */
export function sitePixHashParts(d:Pick<Delivery,'site_cash_pix_conversion_v1'|'site_payment_confirmed_at'|'external_order_id'|'id'|'payment_method'|'is_paid'|'payment_state'|'payment_splits'|'fulfillment_mode'>,orderId:string,at:string,cents:number):(string|number)[]{
 const proof=d.site_cash_pix_conversion_v1;
 if(proof!==undefined){
  if(!proof||typeof proof.previous_method!=='string'||proof.previous_method.trim().toLowerCase()!=='dinheiro'||proof.confirmed_at!==at||
  proof.amount_cents!==cents||d.site_payment_confirmed_at!==at||d.external_order_id!==orderId||d.id!=='site-order-v1__'+encodeURIComponent(orderId)||
  d.payment_method!=='pix'||d.is_paid!==true||d.payment_state!=='paid'||d.payment_splits?.length||d.fulfillment_mode==='external_delivery')throw Error('Prova de conversão Pix divergente.');
  return [orderId,at,cents,'cash_to_pix_v1'];
 }
 return [orderId,at,cents];
}

/** D02/D01: taxa de nova tentativa já aceita pelo cliente. Cobrada à parte: nunca altera o valor original nem os pagamentos do pedido. */
export type RedeliveryFeeMethod = 'dinheiro' | 'pix' | 'cartao';
export interface RedeliveryFeeReceipt { attempt_id: string; amount_cents: number; method: RedeliveryFeeMethod; received_at: string }

type Holder = {
  completed?: unknown;
  site_order_status?: unknown;
  redelivery_closure?: unknown;
  return_to_store?: { attempt_id?: string } | null;
  redispatch?: { after_attempt_id?: string } | null;
  redelivery_request?: RedeliveryRequest | null;
  redelivery_fee_receipts?: RedeliveryFeeReceipt[] | null;
};

/** Taxa aceita da tentativa que está sendo retomada; pedido cancelado ou encerrado não deve nada. */
export function acceptedRedeliveryFeeCents(delivery: Holder): number {
  const request = delivery.redelivery_request;
  if (!request || request.status !== 'confirmed' || request.fee_state !== 'accepted' ||
      delivery.redelivery_closure || /cancel/i.test(String(delivery.site_order_status || ''))) return 0;
  if (request.attempt_id !== delivery.return_to_store?.attempt_id && request.attempt_id !== delivery.redispatch?.after_attempt_id) return 0;
  return Number.isSafeInteger(request.fee_cents) && request.fee_cents! > 0 ? request.fee_cents! : 0;
}

export function redeliveryFeeDueCents(delivery: Holder): number {
  const fee = acceptedRedeliveryFeeCents(delivery);
  if (!fee) return 0;
  const attempt = delivery.redelivery_request!.attempt_id;
  return (delivery.redelivery_fee_receipts || []).some(item => item.attempt_id === attempt) ? 0 : fee;
}

/** O que o cliente ainda paga na porta: pedido pendente mais taxa de nova entrega aceita. */
export function directDueCents(delivery: Delivery): number {
  const order = hasDirectPaymentPending(delivery) ? Math.round(deliveryCustomerCharge(delivery) * 100) : 0;
  return order + redeliveryFeeDueCents(delivery);
}

/** Recebimento confirmado por quem opera, depois da entrega (dinheiro sempre tem um acerto que o recolhe). */
export function receiveRedeliveryFee(delivery: Holder, method: RedeliveryFeeMethod, at: string): RedeliveryFeeReceipt[] {
  const due = redeliveryFeeDueCents(delivery);
  if (!due || delivery.completed !== true) throw new Error('Não há taxa de nova entrega a confirmar neste pedido.');
  if (!['dinheiro', 'pix', 'cartao'].includes(method) || !Number.isFinite(Date.parse(at))) throw new Error('Informe como a taxa foi recebida.');
  return [...(delivery.redelivery_fee_receipts || []), { attempt_id: delivery.redelivery_request!.attempt_id, amount_cents: due, method, received_at: at }];
}

/** F05/F06 — conclusão operacional não quita dinheiro nem forma não confirmada.
 * Pix na entrega preserva a confirmação bilateral existente; antecipado, plataforma,
 * recebimento já registrado e "receber depois" nunca são alterados aqui. */
export function completionReceiptPatch(delivery: Delivery, at: string): Partial<Delivery> | null {
  if (delivery.deferred_payment || isPlatformManagedPayment(delivery) || deriveDeliveryPaymentState(delivery) === 'paid') return null;
  // Pix antecipado do Site só é quitado pela confirmação do pagamento, nunca pela baixa.
  if (delivery.source_system === 'dfl_site' && delivery.site_pix_moment === 'antecipado') return null;
  // Dinheiro e formas não confirmadas permanecem pendentes até confirmação humana explícita.
  if (delivery.payment_method !== 'pix' || delivery.payment_splits?.length) return null;
  return { is_paid: true, payment_state: 'paid', completion_receipt_at: at };
}

/** A baixa de um Pix na entrega de pedido do Site confirma o recebimento: o aviso ao Site segue a mesma
 * autoridade da confirmação explícita (registro atômico, sem duplicar, com nova tentativa até o retorno).
 * Só quando o pedido sustenta esse registro; o antecipado é barrado antes, em completionReceiptPatch. */
export function sitePixConfirmedByCompletion(delivery: Delivery): boolean {
  if (delivery.source_system !== 'dfl_site' || delivery.payment_method !== 'pix' || delivery.payment_splits?.length) return false;
  const cents = Math.round(Number(delivery.customer_charge ?? delivery.value) * 100);
  return Boolean(delivery.external_order_id) && Number.isSafeInteger(cents) && cents > 0 && sitePixCommerciallyCompatible(delivery);
}

/** O que ficou com o entregador na porta. A baixa automática da conclusão não apaga o dinheiro que ele
 * precisa devolver; confirmação explícita anterior e "receber depois" não passam pela mão dele. */
export function courierCustodyState(delivery: Delivery): DeliveryPaymentState {
  if (!delivery.completion_receipt_at || delivery.is_paid !== true || isPlatformManagedPayment(delivery)) return deriveDeliveryPaymentState(delivery);
  if (delivery.fulfillment_mode === 'external_delivery') return 'pending';
  return deriveDeliveryPaymentState({ ...delivery, is_paid: false, payment_state: undefined });
}
