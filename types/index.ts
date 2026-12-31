export type PaymentMethod = 'dinheiro' | 'pix' | 'cartao_credito' | 'cartao_debito' | 'cartao';

export type DeliveryPaymentState =
  | 'paid'
  | 'collect_on_delivery'
  | 'pending'
  | 'platform_managed';
export type RouteStatus = 'aberta' | 'fechada';
export type OrderOrigin = 'ifood' | 'food99' | 'keeta' | 'loja';
export type IntegrationSourceSystem = 'dfl_site' | 'dfl_entregas';
export type FulfillmentMode = 'delivery' | 'external_delivery' | 'pickup' | 'counter';
export type LogisticsProvider = 'dfl' | 'ifood' | 'food99' | 'keeta' | 'customer';
export type PaymentRuleType = 'fixed' | 'per_delivery' | 'fixed_plus_variable';
export type MotoboyType = 'fixo' | 'avulso';
export type FuelType = 'gasolina_comum' | 'gasolina_aditivada' | 'etanol' | 'diesel' | 'outro';

export interface Fueling {
  id: string;
  occurred_at: string;
  fuel_type: FuelType;
  total_amount: number;
  liters?: number;
  price_per_liter?: number;
  odometer_km?: number;
  station?: string;
  vehicle_label?: string;
  motoboy_id?: string;
  motoboy_name?: string;
  observation?: string;
  created_at?: string;
  updated_at?: string;
}

export type StockSupplyStatus = 'solicitado' | 'em_compra' | 'recebido' | 'conferido';
export type StockSupplyUnit = 'un' | 'kg' | 'g' | 'l' | 'ml' | 'cx' | 'pct' | 'fardo';

export type StockSupplierType = 'supermercado' | 'embalagens' | 'acougue' | 'gas' | 'hortifruti' | 'distribuidor' | 'padaria' | 'motoboy' | 'outro';

export interface StockSupplier {
  id: string;
  name: string;
  type: StockSupplierType;
  active: boolean;
  phone?: string;
  address?: string;
  maps_link?: string;
  avatar?: string;
  observation?: string;
  created_at: string;
  updated_at: string;
}

export interface StockProductPresentation {
  id: string;
  label: string;
  purchase_unit: StockSupplyUnit;
  conversion_quantity: number;
  active: boolean;
}

/** Product-only source evidence; no receipt photo or complete fiscal text. */
export type StockReceiptCodeKind = 'gtin' | 'supplier' | 'unverified';
export interface StockReceiptLine {
  lines: number[];
  name: string;
  code?: string;
  code_kind?: StockReceiptCodeKind;
  unit: StockSupplyUnit;
  quantity: number;
  unit_price_10000: number;
  gross_cents: number;
  discount_cents: number;
  surcharge_cents: number;
  total_cents: number;
}
export interface StockReceiptEvidence {
  lines: number[];
  quantity: number;
  unit: StockSupplyUnit;
  totalCents: number;
  sources?: StockReceiptLine[];
  supplier_id?: string;
}
export interface StockSupplyItem {
  receipt_evidence?: StockReceiptEvidence;
  id: string;
  name: string;
  quantity: number;
  unit: StockSupplyUnit;
  unit_price?: number;
  total_price?: number;
  observation?: string;
  stock_product_id?: string;
  presentation_id?: string;
  presentation_label?: string;
  purchase_quantity?: number;
  purchase_unit?: StockSupplyUnit;
  conversion_quantity?: number;
  purchase_unit_price?: number;
}

/** Document evidence, not an independent payment or stock ledger. */
export interface StockReceiptDocument {
  recognized_cents: number;
  selected_cents: number;
  declared_total_cents: number | null;
  declared_gross_cents: number | null;
  document_discount_cents: number;
  document_surcharge_cents: number;
  item_discount_cents: number;
  item_surcharge_cents: number;
  unrecognized_count: number;
  /** Digest of a checksum-valid, explicitly labeled access key; never the raw key. */
  fiscal_key_digest?: string;
  reviewed_products_cents?: number;
  review_reason?: string;
}
export interface StockSupply {
  receipt_document?: StockReceiptDocument;
  id: string;
  occurred_at: string;
  status: StockSupplyStatus;
  items: StockSupplyItem[];
  products_amount: number;
  transport_amount?: number;
  freight_kind?: 'legacy' | 'motoboy' | 'uber';
  freight_motoboy_id?: string;
  freight_motoboy_name?: string;
  freight_posting_id?: string;
  freight_posted_at?: string;
  freight_operational_date?: string;
  collection_payment_state?: 'unknown' | 'paid' | 'pay_on_pickup';
  collection_payment_amount?: number;
  collection_corrections?: {at:string;actor_uid:string;reason:string;previous_fee:number;next_fee:number;removed?:boolean}[];
  other_costs?: number;
  total_amount: number;
  supplier?: string;
  supplier_id?: string;
  payment_method?: PaymentMethod;
  purchaser_name?: string;
  purchaser_id?: string;
  observation?: string;
  received_at?: string;
  checked_at?: string;
  shopping_started_at?: string;
  shopping_completed_at?: string;
  stock_integrated_at?: string;
  stock_reversed_at?: string;
  created_at: string;
  updated_at: string;
}

export type OperationalExpenseType = 'motoboy' | 'frete' | 'manutencao' | 'taxa' | 'alimentacao' | 'servico' | 'material' | 'outro';

export type MotoboySettlementAdjustmentDirection = 'deduction' | 'addition';

export interface MotoboySettlementCategory {
  id: string;
  label: string;
  direction: MotoboySettlementAdjustmentDirection;
  position: number;
  custom?: boolean;
}

export interface MotoboySettlementAdjustment {
  id: string;
  stock_supply_id?: string;
  kind: 'meal' | 'advance' | 'fuel' | 'consumption' | 'tip' | 'extra_fee' | 'gratification' | 'extra_service' | 'bread_pickup' | 'addition' | 'other' | 'custom';
  direction?: MotoboySettlementAdjustmentDirection;
  category_id?: string;
  category_label?: string;
  description: string;
  amount: number;
}

export type MotoboyAdjustmentStatus = 'pending' | 'cancelled' | 'incorporated';

export interface MotoboyAdjustment extends MotoboySettlementAdjustment {
  /** Identidade física verificável; preenchida somente após autorização manual. */
  return_delivery_id?: string;
  return_visit_id?: string;
  return_attempt_id?: string;
  motoboy_id: string;
  motoboy_name: string;
  operational_date: string;
  status: MotoboyAdjustmentStatus;
  author_uid?: string;
  author_name?: string;
  settlement_source_id?: string;
  incorporated_at?: string;
  cancelled_at?: string;
  cancelled_by_uid?: string;
  created_at: string;
  updated_at: string;
}

export interface OperationalExpense {
  id: string;
  occurred_at: string;
  type: OperationalExpenseType;
  description: string;
  amount: number;
  motoboy_id?: string;
  motoboy_name?: string;
  source_kind?: 'motoboy_settlement' | 'manual';
  source_id?: string;
  operational_date?: string;
  schema_version?: number;
  closed_by_uid?: string;
  closed_by_name?: string;
  settlement_gross_amount?: number;
  /** Correções de taxa Uber vinculada; histórico append-only da transação de compra/despesa. */
  freight_corrections?: Array<{previous_amount:number;next_amount:number;reason:string;at:string;actor_uid:string;actor_name?:string}>;
  /** Valor financeiro do acerto depois de ajustes reais, sem compensar dinheiro das entregas. */
  settlement_net_payable?: number;
  settlement_excess_deductions?:number;
  settlement_prior_store_credit?:number;
  settlement_prior_motoboy_credit?:number;
  settlement_balance_disposition?:'zero'|'settled'|'carry_forward';
  settlement_cash_conference_confirmed?:boolean;
  /** Valor efetivamente transferido entre loja e motoboy no fechamento de caixa. */
  settlement_cash_balance?: number;
  settlement_adjustments?: MotoboySettlementAdjustment[];
  settlement_delivery_count?: number;
  /** Snapshot of Rota 0 services counted by fixed contract, without extra freight addition. */
  settlement_included_collection_ids?: string[];
  settlement_remunerable_count?: number;
  settlement_driver_rule?: {type?:MotoboyType; payment_rule?:MotoboyPaymentRule};
  settlement_route_count?: number;
  /** Valor líquido das vendas em dinheiro que pertence à loja. */
  settlement_cash_collected?: number;
  /** Dinheiro bruto recebido dos clientes, antes do troco. */
  settlement_cash_tendered?: number;
  /** Total físico que ficou sob responsabilidade do motoboy. */
  settlement_cash_in_hand?: number;
  /** Troco devolvido aos clientes nas entregas. */
  settlement_cash_change?: number;
  /** Parcela do dinheiro físico recebido efetivamente entregue à loja. */
  settlement_cash_handed_over_amount?: number;
  settlement_cash_retained?: number;
  settlement_store_credit?: number;
  settlement_motoboy_credit?: number;
  /** Só transporta o saldo quando o caixa não foi quitado neste fechamento. */
  settlement_carry_forward?: boolean;
  settlement_direction?: 'store_credit' | 'motoboy_credit' | 'settled';
  settlement_cash_handed_over?: boolean;
  /** Caixa separado, compensação da diária ou conferência manual. */
  settlement_strategy?: 'separate' | 'offset' | 'manual';
  observation?: string;
  created_at: string;
  updated_at: string;
}

export type TeamMemberRole = 'administracao' | 'compras' | 'cozinha' | 'atendimento' | 'entrega' | 'outro';

export interface TeamMember {
  id: string;
  name: string;
  /** Mesma pessoa no cadastro de motoboys; vínculo explícito e reversível. */
  motoboy_id?: string;
  role: TeamMemberRole;
  phone?: string;
  photo_url?: string;
  avatar?: string;
  active: boolean;
  observation?: string;
  created_at: string;
  updated_at: string;
}

export type StockMovementType = 'entrada' | 'saida' | 'perda' | 'ajuste' | 'contagem';

export interface StockProduct {
  id: string;
  name: string;
  category?: string;
  unit: StockSupplyUnit;
  current_quantity: number;
  minimum_quantity: number;
  ideal_quantity?: number;
  /** Dias normalmente necessários entre decidir comprar e o item chegar. */
  lead_time_days?: number;
  average_cost?: number;
  active: boolean;
  observation?: string;
  last_counted_at?: string;
  icon?: string;
  color?: string;
  presentations?: StockProductPresentation[];
  /** EAN/UPC/Code128 cadastrado pelo operador; nao consulta base externa. */
  barcode?: string;
  /** Quantas unidades avulsas existem na embalagem-base de cadastros legados. */
  loose_units_per_package?: number;
  created_at: string;
  updated_at: string;
}

export interface StockMovement {
  id: string;
  product_id: string;
  product_name: string;
  type: StockMovementType;
  quantity: number;
  balance_before: number;
  balance_after: number;
  unit_cost?: number;
  reason?: string;
  /** Rastreabilidade de baixas sugeridas pela operação, sem nova consulta. */
  source_kind?: 'delivery_beverage_review' | 'delivery_beverage_auto';
  source_delivery_ids?: string[];
  source_labels?: string[];
  source_confidence?: 'alta' | 'media';
  supply_id?: string;
  team_member_id?: string;
  team_member_name?: string;
  team_member_photo_url?: string;
  presentation_id?: string;
  presentation_label?: string;
  presentation_quantity?: number;
  presentation_unit?: StockSupplyUnit;
  conversion_quantity?: number;
  occurred_at: string;
  created_at: string;
}

export interface MotoboyPaymentRule {
  type: PaymentRuleType;
  fixed_amount?: number;
  delivery_fee?: number;
  threshold?: number;
  extra_fee?: number;
  /** Valor opcional por retorno físico confirmado; tentativas não são pagas automaticamente. */
  redelivery_fee?: number;
}

export interface Route {
  id: string;
  name: string;
  status: RouteStatus;
  motoboy_name: string;
  motoboy_id?: string;
  assembly_member_id?: string;
  assembly_member_name?: string;
  /** Ordem das paradas só desta rota; sem valor, vale a preferência da Loja. */
  ordering_mode?: 'manual' | 'smart';
  created_by_uid?: string;
  departure_time?: string; // Legado: novas rotas usam started_at como saída real
  started_at?: string;
  started_by_uid?: string;
  started_by_name?: string;
  started_by_email?: string;
  /** R266: confirmação da rota para saída, sem alterar preparo comercial. */
  departure_ready_at?: string | null;
  departure_ready_by_uid?: string | null;
  departure_ready_signature?: string | null;
  departure_ready_count?: number;
  /** Confirmed task fingerprints, never a substitute for the full departure CAS. */
  departure_task_receipts?: Partial<Record<"packages"|"beverages"|"card"|"cash"|"instructions",string>> | null;
  /** O que foi copiado por último para o motoboy (rota completa ou atualizações). */
  shared_snapshot?: import('@/lib/operation/route-updates').SharedRouteSnapshot | null;
  departure_ready_revision?: number;
  departure_ready_revoked_at?: string | null;
  departure_ready_last_confirmed_at?: string | null;
  /** Internal Entregas confirmation identity; not a public integration event. */
  departure_operation_id?: string;
  end_time?: string;
  reopened_at?: string;
  auto_closed_at?: string;
  change_money: number;
  drinks_summary?: string;
  created_at?: string;
  /** Competência imutável da operação; eventos após meia-noite continuam neste dia. */
  operational_date?: string;
  updated_at?: string;
}

export interface SiteOrderAddonSnapshot {
  id?: string;
  name: string;
  price: number;
}

/** Composição por lanche informada pelo Site. Vale para CADA um dos `quantity` combos da linha.
 * `unassigned` são porções sem lanche definido: a divisão nunca é presumida. */
export interface SiteUnitComposition {
  version: 1;
  sandwichesPerCombo: number;
  units: { unit: number; name: string; added: { id: string; name: string; quantity: number }[]; removed: string[] }[];
  unassigned: { id: string; name: string; quantity: number }[];
}

export type PreparationReviewTask = {id:string; kind:'added'|'removed'|'legacy'; item_key:string; label:string; details?:string[]};

export interface SiteOrderItemSnapshot {
  composition?: SiteUnitComposition;
  compositionSnapshotVersion?: 2;
  compositionMissingCount?: number;
  components?: {id:string;name:string;quantity:number;category:string|null;origin:string|null;note:string|null}[];
  id?: string;
  name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  selected_addons: SiteOrderAddonSnapshot[];
  observation?: string;

  // Snapshot rico preservado do pedido do DFL Site.
  unitPrice?: number;
  lineTotal?: number;
  detailsTitle?: string | null;
  detailsItems?: string[];
  includedExtras?: string | null;
  selectedAddons?: SiteOrderAddonSnapshot[];
}

export interface SiteOrderCommercialSnapshot {
  order_note?: string;
  schema_version: 1;
  items: SiteOrderItemSnapshot[];
  subtotal: number;
  delivery_fee: number;
  discount: number;
  coupon_code?: string;
  reward_id?: string;
  total: number;
  payment_method_raw: string;
  change_for?: number;
  scheduled: boolean;
}

export interface SiteOrderTimelineEntry {
  event_id: string;
  status: string;
  occurred_at: string;
}

export interface Delivery {
  /** Recebimento registrado pela própria conclusão (padrão); distinto de confirmação explícita anterior. */
  completion_receipt_at?: string;
  deferred_payment?: DeferredPayment;
  /** Exceção justificada: entrega confirmada de um pedido que tinha voltado. */
  return_handover?: import('@/lib/operation/returned-handover').ReturnHandover;
  /** O Site informou finalização enquanto o pedido estava na loja; exige conferência. */
  site_finalized_while_returned?: { attempt_id: string; at: string } | null;
  /** L28: fatos combinados com o cliente no Site; ver parseSiteAgreement em lib/integration/site-order.ts. */
  site_agreement?: import('@/lib/integration/site-order').SiteAgreement;
  id: string;
  /** Local operational destination at explicit link confirmation; historical, never inferred from an address. */
  selected_place?: import('@/lib/operation/delivery-form-draft').DeliveryPlaceSelection;
  route_id: string;
  /** Local operational competence, recorded from a confirmed opening receipt.
   * Commercial timestamps and platform identities are unchanged. */
  operational_shift_date?: string;
  operational_shift_opened_at?: string;
  /** Reatribuições de rota confirmadas e auditáveis; até 20 eventos por pedido. */
  route_transfer_audit?: import('@/lib/operation/route-stop-transfer-policy').StopTransferAudit[];
  fulfillment_mode?: FulfillmentMode; // legado sem campo = delivery
  /** Responsável físico pela entrega. Ausente em registros legados = DFL. */
  logistics_provider?: LogisticsProvider;
  /** Entrega feita pela plataforma com pagamento recebido pela loja. Ausente = plataforma. */
  receipt_authority?: 'store' | 'platform' | null;
  /** Forma que a plataforma informou, só como registro: não é recebimento da loja nem cobrança. */
  platform_informed_method?: PaymentMethod | null;
  /** Correção rastreável de um recebimento registrado por engano como sendo da loja. */
  receipt_correction?: { at: string; actor_uid: string; previous_payment_method: PaymentMethod | null; previous_payment_state: DeliveryPaymentState | null; previous_is_paid: boolean };
  /** Modalidade corrigida depois da baixa: guarda o que estava lançado. Dinheiro e baixa não mudam. */
  classification_correction?: { at: string; actor_uid: string; previous_fulfillment_mode: FulfillmentMode | null; previous_logistics_provider: string | null; previous_route_id?: string | null; settlement_recorded?: boolean };
  /** Prontidão real da retirada; não equivale à conclusão. */
  pickup_ready_at?: string | null;
  /** Etapas de cozinha confirmadas manualmente, nunca deduzidas pela saída da rota. */
  preparation_started_at?: string | null;
  /** Itens do pedido já separados na cozinha (chaves de lib/preparation-checklist); apoio visual, não altera o fluxo. */
  preparation_checklist?: string[];
  /** Site commercial revision after preparation started; acknowledgement belongs only to this event. */
  preparation_review?: {event_id:string; occurred_at:string; added:number; removed:number; tasks?: PreparationReviewTask[]; acknowledged_at?:string};
  preparation_ready_at?: string | null;
  stop_group_id?: string;
  customer_charge?: number;
  ifood_subsidy?: number;
  order_id?: string;
  ifood_id?: string;

  /**
   * Origem TÉCNICA de um registro integrado.
   *
   * Não substitui `origin`:
   * - origin = canal/comercial (loja | ifood)
   * - source_system = sistema que originou tecnicamente o registro
   *
   * Entregas locais/legadas continuam válidas sem este campo.
   */
  source_system?: IntegrationSourceSystem;

  /**
   * ID do pedido no sistema externo.
   *
   * Para DFL Site:
   * corresponde ao ID de Pedidos/{id}.
   *
   * Não reutilizamos `order_id`, pois esse campo já participa
   * do domínio operacional/iFood existente.
   */
  external_order_id?: string;

  /**
   * Versão do contrato do pedido recebido do sistema externo.
   * Ex.: orderSchemaVersion do DFL Site.
   */
  external_order_schema_version?: number;
  /** Snapshot comercial somente-leitura recebido do DFL Site. */
  site_commercial_revision_fence?: {orderId:string;eventId:string;revision:number;baseCents:number;nextCents:number}|null;
  site_commercial_revision_ref?: {revision:number;eventId:string};
  site_order_commercial?: SiteOrderCommercialSnapshot;
  site_contact_revision?: string;
  site_contact_corrected_at?: string;
  site_contact_consent?: boolean;
  site_order_status?: string;
  site_pix_moment?: 'antecipado' | 'entrega';
  site_order_status_updated_at?: string | null;
  site_order_accepted_at?: string;
  site_order_last_event_at?: string;
  site_order_last_event_id?: string;
  /** Histórico compacto e idempotente dos estados enviados pelo Site. */
  site_order_timeline?: SiteOrderTimelineEntry[];
  site_order_items?: SiteOrderItemSnapshot[];
  site_order_subtotal?: number;
  site_order_delivery_fee?: number;
  /** Taxa de entrega informada no lançamento: ausente = não informada; 0 = grátis. Parte de `value`. */
  charged_delivery_fee?: number;
  site_order_discount?: number;
  site_order_coupon?: string | null;
  site_order_campaign_origin?: string | null;
  site_order_reward_id?: string | null;

  origin: OrderOrigin;
  /** Explicit operator-confirmed commercial channel; external origin remains loja. */
  manual_commercial_channel?: 'whatsapp' | null;
  confirmation_code?: string;
  customer_id: string;
  value: number;
  is_paid: boolean;
  /** Null means no DFL collection method applies; legacy records remain unchanged. */
  payment_method: PaymentMethod | null;
  /** Partes de pagamento validadas em centavos. Ausente nos pedidos legados. */
  payment_splits?: import('@/lib/delivery-payment-split').DeliveryPaymentPart[];
  /**
   * Estado financeiro operacional explícito.
   * Registros legados continuam válidos: a camada financeira deriva o estado
   * a partir de is_paid + payment_method quando este campo não existir.
   */
  payment_state?: DeliveryPaymentState;
  change_for?: number;
  address_string: string;
  maps_link: string;
  observation?: string;
  /** Descrição opcional, apenas do pedido manual da loja; não substitui observação ou bebidas. */
  manual_order_items?: string;
  /** Visitas físicas de retorno confirmadas: independentes do valor do pedido e de tentativas. */
  redelivery_visits?: import('@/lib/delivery-return-visits').DeliveryReturnVisit[];
  /** Registro persistido de tentativa, independente de baixa e confirmação externa. */
  delivery_attempts?: import('@/lib/delivery-attempts').DeliveryAttempt[];
  /** Devolvido fisicamente a loja, sem baixa, venda nova ou cancelamento. */
  return_to_store?: import('@/lib/operation/return-to-store').DeliveryReturnToStore | null;
  /** Pedido de nova tentativa feito pelo cliente; só o servidor recebe e a loja decide. */
  redelivery_request?: import('@/lib/operation/redelivery-request').RedeliveryRequest | null;
  /** Destinos anteriores quando uma nova tentativa trouxe ponto ou referência melhores. */
  destination_history?: import('@/lib/operation/redelivery-destination').DestinationSnapshot[];
  /** Recebimentos confirmados da taxa de nova tentativa; o valor original do pedido não muda. */
  redelivery_fee_receipts?: import('@/lib/delivery-finance').RedeliveryFeeReceipt[] | null;
  redelivery_fee_sync_pending?: boolean;
  /** Encerramento humano de um retorno, com o reembolso anotado quando o pedido estava pago. */
  redelivery_closure?: import('@/lib/operation/redelivery-closure').RedeliveryClosure | null;
  /** DS23: cancelamento feito no Entregas (pedido preservado). */
  site_order_cancelled_at?: string;
  order_cancellation?: import('@/lib/operation/order-cancellation').OrderCancellation | null;
  /** V31: opcionais e separados das observações; o endereço continua sendo a autoridade da parada. */
  address_complement?: string;
  address_reference?: string;
  /** L09: visita logística comum (mesmo prédio). Só organiza a sequência: parada, pagamento e remuneração seguem por pedido/endereço. Vazio desfaz. */
  visit_group_id?: string;
  /** Reinserção após devolução: a nova saída informa qual tentativa ela retoma. */
  redispatch?: { after_attempt_id: string; at: string } | null;
  drinks?: string;
  /** Explicit local catalog selections; legacy drinks text retains commercial authority. */
  drinks_catalog_links?: import('@/lib/operation/beverage-normalization').BeverageCatalogLink[];
  /** A edição humana de Bebidas prevalece sobre projeções posteriores do Site. */
  drinks_manual_override?: boolean;
  drinks_manual_override_at?: string;
  /** Último texto calculado do Site, mantido para auditoria sem apagar a correção humana. */
  site_order_drinks_snapshot?: string;
  completed?: boolean;
  order_index?: number;
  order_locked?: boolean;
  order_source?: 'manual' | 'smart';
  order_updated_at?: string;
  /** Evidence of actual optimization, scoped to this route. */
  order_smart_route_id?: string;
  is_urgent?: boolean;
  phone?: string;
  notify_whatsapp?: boolean;
  /** Autorização explícita pós-MSG-M1 para mensagens automáticas; legado não autoriza. */
  manual_messaging_opt_in_v1?: boolean;
  /** Revision of the order-scoped contact/consent, not the customer's identity. */
  manual_contact_revision?: string;
  pix_confirmation_notify_requested?: boolean;
  manual_pix_confirmed_at?: string;
  site_pix_key_copied_at?: string;
  site_pix_informed_at?: string;
  site_payment_confirmed_at?: string;
  site_payment_confirmation_event_id?: string;
  /** FIN01: immutable local payment conversion evidence; Site ACK is separate. */
  site_cash_pix_conversion_v1?: {previous_method:string;previous_change_for:number|null;confirmed_at:string;amount_cents:number};
  site_cash_pix_ack_event_id?: string;
  customer_name?: string;
  /** Preserva a venda, mas exclui ranking/recorrência de cliente. */
  exclude_customer_metrics?: boolean;
  /** Fora de indicadores e inteligência; histórico bruto e caixa intactos. */
  exclude_from_reports?: boolean;
  /** Pedido criado pelo proprietário para teste; nunca entra em métricas de cliente. */
  developer_test?: boolean;
  /** Contexto explícito quando a identidade do proprietário/loja é usada no pedido. */
  owner_order_context?: 'customer' | 'owner_test' | 'owner_provisional' | 'store_pickup';
  external_customer_id?: string;
  customer_email?: string;
  createdAt?: string; // Campo legado ainda lido pelos relatórios atuais
  created_at?: string;
  completed_at?: string;
  /** Fila explícita de projeção analítica; evita varrer o histórico inteiro. */
  analytics_sync_pending?: boolean;
  analytics_sync_requested_at?: string;
  analytics_synced_at?: string;
  /**
   * Retirada excepcional da fila operacional.
   * Não significa entrega concluída e não apaga o histórico comercial.
   */
  operational_dismissed_at?: string;
  operational_dismissal_reason?: string;
  operational_dismissal_source?: 'manual';
  operational_completion_source?: 'dfl_site' | 'dfl_entregas';
  /** Internal receipt identity for a Site order completed in Entregas. */
  completion_operation_id?: string;
  operational_completion_pending_route?: boolean;
  /** R18: durable obligation, cleared only by authenticated terminal ACK. */
  site_completion_sync_pending?: boolean;
  /** Reserva de planejamento; nunca indica saida nem vinculo operacional. */
  planned_route_id?: string | null;
  planned_route_at?: string | null;
  scheduled_for?: string | null;
  scheduled_label?: string | null;
  schedule_window_minutes?: number | null;
  schedule_release_at?: string | null;
  updated_at?: string;
}

export interface CustomerPhone { id: string; number: string; label?: string; primary?: boolean; }
export interface CustomerAddress { id: string; address: string; neighborhood?: string; maps_link?: string; reference?: string; label?: string; primary?: boolean; }

/** Escopos independentes (EN02/EN24). Cliente = permanente; endereço = destino; pedido = exclusivo. */
export type CustomerRelationshipScope = 'customer' | 'address' | 'order';
export interface CustomerRelationshipNote {
  id: string;
  scope: CustomerRelationshipScope;
  text: string;
  created_at: string;
  /** Obrigatório no escopo address; o vínculo é o ID do destino, nunca o texto do endereço. */
  address_id?: string;
  /** Texto do destino no momento do registro. IDs de endereço legados são posicionais: se o texto atual
   *  do destino com esse ID for outro, a nota não acompanha o novo endereço (mesmo padrão de address_snapshot dos locais). */
  address_snapshot?: string;
  /** Obrigatório no escopo order. */
  delivery_id?: string;
  actor_uid?: string;
}

export type CustomerReviewState = 'normal' | 'observacao' | 'revisado';
export type CustomerReviewCategory = 'positive' | 'informative' | 'attention';
export interface CustomerOperationalReviewEvent {
  id: string;
  state: CustomerReviewState;
  /** Categoria factual independente do estado da revisão. Ausente nos registros legados. */
  category?: CustomerReviewCategory;
  reason: string;
  actor_uid: string;
  occurred_at: string;
  related_delivery_id?: string;
}
export interface CustomerOperationalReview {
  state: CustomerReviewState;
  reason: string;
  changed_at: string;
  changed_by_uid: string;
  events: CustomerOperationalReviewEvent[];
}

/** Recebimento de um pedido combinado para depois. Valores em centavos; `id` é a chave de idempotência. */
export interface DeferredReceipt { id: string; cents: number; at: string; actor_uid: string }
/** Pedido concluído para receber depois, por autorização individual do cliente. Interno: nunca vai ao Site, Bão ou BOT. */
export interface DeferredPayment { at: string; actor_uid: string; customer_id: string; receipts: DeferredReceipt[];
  /** Previsão combinada (data civil AAAA-MM-DD). Não altera o pedido. */
  due_date?: string | null;
  /** Previsões anteriores, preservadas a cada renegociação. */
  due_history?: { date: string; replaced_at: string }[];
  /** Autorização excepcional só deste pedido, acima do limite. Não altera o limite do cliente. */
  limit_override?: { at: string; actor_uid: string; limit_cents: number; balance_before_cents: number; order_cents: number } }

export interface Customer {
  id: string;
  /** Alias preservado para auditoria e reversão; não é cadastro ativo. */
  merged_into?: string;
  identity_merge_id?: string;
  name: string;
  /** Outros nomes já confirmados pelo dono para esta pessoa; o nome escolhido continua sendo `name`. */
  name_aliases?: string[];
  phone?: string;
  phones?: CustomerPhone[];
  addresses?: CustomerAddress[];
  /** Não participa de rankings e memória de clientes; vendas seguem reais. */
  exclude_from_rankings?: boolean;
  /** Exclui os pedidos deste cadastro só das projeções gerais. */
  exclude_from_analytics?: boolean;
  internal_owner_verified?: boolean;
  origin?: OrderOrigin;
  neighborhood?: string;
  address?: string;
  maps_link?: string;
  /** Observação permanente do CLIENTE (legado). Nunca copiada de pedidos. */
  observation?: string;
  /** Histórico por escopo (cliente / endereço / pedido), máximo 200 registros. */
  relationship_notes?: CustomerRelationshipNote[];
  last_confirmation_code?: string;
  /** Revisão humana registrada em transação. Nunca representa score de fraude. */
  operational_review?: CustomerOperationalReview;
  avatar?: string;
  createdAt?: string;
  updated_at?: string;
  orderCount?: number;
  totalSpent?: number;
  /** Preferência financeira privada; ausente = não pode receber depois. Nunca herdada em união de cadastros. */
  receivable_authority?: { allowed: boolean; updated_at: string; actor_uid: string;
    /** Limite em centavos; ausente ou nulo = sem limite definido. */
    limit_cents?: number | null;
    /** Lembretes: preferência guardada para a integração futura. Nada é enviado hoje. */
    reminders?: boolean; reminder_interval_days?: 0 | 2 | 3 | 7;
    /** Serializa concessões feitas ao mesmo tempo em aparelhos diferentes. */
    revision?: number };
}

export interface Motoboy {
  id: string;
  name: string;
  active: boolean;
  type?: MotoboyType;
  avatar?: string;
  payment_rule?: MotoboyPaymentRule;
  /** false = não abrir pendência de diária/acerto. Ausente = comportamento legado. */
  settlement_required?: boolean;
  internal_owner_verified?: boolean;
  /** Responsavel por confirmar no portal: ausente = loja (legado). */
  ifood_confirmation_mode?: 'store' | 'motoboy';
  /** Compacta por padrao; orientada para entregador em treinamento. Nao muda quem confirma no iFood. */
  message_detail_mode?: 'compact' | 'guided';
  createdAt?: string;
  updated_at?: string;
}

export type IfoodPendingConfirmationStatus = 'pending' | 'resolved';

export interface IfoodPendingConfirmation {
  id: string;
  order_id?: string;
  ifood_id?: string;
  confirmation_code?: string;
  customer_name?: string;
  value?: number;
  note?: string;
  status?: IfoodPendingConfirmationStatus;
  resolved_at?: string;

  // Vínculo operacional. Pendências antigas continuam válidas sem estes campos.
  delivery_id?: string;
  route_id?: string;
  route_name?: string;
  source_kind?: 'route' | 'manual';

  created_at: string;
  updated_at: string;
}

export interface Shift {
  start: string;
  end: string;
}

export interface DaySchedule {
  active: boolean;
  shifts: Shift[];
}

export interface StorePause {
  id: string;
  start_date: string;
  end_date: string;
  reason?: string;
}

export interface HolidayOverride {
  date: string;
  active: boolean;
  shifts: Shift[];
}
