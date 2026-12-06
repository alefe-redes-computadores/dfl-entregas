import { explicitBrazilPhone } from '@/lib/phone';
type Raw=Record<string,unknown>;
const txt=(x:unknown)=>typeof x==='string'?x.trim():'';
const terminal=(x:unknown)=>/cancel|reembols|devolv/.test(txt(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase());
const at=(x:unknown)=>Number.isFinite(Date.parse(txt(x)));
export const botManualEvents=new Set(['order.created','order.production','order.ready','order.pickup_completed','order.payment_confirmed','delivery.started','delivery.next_stop','delivery.completed','delivery.failed']);
export function botManualRecipientAuthority(input:{delivery:Raw;deliveryId:string;eventType:string;phone:string;contactRevision?:string;route?:Raw|null;allowExternalKitchen?:boolean;pixConfirmedAt?:string}):string|null{
 const {delivery:d,eventType,route}=input;
 const local=explicitBrazilPhone(txt(d.phone));
 if(!local||explicitBrazilPhone(input.phone)!==local)return 'CONTACT_CHANGED';
 if(txt(d.manual_contact_revision)!==txt(input.contactRevision))return 'CONTACT_REVISION_CHANGED';
 if(d.source_system==='dfl_site'||txt(d.external_order_id)||!['loja','manual','ifood','food99','keeta'].includes(txt(d.origin)))return 'SOURCE_NOT_MANUAL';
 if(d.notify_whatsapp!==true||d.manual_messaging_opt_in_v1!==true)return 'CONSENT_REVOKED';
 if(d.developer_test===true||d.exclude_from_reports===true||d.owner_order_context||d.operational_dismissed_at!=null||terminal(d.site_order_status))return 'ORDER_BLOCKED';
 const mode=txt(d.fulfillment_mode);
 const logistics=mode==='delivery'&&(!d.logistics_provider||d.logistics_provider==='dfl');
 const pickup=mode==='pickup';
 const externalKitchen=mode==='external_delivery'&&input.allowExternalKitchen===true&&['ifood','food99','keeta'].includes(txt(d.origin))&&['order.production','order.ready'].includes(eventType);
 if(!logistics&&!pickup&&!externalKitchen)return 'MODALITY_BLOCKED';
 if(eventType==='order.pickup_completed')return pickup&&d.completed===true&&at(d.completed_at)&&at(d.pickup_ready_at)?null:'STAGE_NOT_CURRENT';
 if(eventType==='delivery.completed')return logistics&&d.completed===true&&at(d.completed_at)?null:'STAGE_NOT_CURRENT';
 if(d.completed===true)return 'ORDER_COMPLETED';
 if(eventType==='order.payment_confirmed')return d.payment_method==='pix'&&d.is_paid===true&&d.payment_state==='paid'&&d.pix_confirmation_notify_requested===true&&at(d.manual_pix_confirmed_at)&&d.manual_pix_confirmed_at===input.pixConfirmedAt&&!(Array.isArray(d.payment_splits)&&d.payment_splits.length)?null:'PIX_CONFIRMATION_NOT_CURRENT';
 const dispatched=Boolean(route&&(at(route.started_at)||at(route.departure_time)||route.status==='fechada'));
 if(eventType==='order.created')return !dispatched&&!at(d.preparation_started_at)&&!at(d.preparation_ready_at)&&!at(d.pickup_ready_at)&&at(d.created_at||d.createdAt)?null:'STAGE_NOT_CURRENT';
 if(eventType==='order.production')return !dispatched&&at(d.preparation_started_at)&&!at(d.preparation_ready_at)&&!at(d.pickup_ready_at)?null:'STAGE_NOT_CURRENT';
 if(eventType==='order.ready')return !dispatched&&at(pickup?d.pickup_ready_at:d.preparation_ready_at)?null:'STAGE_NOT_CURRENT';
 if(eventType==='delivery.started'||eventType==='delivery.next_stop')return logistics&&dispatched&&route?.status!=='fechada'?null:'STAGE_NOT_CURRENT';
 // Occurrence alerts require their own persisted evidence, not a generic delivery snapshot.
 return 'STAGE_NOT_VERIFIED';
}
