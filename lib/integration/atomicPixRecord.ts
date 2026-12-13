import type {Delivery} from '@/types';
import {buildIntegrationEvent,buildOutboxRecord} from './contracts';
import {explicitBrazilPhone} from '@/lib/phone';
import {siteDeliveryId} from './site-order';
import {sitePixHashParts} from '@/lib/delivery-finance';
/** Build a deterministic event from the committed facts; same hash as the server recovery path. */
export async function buildAtomicSitePixRecord(d:Delivery,confirmedAt:string){
 const orderId=d.external_order_id||'',amountCents=Math.round(Number(d.customer_charge??d.value)*100);
 if(d.source_system!=='dfl_site'||!orderId||siteDeliveryId(orderId)!==d.id||d.payment_method!=='pix'||d.is_paid!==true||
  d.payment_state!=='paid'||d.payment_splits?.length||!Number.isSafeInteger(amountCents)||amountCents<=0||!Number.isFinite(Date.parse(confirmedAt)))throw Error('Confirmação Pix inválida.');
 const parts=sitePixHashParts(d,orderId,confirmedAt,amountCents);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(parts)));
 const eventId='pix-entregas-v1-'+Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 return buildOutboxRecord(buildIntegrationEvent({event_id:eventId,event_type:'delivery.payment_confirmed',source_system:'dfl_entregas',entity_type:'delivery',entity_id:d.id,correlation_id:orderId,occurred_at:confirmedAt,payload:{orderId,deliveryId:d.id,confirmedAt,amountCents,method:'pix',paid:true,...(parts.length===4?{cashToPixV1:true}:{}),...(d.pix_confirmation_notify_requested===true?{notifyCustomer:true}:{})}}),confirmedAt);
}

/** Durable manual handoff: committed atomically with the actual payment. */
export function buildAtomicManualPixRecord(d:Delivery,confirmedAt:string){
 const cents=Math.round(Number(d.customer_charge??d.value)*100),phone=explicitBrazilPhone(d.phone||'');
 if(!/^dfl-[A-Za-z0-9-]{12,120}$/.test(d.id)||d.source_system==='dfl_site'||d.external_order_id||d.payment_method!=='pix'||d.is_paid!==true||d.payment_state!=='paid'||d.payment_splits?.length||d.completed||d.operational_dismissed_at||d.developer_test||d.exclude_from_reports||d.owner_order_context||!['loja','manual','ifood','food99','keeta'].includes(d.origin)||!['delivery','pickup'].includes(d.fulfillment_mode||'')||(d.fulfillment_mode==='delivery'&&d.logistics_provider&&d.logistics_provider!=='dfl')||!phone||d.notify_whatsapp!==true||d.manual_messaging_opt_in_v1!==true||d.pix_confirmation_notify_requested!==true||!Number.isSafeInteger(cents)||cents<=0||!Number.isFinite(Date.parse(confirmedAt)))return null;
 return buildOutboxRecord(buildIntegrationEvent({event_id:'manual-pix-confirmed-v1__'+d.id,event_type:'delivery.payment_confirmed',source_system:'dfl_entregas',entity_type:'delivery',entity_id:d.id,occurred_at:confirmedAt,payload:{manualPixV1:true,deliveryId:d.id,confirmedAt,amountCents:cents,phone:'55'+phone,customerName:(d.customer_name||'').slice(0,80),contactRevision:d.manual_contact_revision||'',fulfillmentMode:d.fulfillment_mode,orderNumber:d.order_id||''}}),confirmedAt);
}
