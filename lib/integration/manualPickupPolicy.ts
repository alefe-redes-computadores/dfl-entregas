/** R301 — política pura para retirada MANUAL. Não dispara mensagens.
 * Pedido recebido e prontidão são fatos comerciais distintos; nenhum
 * deles equivale a entrega, pagamento ou retirada concluída.
 */
import { normalizeManualMessagePhone } from './manualMessagingPolicy';
import type { Delivery } from '@/types';

export type ManualPickupRecipientDecision =
  | { allowed: true }
  | { allowed: false; status: 'off' | 'skipped'; reason: string };

/** R303 / Site R38: valida somente destinatário da retirada manual v2.
 * Mensageria v1, comercial do Site e NEXT_STOP usam suas próprias políticas.
 * Nenhuma destas permissões envia mensagem ou altera flags.
 */
export function manualPickupRecipientAccess(
  env: Record<string, string | undefined>,
  phone: string,
): ManualPickupRecipientDecision {
  const off = (reason: string): ManualPickupRecipientDecision => ({allowed: false, status:'off', reason});
  const skipped = (reason: string): ManualPickupRecipientDecision => ({allowed: false, status:'skipped', reason});
  if (env.DFL_MANUAL_PICKUP_ENABLED !== 'true') return off('pickup_disabled');
  if (env.DFL_MANUAL_PICKUP_KILL_SWITCH !== 'false') return off('pickup_kill_switch');
  if (env.DFL_MANUAL_MESSAGING_ENABLED !== 'true') return off('manual_messaging_disabled');
  if (env.DFL_MANUAL_MESSAGING_KILL_SWITCH !== 'false') return off('manual_messaging_kill_switch');
  if (!/^55[1-9]\d{9,10}$/.test(phone)) return skipped('invalid_phone');
  const scope = env.DFL_MANUAL_PICKUP_SCOPE;
  if (scope === 'canary') {
    // O escopo histórico antigo permanece obrigatório SOMENTE no canário legado.
    if (env.DFL_MANUAL_MESSAGING_SCOPE !== 'canary') return off('canary_legacy_scope_mismatch');
    const pilot = env.DFL_MESSAGING_PILOT_PHONE_E164 || '';
    if (!/^55[1-9]\d{9,10}$/.test(pilot)) return off('pilot_not_configured');
    return phone === pilot ? {allowed: true} : skipped('not_pilot_phone');
  }
  if (scope === 'authorized_clients') {
    const raw = (env.DFL_MANUAL_PICKUP_APPROVED_PHONES_E164 || '').trim();
    const numbers = raw.split(',').map(v => v.trim()).filter(Boolean);
    if (numbers.length < 1 || numbers.length > 12 ||
        new Set(numbers).size !== numbers.length ||
        numbers.some(v => !/^55[1-9]\d{9,10}$/.test(v))) return off('approved_list_invalid');
    return numbers.includes(phone) ? {allowed: true} : skipped('not_authorized_phone');
  }
  if (scope === 'consented_customers') {
    return env.DFL_MANUAL_PICKUP_ROLLOUT_APPROVED === 'true'
      ? {allowed: true} : off('rollout_not_approved');
  }
  return off('pickup_scope_invalid');
}

export type ManualPickupReason = 'created' | 'preparing' | 'ready' | 'completed';
export type ManualPickupPlan =
  | { eligible: false; reason: string }
  | {
      eligible: true;
      eventType: 'order.created' | 'order.production' | 'order.ready' | 'order.pickup_completed';
      orderId: string;
      deliveryId: string;
      phone: string;
      customerName: string;
      occurredAt: string;
      payload: Record<string, string | number | boolean | Array<{name: string; quantity: number}>>;
    };

const text = (v: unknown) => typeof v === 'string' ? v.trim() : '';

/** R310: texto livre da Loja vira itens legiveis no template JA existente do worker.
 * Sem inferir valores, sem leitura extra, sem alterar pedidos do Site ou marketplaces.
 */
export function manualPickupItems(value: unknown): Array<{name: string; quantity: number}> {
  const clean = text(value).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').slice(0, 180).trim();
  if (!clean) return [];
  const segments = clean.split(/\s*;\s*|,\s*(?=\d{1,2}\s*(?:[x×]\s*)?\S)|\s+e\s+(?=\d{1,2}\s*(?:[x×]\s*)?\S)/i).map(s => s.trim()).filter(Boolean).slice(0, 8);
  return segments.flatMap(segment => {
    const m = /^(\d{1,2})\s*(?:[x×]\s*)?(.+)$/i.exec(segment);
    const count = m ? Number(m[1]) : 1;
    const name = (m && count >= 1 && count <= 50 ? m[2] : segment).replace(/[*_~`]/g, '').trim().slice(0, 150);
    return name ? [{name, quantity: count >= 1 && count <= 50 ? count : 1}] : [];
  });
}
const recent = (date: unknown, now: number, ttlMs: number) => {
  const stamp = Date.parse(text(date));
  return Number.isFinite(stamp) && stamp <= now + 30_000 && now - stamp <= ttlMs;
};

/** Marketplace pickups use the same ledger, but have a separate OFF-by-default rollout. */
export function isManualMarketplacePickup(d: Pick<Delivery,'origin'|'source_system'|'external_order_id'|'fulfillment_mode'|'logistics_provider'>): boolean {
  return ['ifood','food99','keeta'].includes(String(d.origin)) &&
    (!d.source_system || ['manual','dfl_entregas'].includes(String(d.source_system))) &&
    !text(d.external_order_id) && d.fulfillment_mode==='pickup' && d.logistics_provider==='customer';
}
export function planManualPickup(input: {
  delivery: Delivery;
  reason: ManualPickupReason;
  now: number;
  /** R309: somente piloto do dono previamente aprovado pelo servidor. OFF por padrao. */
  allowOwnerPilot?: boolean;
  allowMarketplacePickup?: boolean;
}): ManualPickupPlan {
  const { delivery: d, reason, now } = input;
  if (!/^dfl-[A-Za-z0-9-]{12,120}$/.test(d.id)) return {eligible: false, reason: 'invalid_delivery_id'};
  const marketplacePickup=isManualMarketplacePickup(d);
  if (d.source_system === 'dfl_site' || text(d.external_order_id) || (d.origin !== 'loja' && !(marketplacePickup&&input.allowMarketplacePickup===true)))
    return {eligible: false, reason: 'site_or_marketplace'};
  if (d.fulfillment_mode !== 'pickup' || (reason==='completed' ? d.completed!==true : d.completed===true) || d.operational_dismissed_at!=null || d.order_cancellation!=null || /cancel|reembols|devolv/.test(text(d.site_order_status).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()))
    return {eligible: false, reason: 'not_active_pickup'};
  if (d.notify_whatsapp !== true || d.manual_messaging_opt_in_v1 !== true)
    return {eligible: false, reason: 'no_explicit_consent'};
  // R309: DEV/teste continua bloqueado por padrao. A unica excecao e o
  // numero unico permitido pelo servidor da retirada manual; nunca outros
  // pedidos internos, marketplaces ou clientes. Mantem opt-in explicito.
  const ownerSelfPilot = input.allowOwnerPilot === true &&
    d.owner_order_context === 'owner_test' && d.developer_test === true;
  if ((d.developer_test === true || d.exclude_from_reports === true || Boolean(d.owner_order_context)) && (!ownerSelfPilot || marketplacePickup))
    return {eligible: false, reason: 'internal_or_test'};
  const phone = normalizeManualMessagePhone(d.phone);
  if (!phone) return {eligible: false, reason: 'invalid_phone'};

  const created = text(d.created_at || d.createdAt);
  const preparing = text(d.preparation_started_at);
  const ready = text(d.pickup_ready_at);
  const completed = text(d.completed_at);
  const field = reason==='created'?'created_at':reason==='preparing'?'preparation_started_at':reason==='ready'?'pickup_ready_at':'completed_at';
  const selected = reason==='created'?created:reason==='preparing'?preparing:reason==='ready'?ready:completed;
  if (reason === 'created' && ready) return {eligible: false, reason: 'already_ready'};
  if (reason === 'created' && (preparing||text(d.preparation_ready_at))) return {eligible:false,reason:'already_preparing'};
  if (reason === 'preparing' && (ready||text(d.preparation_ready_at))) return {eligible:false,reason:'already_ready'};
  if (!recent(selected, now, reason === 'created' ? 15 * 60_000 : 7 * 60_000))
    return {eligible: false, reason: 'stale_event'};
  const selectedMs=Date.parse(selected),createdMs=Date.parse(created);
  if(!Number.isFinite(createdMs)||selectedMs<createdMs-30_000)return {eligible:false,reason:'time_order_invalid'};
  if(reason==='ready'&&preparing&&(!Number.isFinite(Date.parse(preparing))||Date.parse(preparing)>selectedMs))return {eligible:false,reason:'time_order_invalid'};
  if(reason==='completed'&&(!Number.isFinite(Date.parse(ready))||Date.parse(ready)<createdMs-30_000||Date.parse(ready)>selectedMs||
    (preparing&&(!Number.isFinite(Date.parse(preparing))||Date.parse(preparing)>Date.parse(ready)))))
    return {eligible:false,reason:'completion_without_ready'};
  const occurredAt = new Date(selectedMs).toISOString();
  const payload: Record<string, string | number | boolean | Array<{name: string; quantity: number}>> = {
    delivery_id: d.id,
    ...(text(d.manual_contact_revision)?{manual_contact_revision:text(d.manual_contact_revision)}:{}),
    fulfillment_mode: 'pickup',
    manual_pickup_v1: true,
    ...(marketplacePickup?{marketplace_pickup_v1:true,origin:d.origin,logistics_provider:'customer'}:{}),
    manual_messaging_opt_in_v1: true,
    notify_whatsapp: true,
    completed: reason==='completed',
    // Cada nova etapa carrega evidência comercial, jamais horário inventado.
    created_at:new Date(createdMs).toISOString(),
    ...(preparing&&Number.isFinite(Date.parse(preparing))?{preparation_started_at:new Date(Date.parse(preparing)).toISOString()}:{}),
    ...(ready&&Number.isFinite(Date.parse(ready))?{pickup_ready_at:new Date(Date.parse(ready)).toISOString()}:{}),
    [field]: occurredAt,
  };
  // Worker 360 ja renderiza payload.items no recibo. Apenas pedidos manuais,
  // sem ecoar dados internos, telefones ou observacoes administrativas.
  if (reason === 'created') {
    const items = manualPickupItems(d.manual_order_items);
    if (items.length) payload.items = items;
  }
  const charge = Number(d.customer_charge ?? d.value);
  if (Number.isFinite(charge) && charge >= 0 && charge < 100_000)
    payload.total = Math.round(charge * 100) / 100;
  if (text(d.payment_method)) payload.payment_method = text(d.payment_method).slice(0, 28);
  if (!d.deferred_payment && text(d.payment_state)) payload.payment_state = text(d.payment_state).slice(0, 32);
  if (!d.deferred_payment && d.is_paid === true) payload.is_paid = true;

  return {
    eligible: true,
    eventType: reason==='created'?'order.created':reason==='preparing'?'order.production':reason==='ready'?'order.ready':'order.pickup_completed',
    orderId: `entregas:${d.id}`,
    deliveryId: d.id,
    occurredAt,
    customerName: text(d.customer_name).slice(0, 80),
    phone,
    payload,
  };
}
