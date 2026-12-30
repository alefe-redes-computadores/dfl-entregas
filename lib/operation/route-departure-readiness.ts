/** R266 — Confirmação operacional da ROTA, não do pedido.
 * Assinatura exclusivamente para detectar mudanças na conferência. Não autoriza
 * acesso ao cliente, não é assinatura criptográfica e nunca dispara mensagens.
 */
import type { Delivery, Route } from '@/types';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { observedWithSiteNotices } from './remoteOperationGuards';

const str = (v: unknown) => v == null ? '' : String(v).trim();
export function routeDepartureActiveDeliveries(route: Pick<Route, 'id'>, deliveries: readonly Delivery[]) {
  return deliveries.filter(d => d.route_id === route.id && !d.completed &&
    !isCancelledSiteDelivery(d) && !d.operational_dismissed_at &&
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
export function reconcileDepartureSignature(route:Route,observed:readonly Delivery[],remote:readonly Delivery[],expected:string|null,revisionOnly:(a:Delivery,b:Delivery)=>boolean):string|null {
  const actual=routeDepartureSignature(route,remote);
  if(!actual||!expected)return null;
  if(actual===expected)return actual;
  const before=routeDepartureActiveDeliveries(route,observed),after=routeDepartureActiveDeliveries(route,remote);
  if(before.length!==after.length)return null;
  const byId=new Map(before.map(row=>[row.id,row] as const));
  if(byId.size!==before.length||new Set(after.map(row=>row.id)).size!==after.length)return null;
  const normalized:Delivery[]=[];
  for(const row of after){
    const local=byId.get(row.id);
    if(!local)return null;
    if(local.updated_at!==row.updated_at){
      if(observedWithSiteNotices(local,row)!==local){normalized.push(local);continue;}
      if(!revisionOnly(local,row))return null;
      normalized.push({...row,updated_at:local.updated_at});
    }else normalized.push(row);
  }
  return routeDepartureSignature(route,normalized)===expected?actual:null;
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
 const raw=JSON.stringify(values);
 let a=2166136261,b=5381;
 for(let i=0;i<raw.length;i++){a=Math.imul(a^raw.charCodeAt(i),16777619)>>>0;b=(Math.imul(b,33)^raw.charCodeAt(i))>>>0;}
 return 'one-task-v2-'+a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
};
/** Facts per operational task; timestamps alone are not task changes.
 * Full R266 CAS still guards the actual confirmation/start. */
export function departureTaskFingerprints(route:Route,deliveries:readonly Delivery[]):Record<DepartureTask,string>{
 const rows=routeDepartureActiveDeliveries(route,deliveries).slice().sort((a,b)=>a.id.localeCompare(b.id));
 // DV35: membership, fulfillment authority and operational status invalidate every task.
 const courier=[route.motoboy_id,route.motoboy_name,rows.map(d=>[d.id,d.route_id,d.source_system,d.site_order_status,d.scheduled_for,d.fulfillment_mode])];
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
  instructions:taskContextFingerprint([route.id,courier,rows.map(d=>[d.id,d.customer_id,d.customer_name,d.phone,d.address_string,d.maps_link,d.order_index,d.stop_group_id,d.confirmation_code,d.origin,d.fulfillment_mode,d.scheduled_for,d.observation,d.is_urgent,d.site_order_status])]),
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
  throw new RouteDepartureConflict();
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
   throw new RouteDepartureConflict();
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
  constructor() { super('A rota mudou desde a conferência.'); this.name='RouteDepartureConflict'; }
}

/** Never retries a write; a fresh explicit checklist submission is required. */
export async function recoverRouteDepartureConflict(input:{
  error:unknown; refresh:()=>Promise<void>; stillCurrent:()=>boolean;
  syncing:()=>boolean; syncFailed:()=>boolean;
}):Promise<never>{
  if(!(input.error instanceof RouteDepartureConflict))throw input.error;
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
