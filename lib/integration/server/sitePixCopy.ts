import 'server-only';
import {createHash} from 'node:crypto';
import {adminDb} from './admin';
import { integrationEventFingerprint, assertIntegrationReceipt } from './receiptIntegrity';
import {externalIdentityLinkId,INTEGRATION_COLLECTIONS} from '../identity';
import {siteDeliveryId} from '../site-order';
import type {IntegrationEventEnvelope} from '../contracts';
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
// Chave copiada e "já paguei" são avisos do cliente: nenhum dos dois confirma o recebimento.
const PIX_SIGNALS={
 'order.pix_key_copied':{at:'copiedAt',field:'site_pix_key_copied_at',id:'pix-copy-v1-',invalid:'Evento de cópia Pix inválido.',diverges:'Cópia Pix diverge do pedido.'},
 'order.pix_payment_informed':{at:'informedAt',field:'site_pix_informed_at',id:'pix-informed-v1-',invalid:'Aviso de pagamento Pix inválido.',diverges:'Aviso de pagamento Pix diverge do pedido.'},
} as const;
export const isSitePixSignal=(type:string):type is keyof typeof PIX_SIGNALS=>Object.prototype.hasOwnProperty.call(PIX_SIGNALS,type);
export async function consumeSitePixSignal(event:IntegrationEventEnvelope){
 const signal=isSitePixSignal(event.event_type)?PIX_SIGNALS[event.event_type]:undefined;
 const p=event.payload as Record<string,unknown>,orderId=text(p?.orderId),id=text(p?.deliveryId),at=signal?text(p?.[signal.at]):'';
 if(!signal||event.source_system!=='dfl_site'||event.entity_type!=='order'||event.entity_id!==orderId||!/^[A-Za-z0-9_-]{1,160}$/.test(orderId)||siteDeliveryId(orderId)!==id||at!==event.occurred_at||!Number.isFinite(Date.parse(at))||Date.parse(at)>Date.now()+30000||event.event_id!==signal.id+createHash('sha256').update(orderId).digest('hex'))throw Error(signal?.invalid||'Aviso Pix inválido.');
 const fingerprint=integrationEventFingerprint(event);
 const ref=adminDb.collection('deliveries').doc(id),inbox=adminDb.collection(INTEGRATION_COLLECTIONS.inbox).doc(encodeURIComponent(event.event_id));
 const link=adminDb.collection(INTEGRATION_COLLECTIONS.identities).doc(externalIdentityLinkId({source_system:'dfl_site',external_entity_type:'order',external_entity_id:orderId}));
 return adminDb.runTransaction(async tx=>{
  const [seen,linked,snap]=await Promise.all([tx.get(inbox),tx.get(link),tx.get(ref)]),d=snap.data()||{},l=linked.data()||{};
  if(!snap.exists||!linked.exists||l.local_entity_id!==id||l.external_entity_id!==orderId||l.source_system!=='dfl_site'||d.source_system!=='dfl_site'||d.external_order_id!==orderId||d.payment_method!=='pix')throw Error(signal.diverges);
  if(seen.exists){assertIntegrationReceipt(event,seen.data(),'delivery',id,fingerprint);return {already_processed:true};}
  const now=new Date().toISOString();
  if(!Number.isFinite(Date.parse(text(d[signal.field]))))tx.update(ref,{[signal.field]:at,updated_at:now});
  tx.create(inbox,{event_id:event.event_id,event_type:event.event_type,source_system:event.source_system,entity_type:event.entity_type,entity_id:orderId,schema_version:event.schema_version,event_fingerprint_v1:fingerprint,local_entity_type:'delivery',local_entity_id:id,status:'processed',received_at:now,processed_at:now,updated_at:now});
  return {already_processed:false};
 });
}
