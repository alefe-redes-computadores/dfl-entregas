import type { Delivery,Route } from '@/types';
import { explicitBrazilPhone } from '@/lib/phone';
import { planManualNextStopTransition } from './manualNextStopPolicy';
export type BotRecoveryStage='order.created'|'order.production'|'order.ready'|'delivery.started'|'delivery.next_stop'|'delivery.completed'|'order.pickup_completed';
export type BotStageOption={eventType:BotRecoveryStage;occurredAt:string;label:string;previousStopCompletedAt?:string};
const txt=(v:unknown)=>typeof v==='string'?v.trim():'';
const clock=(v:unknown)=>Date.parse(txt(v));
const day=(v:number)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(v);
export const botRecoveryEvents=new Set<BotRecoveryStage>(['order.created','order.production','order.ready','delivery.started','delivery.next_stop','delivery.completed','order.pickup_completed']);
/** Explicit current commercial facts, never fabricated or obsolete notifications.
 * The durable server fence remains the authority on whether a stage was sent.
 */
export function botRecoveryStages(d:Delivery,route:Route|undefined,members:readonly Delivery[],now=Date.now(),allowExternalKitchen=false):BotStageOption[]{
 if(!/^dfl-[A-Za-z0-9-]{12,120}$/.test(d.id)||!explicitBrazilPhone(d.phone)||d.source_system==='dfl_site'||d.external_order_id||
  !['loja','manual','ifood','food99','keeta'].includes(String(d.origin))||d.developer_test||d.exclude_from_reports||d.owner_order_context||d.operational_dismissed_at||
  /cancel|reembols|devolv/.test(txt(d.site_order_status).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()))return [];
 const created=clock(d.created_at||d.createdAt);
 if(!Number.isFinite(created)||created>now+30000||day(created)!==day(now))return [];
 const pickup=d.fulfillment_mode==='pickup';
 const delivery=d.fulfillment_mode==='delivery'&&(!d.logistics_provider||d.logistics_provider==='dfl');
 const external=d.fulfillment_mode==='external_delivery'&&allowExternalKitchen&&['ifood','food99','keeta'].includes(String(d.origin));
 if(!pickup&&!delivery&&!external)return [];
 if(d.route_id&&route?.id!==d.route_id)return [];
 const prep=clock(d.preparation_started_at),ready=clock(pickup?d.pickup_ready_at:d.preparation_ready_at),done=clock(d.completed_at);
 const started=clock(route?.started_at||route?.departure_time);
 const valid=(v:number)=>Number.isFinite(v)&&v>=created-30000&&v<=now+30000;
 const make=(eventType:BotRecoveryStage,time:number,label:string):BotStageOption=>({eventType,occurredAt:new Date(time).toISOString(),label});
 if(d.completed){
  if(external||!valid(done)||pickup&&(!valid(ready)||ready>done)||delivery&&(!valid(started)||started>done))return [];
  return [make(pickup?'order.pickup_completed':'delivery.completed',done,pickup?'Retirada concluída':'Entrega concluída')];
 }
 if(delivery&&valid(started)&&route?.status==='aberta'){
  const result=[make('delivery.started',started,'Saída para entrega')];
  const transition=planManualNextStopTransition({route,deliveries:members,now});
  if(transition?.nextDeliveries.some(item=>item.id===d.id))result.push({...make('delivery.next_stop',Date.parse(transition.completedAt),'Próxima parada'),previousStopCompletedAt:transition.completedAt});
  return result;
 }
 if(route?.status==='fechada')return [];
 if(valid(ready)){
  if(!pickup&&(!valid(prep)||prep>ready))return [];
  return [make('order.ready',ready,pickup?'Pronto para retirada':'Pedido pronto')];
 }
 if(valid(prep))return [make('order.production',prep,'Início do preparo')];
 return external?[]:[make('order.created',created,'Recebimento do pedido')];
}
