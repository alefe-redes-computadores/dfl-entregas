import { completionBlockedByReturn, RETURN_BLOCK_MESSAGE, siteDeparted } from './returned-handover';
import type { Delivery, MotoboyAdjustment, Route } from '@/types';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';

/** Mesmo conteúdo, independente da ordem dos campos (o servidor devolve outra ordem que a do aparelho).
 * Campo ausente, indefinido ou nulo no topo se equivalem. */
export function sameData(a: unknown, b: unknown): boolean {
  const text = (value: unknown) => JSON.stringify(value ?? null, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))) : item);
  return text(a) === text(b);
}

/** VI: a revision-only advance is admissible only if all other fields agree.
 * Non-plain values, unknown differences and legacy revisions fail closed. */
export function isRevisionOnlyAdvance(local: {updated_at?: unknown}, remote: {updated_at?: unknown}): boolean {
  if (typeof local.updated_at !== 'string' || typeof remote.updated_at !== 'string') return false;
  const before = Date.parse(local.updated_at), after = Date.parse(remote.updated_at);
  if (!Number.isFinite(before) || !Number.isFinite(after) || after <= before) return false;
  const equal = (a: unknown, b: unknown, depth = 0, root = false): boolean => {
    if (depth > 20) return false;
    if (a === null || b === null) return a === b;
    if (typeof a !== 'object' || typeof b !== 'object') {
      return typeof a !== 'function' && typeof a !== 'symbol' && typeof a !== 'bigint' && Object.is(a, b);
    }
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) return false;
    } else {
      const plain = (v: object) => {
        const proto = Object.getPrototypeOf(v);
        return proto === null || Object.getPrototypeOf(proto) === null;
      };
      if (!plain(a) || !plain(b)) return false;
    }
    if (Object.getOwnPropertySymbols(a).length || Object.getOwnPropertySymbols(b).length) return false;
    const keys = (v: object) => {
      const record = v as Record<string, unknown>;
      return Object.keys(record).filter(k => (!root || k !== 'updated_at') && record[k] !== undefined).sort();
    };
    const ka = keys(a), kb = keys(b);
    if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
    const av = a as Record<string, unknown>, bv = b as Record<string, unknown>;
    return ka.every(k => equal(av[k], bv[k], depth + 1));
  };
  return equal(local, remote, 0, true);
}

/** Expansion is client-only; sanitizeForFirebase explicitly excludes it.
 * No other local or remote field may be ignored. */
export function isDeliveryRevisionOnlyAdvance(local: Delivery & {is_expanded?:boolean},remote:Delivery & {is_expanded?:boolean}):boolean {
  const {is_expanded:localExpanded,...observed}=local;
  const {is_expanded:remoteExpanded,...persisted}=remote;
  if((localExpanded!==undefined&&typeof localExpanded!=='boolean')||(remoteExpanded!==undefined&&typeof remoteExpanded!=='boolean'))return false;
  return isRevisionOnlyAdvance(observed,persisted);
}

/** EF01: avisos que o Site grava no pedido (andamento, aceite, chave Pix copiada) e marcas de
 * sincronização. Nenhum muda valor, pagamento, itens, endereço, rota ou cancelamento. */
const SITE_NOTICE_FIELDS = ['site_order_status','site_order_timeline','site_order_accepted_at','site_order_status_updated_at',
  'site_order_last_event_id','site_order_last_event_at','site_order_drinks_snapshot','site_pix_key_copied_at','site_pix_informed_at','analytics_sync_pending','analytics_synced_at',
  'analytics_sync_requested_at','analytics_ack_event_id','analytics_ack_source_revision'] as const;
export function isSiteNoticeOnlyAdvance(local: Delivery & {is_expanded?:boolean},remote:Delivery & {is_expanded?:boolean}):boolean {
  if (local.source_system !== 'dfl_site' || isCancelledSiteDelivery(remote)) return false;
  const strip = (value: Delivery) => {
    const copy = { ...value } as unknown as Record<string, unknown>;
    for (const field of SITE_NOTICE_FIELDS) delete copy[field];
    return copy as unknown as Delivery;
  };
  return isDeliveryRevisionOnlyAdvance(strip(local), strip(remote));
}

/** Fim de linha do pedido no Site: deixa de ser simples andamento para quem monta e despacha rota. */
const SITE_ENDED = new Set(['finalizado','entregue','cancelado','recusado']);

/** R19 — o Site grava o andamento (aceito, em preparo, pronto) no pedido enquanto a tela está aberta.
 * Em rota (sair, reinserir, mover) essa é a única diferença admitida: devolve o pedido do servidor como
 * o que foi conferido. Qualquer outra diferença, ou pedido encerrado no Site, devolve o do aparelho e a
 * proteção de concorrência continua recusando. */
export function observedWithSiteNotices(local: Delivery, remote: Delivery | null | undefined): Delivery {
  if (!remote || remote.id !== local.id || !isSiteNoticeOnlyAdvance(local, remote)) return local;
  // Sem nenhum campo de aviso diferente não é andamento do Site: segue a regra estrita (R95).
  const before = local as unknown as Record<string, unknown>, after = remote as unknown as Record<string, unknown>;
  if (!SITE_NOTICE_FIELDS.some(field => !sameData(before[field] ?? null, after[field] ?? null))) return local;
  const status = String(remote.site_order_status || '').trim().toLowerCase();
  if (remote.site_order_status !== local.site_order_status && SITE_ENDED.has(status)) return local;
  return { ...remote, is_expanded: (local as { is_expanded?: boolean }).is_expanded } as Delivery;
}

/** Só os campos de aviso, para o aparelho não voltar a mostrar o andamento antigo depois de gravar. */
export function siteNoticeFields(remote: Delivery): Partial<Delivery> {
  const source = remote as unknown as Record<string, unknown>;
  return Object.fromEntries(SITE_NOTICE_FIELDS.filter(field => field in source).map(field => [field, source[field]])) as Partial<Delivery>;
}

/** Revisão esperada quando o único avanço foi aviso do Site: a do servidor. Caso contrário, a pedida. */
export function revisionAfterSiteNotices(local: Delivery | undefined, remote: Delivery, expected: string | null | undefined): string | null | undefined {
  if (!local || expected !== (local.updated_at ?? null)) return expected;
  const observed = observedWithSiteNotices(local, remote);
  return observed === local ? expected : observed.updated_at ?? null;
}

/** R95: chamadas críticas não podem sobrescrever o mesmo pedido alterado em outro aparelho.
 * Usado SOMENTE no commit de baixa, desfazer baixa ou mudança de rota.
 * A comparação não decide quem deve ganhar: se a versão divergiu, o operador sincroniza.
 */
export function assertRemoteDeliveryTransition(
  local: Delivery,
  remote: Delivery | null,
  updated: Partial<Delivery>,
  route: Route | null,
  requiresRoute: boolean,
): void {
  if (!remote || remote.id !== local.id) {
    throw new Error('Pedido ausente ou diferente no servidor. Sincronize antes de continuar.');
  }
  assertPreparationReviewTransition(remote,updated);
  // R19: andamento gravado pelo Site com a tela aberta não é mudança da operação.
  local = observedWithSiteNotices(local, remote);
  if (isCancelledSiteDelivery(remote)) {
    throw new Error('Pedido cancelado no Site. Sincronize antes de modificar.');
  }
  if (remote.route_id !== local.route_id || Boolean(remote.completed) !== Boolean(local.completed)) {
    throw new Error('Este pedido mudou de rota ou situação em outro aparelho. Atualize antes de continuar.');
  }
  // Baixa recusada porque o Site confirmou o Pix com a tela aberta: dizer o motivo, para não cobrar de novo.
  if (updated.completed === true && remote.site_payment_confirmed_at && !local.site_payment_confirmed_at) {
    throw new Error('O Site confirmou o Pix deste pedido agora. Confira o pagamento e dê a baixa de novo, sem cobrar.');
  }
  if (remote.updated_at && local.updated_at && remote.updated_at !== local.updated_at) {
    throw new Error('Este pedido foi atualizado em outro aparelho. Sincronize antes de salvar.');
  }
  if (updated.return_to_store === null && local.return_to_store && !sameData(local.return_to_store, remote.return_to_store || null)) {
    throw new Error('O retorno salvo está diferente do que aparece aqui. Confira e toque em reinserir de novo.');
  }
  if (requiresRoute && (!route || route.status !== 'aberta')) {
    throw new Error('A rota de destino não está mais aberta no servidor. Atualize a operação.');
  }
  if (updated.return_to_store) {
    const current = updated.return_to_store;
    if (!route || route.id !== current.route_id || (!route.started_at && !route.departure_time) ||
        remote.return_to_store || remote.completed === true ||
        (remote.delivery_attempts || []).length !== (local.delivery_attempts || []).length ||
        !updated.delivery_attempts?.some(item => item.id === current.attempt_id && item.route_id === current.route_id && item.physical_visit_confirmed === true)) {
      throw new Error('Retorno fisico nao comprovado no servidor. Sincronize antes de confirmar.');
    }
  }
  // Outro aparelho pode ter registrado o retorno depois que esta tela foi aberta.
  if (completionBlockedByReturn(remote, updated)) {
    throw new Error(RETURN_BLOCK_MESSAGE);
  }
  const isRetryAttempt = Boolean(remote.redispatch || updated.redispatch || remote.return_to_store);
  if (updated.completed === true && requiresRoute && route && !route.started_at && !route.departure_time && (isRetryAttempt || !siteDeparted(remote))) {
    throw new Error('A rota ainda não foi iniciada no servidor. Aguarde ou sincronize.');
  }
  if (updated.completed === true && requiresRoute && route && (remote.redispatch || updated.redispatch) && (!route.departure_ready_at || !route.departure_ready_signature)) {
    throw new Error('Confira o checklist da rota antes de concluir esta segunda tentativa.');
  }
}

/** Não fechar a rota com uma fotografia local alterada no meio da conferência. */
export function assertRouteClosureStable(
  routeId: string,
  originalRoute: Route,
  before: readonly Delivery[],
  routes: readonly Route[],
  deliveries: readonly Delivery[],
): void {
  const latestRoute = routes.find((item) => item.id === routeId);
  if (!latestRoute || latestRoute.status !== 'aberta' ||
      latestRoute.started_at !== originalRoute.started_at ||
      latestRoute.departure_time !== originalRoute.departure_time) {
    throw new Error('A rota mudou enquanto era conferida. Atualize antes de fechar.');
  }
  const after = deliveries.filter((item) => item.route_id === routeId);
  if (after.length !== before.length) {
    throw new Error('Os pedidos da rota mudaram durante a conferência. Revise antes de fechar.');
  }
  const byId = new Map(before.map((item) => [item.id, item] as const));
  for (const current of after) {
    const previous = byId.get(current.id);
    if (!previous || current.completed !== previous.completed ||
        current.updated_at !== previous.updated_at ||
        !sameData(current.return_to_store || null, previous.return_to_store || null) ||
        current.site_order_status !== previous.site_order_status) {
      throw new Error('Uma entrega mudou durante o fechamento. Atualize antes de concluir.');
    }
  }
}

/** O valor do acerto não pode ser calculado sobre um vale diferente do já salvo na nuvem. */
export function assertRemoteSettlementAdjustment(
  remote: MotoboyAdjustment,
  local: MotoboyAdjustment | undefined,
): void {
  if (!local || local.status !== 'pending' || remote.id !== local.id || remote.status !== 'pending' ||
      remote.amount !== local.amount ||
      (remote.direction || '') !== (local.direction || '') ||
      remote.kind !== local.kind ||
      remote.category_id !== local.category_id ||
      remote.stock_supply_id !== local.stock_supply_id ||
      remote.description !== local.description ||
      remote.motoboy_id !== local.motoboy_id ||
      remote.operational_date !== local.operational_date) {
    throw new Error('Vale ou acréscimo alterado em outro aparelho. Atualize o acerto antes de fechar.');
  }
}

/** Readiness and local handoff require the latest kitchen review. A delivery
 * already on the street must still be allowed to record physical completion. */
export function assertPreparationReviewTransition(delivery:Delivery,updated:Partial<Delivery>){
  if(!delivery.preparation_review||delivery.preparation_review.acknowledged_at)return;
  if(updated.preparation_ready_at||updated.pickup_ready_at||
    (updated.completed===true&&(delivery.fulfillment_mode==='pickup'||delivery.fulfillment_mode==='counter')))
    throw Error('Confira as alterações do preparo antes de registrar prontidão ou concluir.');
}
