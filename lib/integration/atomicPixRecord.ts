import type {Delivery} from '@/types';
import {buildIntegrationEvent,buildOutboxRecord} from './contracts';
import {siteDeliveryId} from './site-order';
/** Build a deterministic event from the committed facts; same hash as the server recovery path. */
export async function buildAtomicSitePixRecord(d:Delivery,confirmedAt:string){
 const orderId=d.external_order_id||'',amountCents=Math.round(Number(d.customer_charge??d.value)*100);
 if(d.source_system!=='dfl_site'||!orderId||siteDeliveryId(orderId)!==d.id||d.payment_method!=='pix'||d.is_paid!==true||
  d.payment_state!=='paid'||d.payment_splits?.length||!Number.isSafeInteger(amountCents)||amountCents<=0||!Number.isFinite(Date.parse(confirmedAt)))throw Error('Confirmação Pix inválida.');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([orderId,confirmedAt,amountCents])));
 const eventId='pix-entregas-v1-'+Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 return buildOutboxRecord(buildIntegrationEvent({event_id:eventId,event_type:'delivery.payment_confirmed',source_system:'dfl_entregas',entity_type:'delivery',entity_id:d.id,correlation_id:orderId,occurred_at:confirmedAt,payload:{orderId,deliveryId:d.id,confirmedAt,amountCents,method:'pix',paid:true}}),confirmedAt);
}
