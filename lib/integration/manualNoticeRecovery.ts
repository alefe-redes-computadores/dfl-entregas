/** R85 — escolha da etapa atual, não um segundo motor de mensageria.
 * O operador pode pedir uma tentativa explícita; somente o servidor
 * verifica a reserva, o recibo e a elegibilidade final. */
import type { Delivery,Route } from '@/types';
import { planManualMessage } from './manualMessagingPolicy';
import { planManualPickup } from './manualPickupPolicy';
import { r76KitchenPlan } from './r76KitchenPolicy';
export type RecoverableNotice='created'|'preparing'|'ready'|'pickup_ready';
export function recoverableManualNotice(delivery:Delivery|undefined,phone:string,route:Route|undefined,now=Date.now()):RecoverableNotice|null{
  if(!delivery||delivery.source_system==='dfl_site'||delivery.completed||delivery.operational_dismissed_at||
     (delivery.notify_whatsapp===true&&delivery.manual_messaging_opt_in_v1===true))return null;
  const d={...delivery,phone,notify_whatsapp:true,manual_messaging_opt_in_v1:true};
  if(d.fulfillment_mode==='pickup'){
    const stage=d.pickup_ready_at?'ready':d.preparation_started_at?'preparing':'created';
    return planManualPickup({delivery:d,reason:stage,now,allowMarketplacePickup:true}).eligible
      ? stage==='ready'?'pickup_ready':stage==='preparing'?'preparing':'created':null;
  }
  if(d.fulfillment_mode!=='delivery'||(d.route_id&&route?.id!==d.route_id))return null;
  if(d.preparation_ready_at)return r76KitchenPlan(d,'ready',now,route?{...route}:undefined).eligible?'ready':null;
  if(d.preparation_started_at)return r76KitchenPlan(d,'preparing',now,route?{...route}:undefined).eligible?'preparing':null;
  return planManualMessage({delivery:d,reason:'created',route,now}).eligible?'created':null;
}
export const recoverableNoticeLabel:Record<RecoverableNotice,string>={
  created:'Recebimento do pedido',
  preparing:'Início do preparo',
  ready:'Pedido pronto',
  pickup_ready:'Pronto para retirada',
};
