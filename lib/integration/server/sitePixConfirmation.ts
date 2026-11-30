import 'server-only';
import { adminDb } from './admin';
import { externalIdentityLinkId,INTEGRATION_COLLECTIONS } from '../identity';
import type { IntegrationEventEnvelope } from '../contracts';
import { siteDeliveryId } from '../site-order';
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
export async function consumeSitePixConfirmation(event:IntegrationEventEnvelope){
 const p=event.payload as Record<string,unknown>,orderId=text(p?.orderId),id=text(p?.deliveryId),at=text(p?.confirmedAt),cents=p?.amountCents;
 if(event.event_type!=='order.payment_confirmed'||event.source_system!=='dfl_site'||event.entity_type!=='order'||event.entity_id!==orderId||!/^[A-Za-z0-9_-]{1,160}$/.test(orderId)||siteDeliveryId(orderId)!==id||p.method!=='pix'||p.paid!==true||!Number.isSafeInteger(cents)||Number(cents)<=0||!Number.isFinite(Date.parse(at))||Date.parse(at)>Date.now()+30000||!/^pix-site-v1-[a-f0-9]{64}$/.test(event.event_id)||!/^pix-entregas-v1-[a-f0-9]{64}$/.test(event.causation_id||''))throw Error('Espelho Pix inválido.');
 const ref=adminDb.collection('deliveries').doc(id),inbox=adminDb.collection(INTEGRATION_COLLECTIONS.inbox).doc(encodeURIComponent(event.event_id));
 const link=adminDb.collection(INTEGRATION_COLLECTIONS.identities).doc(externalIdentityLinkId({source_system:'dfl_site',external_entity_type:'order',external_entity_id:orderId}));
 return adminDb.runTransaction(async tx=>{
  const [seen,linked,snap]=await Promise.all([tx.get(inbox),tx.get(link),tx.get(ref)]),d=snap.data()||{},l=linked.data()||{};
  if(!snap.exists||!linked.exists||l.local_entity_id!==id||l.external_entity_id!==orderId||l.source_system!=='dfl_site'||d.source_system!=='dfl_site'||d.external_order_id!==orderId||d.payment_method!=='pix'||Math.round(Number(d.customer_charge??d.value)*100)!==cents||/cancel|reembols|devolv/i.test(text(d.site_order_status)))throw Error('Espelho Pix diverge do pedido.');
  if(seen.exists)return {already_processed:true};
  const existing=text(d.site_payment_confirmed_at);
  if(existing&&Date.parse(existing)>Date.parse(at))throw Error('Espelho Pix superado.');
  const now=new Date().toISOString();
  tx.update(ref,{is_paid:true,payment_state:'paid',site_payment_confirmed_at:at,site_payment_confirmation_event_id:event.event_id,updated_at:now});
  tx.create(inbox,{event_id:event.event_id,event_type:event.event_type,source_system:event.source_system,entity_type:event.entity_type,entity_id:event.entity_id,schema_version:event.schema_version,local_entity_type:'delivery',local_entity_id:id,status:'processed',received_at:now,processed_at:now,updated_at:now});
  return {already_processed:false};
 });
}
