/** R266 — Confirmação operacional da ROTA, não do pedido.
 * Assinatura exclusivamente para detectar mudanças na conferência. Não autoriza
 * acesso ao cliente, não é assinatura criptográfica e nunca dispara mensagens.
 */
import type { Delivery, Route } from '@/types';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';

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

function activeSignature(route: Route, active: readonly Delivery[]): string | null {
  if (!active.length) return null;
  const rows = active.map(d => [
    d.id, d.route_id, d.customer_id, d.address_string, d.order_index,
    d.order_updated_at, d.updated_at, d.is_urgent === true ? 'urgente' : '',
    d.source_system, d.site_order_status, d.scheduled_for, d.observation,
    d.origin, d.order_id, d.ifood_id, d.external_order_id, d.fulfillment_mode,
    d.maps_link, d.stop_group_id, d.customer_name,d.phone, d.confirmation_code, d.drinks,
    d.manual_order_items, d.value, d.customer_charge, d.is_paid, d.payment_method,
    d.payment_state, d.change_for,
    JSON.stringify((d.payment_splits || []).map(p => [p.method,p.amountCents,p.tenderedCents ?? null])),
    ...(d.site_order_commercial ? [JSON.stringify([
      d.site_order_commercial.order_note,
      (d.site_order_commercial.items ?? []).map(i => [i.id, i.name, i.quantity, i.unit_price, i.line_total,
        i.observation, (i.selected_addons ?? []).map(a => [a.id, a.name, a.price]),
        ...(i.detailsTitle || i.detailsItems?.length || i.includedExtras || i.components?.length
          ? [i.detailsTitle,i.detailsItems,i.includedExtras,i.components?.map(c=>[c.id,c.name,c.quantity,c.category,c.origin,c.note])] : [])]),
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
export type DepartureTaskKey='packages'|'beverages'|'card'|'cash'|'instructions';
function hashText(raw:string):string{
  let a=2166136261,b=5381;
  for(let i=0;i<raw.length;i++){a=Math.imul(a^raw.charCodeAt(i),16777619)>>>0;b=(Math.imul(b,33)^raw.charCodeAt(i))>>>0;}
  return a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
}
export function departureTaskSignatures(route:Route,active:readonly Delivery[]):Record<DepartureTaskKey|'rest',string>{
  const rows=(pick:(d:Delivery)=>unknown[])=>JSON.stringify(active.map(d=>[d.id,...pick(d)].map(str)).sort());
  const splits=(d:Delivery)=>JSON.stringify((d.payment_splits||[]).map(p=>[p.method,p.amountCents,p.tenderedCents??null]));
  const commercial=(d:Delivery)=>d.site_order_commercial?JSON.stringify(d.site_order_commercial):'';
  const money=(d:Delivery)=>[d.value,d.customer_charge,d.is_paid,d.payment_method,d.payment_state,d.change_for,splits(d)];
  return {
    packages:hashText(rows(d=>[d.order_id,d.ifood_id,d.external_order_id,d.fulfillment_mode,d.manual_order_items,commercial(d)])),
    beverages:hashText(rows(d=>[d.drinks])),
    card:hashText(rows(money)),
    cash:hashText(JSON.stringify([str(route.change_money),rows(money)])),
    instructions:hashText(rows(d=>[d.customer_id,d.customer_name,d.phone,d.address_string,d.maps_link,d.observation,d.confirmation_code,d.order_index,d.stop_group_id,d.is_urgent===true?'urgente':'',d.origin])),
    rest:hashText(JSON.stringify([route.id,route.motoboy_id||'',route.motoboy_name||'',active.length,rows(d=>[d.route_id,d.source_system,d.site_order_status,d.scheduled_for])])),
  };
}
/** Itens ainda válidos: iguais aos da última conferência confirmada neste dispositivo. */
export function departureTasksStillValid(previous:Record<string,string>|null|undefined,current:Record<DepartureTaskKey|'rest',string>,keys:readonly DepartureTaskKey[]):DepartureTaskKey[]{
  if(!previous||previous.rest!==current.rest)return [];
  return keys.filter(key=>previous[key]===current[key]);
}

/** Same checked manifest with only verified advances in document revision.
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
