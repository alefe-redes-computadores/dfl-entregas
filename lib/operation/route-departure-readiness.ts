/** R266 — Confirmação operacional da ROTA, não do pedido.
 * Assinatura exclusivamente para detectar mudanças na conferência. Não autoriza
 * acesso ao cliente, não é assinatura criptográfica e nunca dispara mensagens.
 */
import type { Delivery, Route } from '@/types';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { observedWithSiteNotices, sameData } from './remoteOperationGuards';
import { isAwaitingRedelivery } from './return-to-store';

const str = (v: unknown) => v == null ? '' : String(v).trim();
export function routeDepartureActiveDeliveries(route: Pick<Route, 'id'>, deliveries: readonly Delivery[]) {
  return deliveries.filter(d => d.route_id === route.id && !d.completed &&
    !isCancelledSiteDelivery(d) && !isAwaitingRedelivery(d) && !d.operational_dismissed_at &&
    d.fulfillment_mode !== 'pickup' && d.fulfillment_mode !== 'counter' &&
    d.fulfillment_mode !== 'external_delivery');
}

/** A ordem do array do Zustand não altera a assinatura; a ordem REAL da rota altera. */
export function routeDepartureSignature(route: Route, deliveries: readonly Delivery[]): string | null {
  return activeSignature(route, routeDepartureActiveDeliveries(route, deliveries));
}

export function pendingPreparationReviews(deliveries:readonly Delivery[]) {
  return deliveries.filter(d=>Boolean(d.preparation_review&&!d.preparation_review.acknowledged_at));
}

function activeSignature(route: Route, active: readonly Delivery[]): string | null {
  if (!active.length || active.some(d=>d.site_commercial_revision_fence) || pendingPreparationReviews(active).length) return null;
  const rows = active.map(d => [
    d.id, d.route_id, d.customer_id, d.address_string, d.order_index,
    d.order_updated_at, d.updated_at, d.is_urgent === true ? 'urgente' : '',
    d.source_system, d.site_order_status, d.scheduled_for, d.observation,
    d.origin, d.order_id, d.ifood_id, d.external_order_id, d.fulfillment_mode,
    ...(d.redispatch ? [d.redispatch.after_attempt_id,d.redispatch.at] : []),
    d.maps_link, d.stop_group_id, d.customer_name,d.phone, d.confirmation_code, d.drinks,
    d.manual_order_items, d.value, d.customer_charge, d.is_paid, d.payment_method,
    d.payment_state, d.change_for,
    ...(d.preparation_review ? [d.preparation_review.event_id,d.preparation_review.acknowledged_at] : []),
    JSON.stringify((d.payment_splits || []).map(p => [p.method,p.amountCents,p.tenderedCents ?? null])),
    ...(d.site_order_commercial ? [JSON.stringify([
      d.site_order_commercial.order_note,
      (d.site_order_commercial.items ?? []).map(i => [i.id, i.name, i.quantity, i.unit_price, i.line_total,
        i.observation, (i.selected_addons ?? []).map(a => [a.id, a.name, a.price]),
        ...(i.detailsTitle || i.detailsItems?.length || i.includedExtras || i.components?.length
          ? [i.detailsTitle,i.detailsItems,i.includedExtras,i.components?.map(c=>[c.id,c.name,c.quantity,c.category,c.origin,c.note])] : []),
        ...(i.composition ? [i.composition] : [])]),
    ])] : []),
  ].map(str)).map(row=>JSON.stringify(row)).sort();
  const raw = JSON.stringify([route.id, route.motoboy_id || '', route.motoboy_name || '',str(route.change_money), rows]);
  // Dois acumuladores independentes: checksum operacional, não prova de segurança.
  let a = 2166136261, b = 5381;
  for (let i = 0; i < raw.length; i++) {
    a = Math.imul(a ^ raw.charCodeAt(i), 16777619) >>> 0;
    b = (Math.imul(b, 33) ^ raw.charCodeAt(i)) >>> 0;
  }
  return `r266-v2-${active.length}-${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`;
}

/** DV35 — assinaturas por item da conferência. Só a assinatura GLOBAL (acima) autoriza a saída;
 * estas existem para o dispositivo lembrar quais itens continuam válidos depois de uma alteração
 * e pedir nova conferência apenas dos itens afetados. Carimbos de revisão (updated_at,
 * order_updated_at) são consequência de campos semânticos e não entram. Campos que não pertencem
 * a nenhum item (`rest`) invalidam todos os itens, nunca nenhum. */
/** Same checked manifest with only verified advances in document revision, or with
 * Site progress notices (R19) recorded after the screen was loaded.
 * Return the current server signature, never store the stale signature. */
/** Administrative order revision may advance without changing the observed facts.
 * Normalize ONLY the timestamp; the strict comparator still sees all other fields. */
export function departureRevisionOnly(local:Delivery,remote:Delivery,revisionOnly:(a:Delivery,b:Delivery)=>boolean):boolean {
  const before=local.order_updated_at, after=remote.order_updated_at;
  if(before!==after) {
    if(typeof after!=='string'||!Number.isFinite(Date.parse(after))||
       (before!=null&&(typeof before!=='string'||!Number.isFinite(Date.parse(before))||Date.parse(after)<Date.parse(before))))return false;
  }
  const candidate={...remote,order_updated_at:before};
  return revisionOnly(local,candidate)||observedWithSiteNotices(local,candidate)!==local;
}

export type DepartureManifestConflict='manifest_empty'|'manifest_stale'|'membership'|'member_revision_or_material'|'member_material_same_revision';
export function reconcileDepartureSignature(route:Route,observed:readonly Delivery[],remote:readonly Delivery[],expected:string|null,revisionOnly:(a:Delivery,b:Delivery)=>boolean,onConflict?:(reason:DepartureManifestConflict)=>void):string|null {
  const fail=(reason:DepartureManifestConflict):null=>{onConflict?.(reason);return null;};
  const actual=routeDepartureSignature(route,remote);
  if(!actual||!expected)return fail('manifest_empty');
  const before=routeDepartureActiveDeliveries(route,observed),after=routeDepartureActiveDeliveries(route,remote);
  if(routeDepartureSignature(route,before)!==expected)return fail('manifest_stale');
  if(before.length!==after.length)return fail('membership');
  const byId=new Map(before.map(row=>[row.id,row] as const));
  if(byId.size!==before.length||new Set(after.map(row=>row.id)).size!==after.length)return fail('membership');
  for(const row of after){
    const local=byId.get(row.id);
    if(!local)return fail('membership');
    if(local.updated_at!==row.updated_at){
      if(!departureRevisionOnly(local,row,revisionOnly))return fail('member_revision_or_material');
    }else{
      // Firestore serialization omits the client-only expansion. All durable
      // data (including facts not represented in the checksum) must agree.
      const {is_expanded:_a,...l}=local as Delivery & {is_expanded?:boolean};
      const {is_expanded:_b,...r}=row as Delivery & {is_expanded?:boolean};
      if(!sameData(l,r))return fail('member_material_same_revision');
    }
  }
  return actual;
}

/** Only copying a route to the courier and its textual beverage summary are
 * independent of the checked manifest. A change in membership, readiness,
 * operator, cash, sequencing, or any unknown field stays a conflict. */
export function departureRouteRevisionOnly(local:Route,remote:Route,revisionOnly:(a:Route,b:Route)=>boolean):boolean {
  const independent=(r:Route)=>{const {shared_snapshot,drinks_summary,...facts}=r;return facts;};
  return revisionOnly(independent(local),independent(remote));
}

/** The exact acknowledged departure must be projected without overwriting a
 * newer conflicting document. A server read is necessary in that case. */
export function departureAckProjection(local:Route|undefined,ack:Route,observed?:Route,revisionOnly?:(a:Route,b:Route)=>boolean):Route|null {
  if(!local||local.id!==ack.id)return null;
  const localTime=Date.parse(local.updated_at??''), ackTime=Date.parse(ack.updated_at??'');
  if(!Number.isFinite(ackTime))return null;
  if(Number.isFinite(localTime)&&localTime>ackTime){
    if(local.departure_operation_id===ack.departure_operation_id&&local.started_at===ack.started_at&&
      local.departure_time===ack.departure_time&&local.started_by_uid===ack.started_by_uid&&
      local.departure_ready_signature===ack.departure_ready_signature)return local;
    // Only after exact server readback: preserve newer independent local data
    // while projecting the confirmed departure. A changed readiness/membership
    // revision, courier or any unknown difference is not safe to merge.
    if(observed&&revisionOnly&&local.status==='aberta'&&!local.started_at&&!local.departure_time&&
       departureRouteRevisionOnly(observed,local,revisionOnly)){
      return {...ack,updated_at:local.updated_at,
        shared_snapshot:sameData(local.shared_snapshot,observed.shared_snapshot)?ack.shared_snapshot:local.shared_snapshot,
        drinks_summary:sameData(local.drinks_summary,observed.drinks_summary)?ack.drinks_summary:local.drinks_summary};
    }
    return null;
  }
  return ack;
}

export function departureManifest(route: Route, deliveries: readonly Delivery[]) {
  const active = routeDepartureActiveDeliveries(route, deliveries);
  const signature = activeSignature(route, active);
  const ready = Boolean(route.status === 'aberta' && !route.started_at && !route.departure_time &&
    route.departure_ready_at && signature && route.departure_ready_signature === signature &&
    route.departure_ready_count === active.length);
  return { active, signature, ready };
}

export function isRouteDepartureReady(route: Route, deliveries: readonly Delivery[]): boolean {
  if (route.status !== 'aberta' || route.started_at || route.departure_time || !route.departure_ready_at) return false;
  return departureManifest(route, deliveries).ready;
}

export function routeDepartureNeedsReview(route: Route, deliveries: readonly Delivery[]): boolean {
  return Boolean(route.status === 'aberta' && !route.started_at && !route.departure_time &&
    route.departure_ready_at && !isRouteDepartureReady(route, deliveries));
}

export function departureTaskKeys(input:{orders:number;hasBeverages:boolean;hasCash:boolean;needsCard:boolean}):('packages'|'beverages'|'card'|'cash'|'instructions')[]{
 if(input.orders<=0)return [];
 return ['packages',...(input.hasBeverages?['beverages' as const]:[]),...(input.needsCard?['card' as const]:[]),...(input.hasCash?['cash' as const]:[]),'instructions'];
}

export type DepartureTask = ReturnType<typeof departureTaskKeys>[number];
export type DepartureTaskReceipts = Partial<Record<DepartureTask,string>>;
export const taskContextFingerprint = (values:unknown) => {
 const raw=JSON.stringify(values,(_,item)=>item&&typeof item==='object'&&!Array.isArray(item)
   ?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a<b?-1:a>b?1:0)):item);
 let a=2166136261,b=5381;
 for(let i=0;i<raw.length;i++){a=Math.imul(a^raw.charCodeAt(i),16777619)>>>0;b=(Math.imul(b,33)^raw.charCodeAt(i))>>>0;}
 return 'one-task-v2-'+a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
};
/** Facts per operational task; timestamps alone are not task changes.
 * Full R266 CAS still guards the actual confirmation/start. */
export function departureTaskFingerprints(route:Route,deliveries:readonly Delivery[]):Record<DepartureTask,string>{
 const rows=routeDepartureActiveDeliveries(route,deliveries).slice().sort((a,b)=>a.id.localeCompare(b.id));
 // DV35: membership, fulfillment authority and operational status invalidate every task.
 const status=(d:Delivery)=>{const value=str(d.site_order_status).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');return d.source_system==='dfl_site'&&['aceito','confirmado','em producao','em preparo','pronto','saiu','em rota'].includes(value)?'liberado':d.site_order_status;};
 const courier=[route.motoboy_id,route.motoboy_name,rows.map(d=>[d.id,d.route_id,d.source_system,status(d),d.scheduled_for,d.fulfillment_mode,...(d.redispatch?[d.redispatch.after_attempt_id,d.redispatch.at]:[])])];
 const split=(d:Delivery)=>d.payment_splits?.map(p=>[p.method,p.amountCents,p.tenderedCents??null])??[];
 const forPayment=(d:Delivery,kind:'cash'|'card')=>kind==='cash'
  ?d.payment_method==='dinheiro'||Boolean(d.payment_splits?.some(p=>p.method==='dinheiro'))
  :Boolean(d.payment_method?.includes('cartao')||d.payment_splits?.some(p=>p.method.includes('cartao')));
 const payment=(d:Delivery)=>[d.id,d.value,d.customer_charge,d.payment_method,d.payment_state,d.is_paid,split(d)];
 return {
  packages:taskContextFingerprint([route.id,courier,rows.map(d=>[d.id,d.order_id,d.external_order_id,d.ifood_id,d.manual_order_items,d.observation,d.site_order_commercial,d.preparation_review?.event_id,d.preparation_review?.acknowledged_at])]),
  beverages:taskContextFingerprint([route.id,courier,rows.filter(d=>Boolean(d.drinks?.trim())).map(d=>[d.id,d.drinks])]),
  card:taskContextFingerprint([route.id,courier,rows.filter(d=>forPayment(d,'card')).map(payment)]),
  cash:taskContextFingerprint([route.id,courier,route.change_money,rows.filter(d=>forPayment(d,'cash')).map(d=>[...payment(d),d.change_for,d.order_index])]),
  instructions:taskContextFingerprint([route.id,courier,rows.map(d=>[d.id,d.customer_id,d.customer_name,d.phone,d.address_string,d.maps_link,d.order_index,d.stop_group_id,d.confirmation_code,d.origin,d.fulfillment_mode,d.scheduled_for,d.observation,d.is_urgent,status(d)])]),
 };
}
export function matchingDepartureTasks(current:Record<DepartureTask,string>,saved:DepartureTaskReceipts|null|undefined,keys:readonly DepartureTask[]):DepartureTask[]{
 return keys.filter(key=>typeof saved?.[key]==='string'&&saved[key]===current[key]);
}
/** A partial save is an exact replacement of explicitly selected receipts.
 * No departure signature, readiness, messaging or financial side effect is produced.
 * External iFood/consumer context has no authoritative receipt here: it must
 * be visibly reconfirmed on opening the checklist. */
export type DepartureDraftVersion = {updated_at:string|null;ready_revision:number};
export function departureDraftVersion(route:Route):DepartureDraftVersion {
 return {updated_at:route.updated_at??null,ready_revision:route.departure_ready_revision??0};
}
export function requiresContextualDepartureInstructions(deliveries:readonly Delivery[]):boolean {
 return deliveries.some(d=>d.origin==='ifood'||!d.address_string?.trim());
}
export function assertDepartureDraftVersion(route:Route,expected:DepartureDraftVersion){
 if(route.status!=='aberta'||route.started_at||route.departure_time||
  (route.updated_at??null)!==expected.updated_at||(route.departure_ready_revision??0)!==expected.ready_revision)
  throw new RouteDepartureConflict('draft_revision');
}
export function partialDeparturePatch(route:Route,deliveries:readonly Delivery[],expected:DepartureDraftVersion,requested:DepartureTaskReceipts,updatedAt:string):Partial<Route>{
 assertDepartureDraftVersion(route,expected);
 const active=routeDepartureActiveDeliveries(route,deliveries);
 if(!active.length||active.some(d=>d.site_commercial_revision_fence))throw new RouteDepartureConflict();
 const facts=departureTaskFingerprints(route,active);
 const allowed:readonly DepartureTask[]=['packages','beverages','card','cash','instructions'];
 const receipts:DepartureTaskReceipts={};
 for(const key of Object.keys(requested)){
  if(!allowed.includes(key as DepartureTask))throw new RouteDepartureConflict();
  const task=key as DepartureTask;
  if((task==='instructions'&&requiresContextualDepartureInstructions(active))||requested[task]!==facts[task])
   throw new RouteDepartureConflict('task_facts');
  receipts[task]=facts[task];
 }
 return {departure_task_receipts:receipts,departure_ready_at:null,departure_ready_by_uid:null,
  departure_ready_signature:null,departure_ready_count:0,departure_ready_revision:(route.departure_ready_revision??0)+1,
  departure_ready_revoked_at:route.departure_ready_at?updatedAt:route.departure_ready_revoked_at??null,
  departure_ready_last_confirmed_at:route.departure_ready_at??route.departure_ready_last_confirmed_at??null,
  updated_at:updatedAt};
}

export function assertAssociationStartState(observed:Route|undefined|null,remote:Route){
 if(!observed||observed.id!==remote.id||Boolean(observed.started_at||observed.departure_time)!==Boolean(remote.started_at||remote.departure_time))throw Error('A situação da rota mudou. Confira os pedidos antes de vincular.');
}
export function routeMembershipPatch(route:Route,revision:string):Partial<Route>{
 if(route.started_at||route.departure_time)return {updated_at:revision};
 return {updated_at:revision,departure_ready_at:null,departure_ready_signature:null,departure_ready_count:0,departure_ready_revoked_at:revision,departure_ready_revision:(route.departure_ready_revision||0)+1};
}

/** IV-R3 — a divergência não identifica o dispositivo que escreveu. */
export class RouteDepartureConflict extends Error {
  constructor(public readonly reason: 'route_state'|'route_revision'|'manifest'|'blocked'|'draft_revision'|'task_facts'|DepartureManifestConflict = 'manifest') { super('A rota mudou desde a conferência.'); this.name='RouteDepartureConflict'; }
}

/** Never retries a write; a fresh explicit checklist submission is required. */
export async function recoverRouteDepartureConflict(input:{
  error:unknown; refresh:()=>Promise<void>; stillCurrent:()=>boolean;
  syncing:()=>boolean; syncFailed:()=>boolean;
}):Promise<never>{
  if(!(input.error instanceof RouteDepartureConflict))throw input.error;
  console.warn('[route-departure:cas]',input.error.reason);
  if(!input.stillCurrent())throw Error('A conta mudou. Reabra a rota.');
  if(input.syncing())throw Error('A rota mudou. Atualização em andamento; confira os itens quando terminar.');
  try{await input.refresh();}catch{throw Error('Não foi possível atualizar a rota. Tente novamente nesta tela.');}
  if(!input.stillCurrent())throw Error('A conta mudou. Reabra a rota.');
  if(input.syncing()||input.syncFailed())throw Error('A atualização da rota não foi confirmada. Tente novamente nesta tela.');
  throw Error('A rota foi atualizada. Confira os itens nesta tela antes de confirmar novamente.');
}

/** Capture only the patch actually written by this transaction. Apply after ACK,
 * never over a locally changed route or a different account. */
export function membershipReceipt(){
  const writes=new Map<string,{before:Route;patch:Partial<Route>}>();
  return {
    reset(){writes.clear();},
    stage(before:Route,revision:string){
      const patch=routeMembershipPatch(before,revision);
      writes.set(before.id,{before,patch});
      return patch;
    },
    apply(routes:Route[]){
      if(!writes.size)return routes;
      return routes.map(local=>{
        const entry=writes.get(local.id);
        if(!entry || local.updated_at!==entry.before.updated_at ||
          local.status!==entry.before.status || local.departure_ready_revision!==entry.before.departure_ready_revision ||
          local.started_at!==entry.before.started_at || local.departure_time!==entry.before.departure_time ||
          local.motoboy_id!==entry.before.motoboy_id)return local;
        return {...local,...entry.patch};
      });
    }
  };
}
