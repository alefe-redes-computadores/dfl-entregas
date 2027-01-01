import { explicitBrazilPhone } from '../phone';
/** MSG-M1 — política pura de avisos para pedidos cadastrados no Entregas.
 * Não envia nada; ausência de confirmação explícita significa OFF.
 */
export type ManualMessageReason = 'created' | 'route_started' | 'delivery_completed';
export type ManualMessageType = 'order.created' | 'delivery.started' | 'delivery.completed';
export type ManualDeliveryRecord = {
  id: string;
  route_id?: unknown;
  logistics_provider?: unknown; operational_dismissed_at?: unknown; site_order_status?: unknown; order_cancellation?: unknown;
  source_system?: unknown; external_order_id?: unknown; origin?: unknown; notify_whatsapp?: unknown;
  phone?: unknown; customer_name?: unknown; owner_order_context?: unknown; manual_messaging_opt_in_v1?: unknown;
  developer_test?: unknown; exclude_from_reports?: unknown; fulfillment_mode?: unknown; manual_contact_revision?: unknown;
  completed?: unknown; completed_at?: unknown; created_at?: unknown; createdAt?: unknown;
  preparation_started_at?: unknown; preparation_ready_at?: unknown; pickup_ready_at?: unknown;
  address_string?: unknown; manual_order_items?: unknown; observation?: unknown; customer_charge?: unknown; value?: unknown;
  payment_method?: unknown; payment_state?: unknown; is_paid?: unknown; deferred_payment?: unknown; order_id?: unknown; change_for?: unknown;
};
export type ManualRouteRecord = { started_at?: unknown; departure_time?: unknown; status?: unknown };
export type ManualMessagePlan =
  | { eligible: false; reason: string }
  | { eligible: true; eventType: ManualMessageType; orderId: string; phone: string; customerName: string; payload: Record<string, string | number | boolean> };
const asText = (v: unknown) => typeof v === 'string' ? v.trim() : '';
export function normalizeManualMessagePhone(value: unknown): string | null {
  const digits=typeof value==='string'?explicitBrazilPhone(value):'';
  return digits?'55'+digits:null;
}
/** Single visible opt-in: the draft is not authorization until the operator saves. */
export function manualOrderNoticeEligible(input: { phone: string; origin: string; fulfillmentMode: string; extraOrders?: number; allowExternalKitchen?: boolean }): boolean {
  return Boolean(explicitBrazilPhone(input.phone)) &&
    (input.origin === 'loja'
      ? input.fulfillmentMode === 'delivery' || input.fulfillmentMode === 'pickup'
      : ['ifood','food99','keeta'].includes(input.origin) && (input.fulfillmentMode === 'delivery' || input.fulfillmentMode === 'pickup' || input.fulfillmentMode === 'external_delivery'&&input.allowExternalKitchen===true) && (input.extraOrders || 0) === 0);
}
export function manualOrderConsentAtSave(input: { phone: string; origin: string; fulfillmentMode: string; extraOrders?: number; allowExternalKitchen?: boolean; customerName: string; orderId: string; requested: boolean; submitted: boolean }): string | null {
  if (input.submitted !== true || input.requested !== true || !input.customerName.trim() || !manualOrderNoticeEligible(input)) return null;
  return JSON.stringify([explicitBrazilPhone(input.phone), input.customerName.trim().toLocaleLowerCase('pt-BR'), input.origin, input.orderId.trim(), input.fulfillmentMode]);
}
function recent(value: unknown, now: number, windowMs: number) {
  const stamp = Date.parse(asText(value));
  return Number.isFinite(stamp) && stamp <= now + 30_000 && now - stamp >= -30_000 && now - stamp <= windowMs;
}
export function planManualMessage(input: {
  delivery: ManualDeliveryRecord;
  reason: ManualMessageReason;
  route?: ManualRouteRecord | null;
  now?: number;
}): ManualMessagePlan {
  const { delivery: d, route } = input;
  const now = input.now ?? Date.now();
  if (!/^dfl-[A-Za-z0-9-]{12,120}$/.test(d.id)) return { eligible: false, reason: 'delivery_id_invalid' };
  if (d.source_system === 'dfl_site' || asText(d.external_order_id)) return { eligible: false, reason: 'source_not_manual' };
  if(d.operational_dismissed_at!=null||d.order_cancellation!=null||/cancel|reembols|devolv/.test(asText(d.site_order_status).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()))return {eligible:false,reason:'dismissed_or_cancelled'};
  const platform=['ifood','food99','keeta'].includes(asText(d.origin));
  if (!['manual', 'loja'].includes(asText(d.origin)) && !platform) return { eligible: false, reason: 'source_not_manual' };
  if (platform && !(d.fulfillment_mode==='delivery' && d.logistics_provider==='dfl' && d.notify_whatsapp===true && d.manual_messaging_opt_in_v1===true && (d.source_system===undefined || d.source_system==='manual' || d.source_system==='dfl_entregas') && d.operational_dismissed_at==null && !asText(d.site_order_status).toLowerCase().includes('cancel'))) return { eligible: false, reason: 'source_not_manual' };
  if (d.notify_whatsapp !== true || d.manual_messaging_opt_in_v1 !== true) return { eligible: false, reason: 'no_explicit_opt_in' };
  if (d.developer_test === true || Boolean(d.owner_order_context) || d.exclude_from_reports === true) return { eligible: false, reason: 'test_or_internal_order' };
  if (d.fulfillment_mode !== 'delivery') return { eligible: false, reason: 'not_dfl_delivery' };
  const phone = normalizeManualMessagePhone(d.phone);
  if (!phone) return { eligible: false, reason: 'phone_missing_or_invalid' };
  const eventType: ManualMessageType = input.reason === 'created' ? 'order.created' : input.reason === 'route_started' ? 'delivery.started' : 'delivery.completed';
  if (input.reason === 'created') {
    if (d.completed === true || (route && (route.status==='fechada'||asText(route.started_at)||asText(route.departure_time))) || asText(d.preparation_started_at) || asText(d.preparation_ready_at) || asText(d.pickup_ready_at) || !recent(d.created_at || d.createdAt, now, 15 * 60_000)) return {eligible:false,reason:'creation_not_current'};
  } else if (input.reason === 'route_started') {
    if (d.completed === true || !route || route.status === 'fechada' || !recent(route.started_at || route.departure_time,now,20*60_000)) return {eligible:false,reason:'route_not_recently_started'};
  } else if (d.completed !== true || !recent(d.completed_at,now,20*60_000)) {
    return {eligible:false,reason:'completion_not_current'};
  }
  const total = Number(d.customer_charge ?? d.value);
  const payload: Record<string, string | number | boolean> = {
    fulfillment_mode: 'delivery',
    delivery_id: d.id,
    origin: asText(d.origin),
    ...(asText(d.order_id)?{order_number:asText(d.order_id).slice(0,80)}:{}),
    ...(asText(d.manual_contact_revision)?{manual_contact_revision:asText(d.manual_contact_revision)}:{}),
  };
  if (Number.isFinite(total) && total >= 0 && total < 100_000) payload.total = Math.round(total*100)/100;
  if (asText(d.address_string)) payload.address = asText(d.address_string).slice(0,180);
  if (asText(d.manual_order_items)) payload.order_description = asText(d.manual_order_items).slice(0,180);
  // Observacao especifica do PEDIDO. Somente entrega manual consentida,
  // no recibo inicial; nunca observacao historica do cadastro de cliente.
  if (input.reason === 'created' && asText(d.observation))
    payload.observation = asText(d.observation).replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,260);
  if (asText(d.payment_method)) payload.payment_method = asText(d.payment_method).slice(0,28);
  if (!d.deferred_payment && asText(d.payment_state)) payload.payment_state = asText(d.payment_state).slice(0,32);
  if (!d.deferred_payment && d.is_paid === true) payload.is_paid = true;
  const change=Number(d.change_for);
  if(Number.isFinite(change)&&change>0&&change<100_000)payload.change_for=change;
  return {eligible:true,eventType,orderId:`entregas:${d.id}`,phone,customerName:asText(d.customer_name).slice(0,80),payload};
}
