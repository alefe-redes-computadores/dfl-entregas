import 'server-only';
import { adminDb } from './admin';
import { integrationEventFingerprint, assertIntegrationReceipt } from './receiptIntegrity';
import { externalIdentityLinkId, INTEGRATION_COLLECTIONS } from '../identity';
import type { IntegrationEventEnvelope } from '../contracts';
import { siteDeliveryId } from '../site-order';
import { contactE164,contactText,contactRevisionPattern,contactMirrorDecision } from '../contactCorrectionPolicy';

export async function consumeSiteContactCorrection(event:IntegrationEventEnvelope){
  const p=event.payload as Record<string,unknown>,orderId=contactText(p?.orderId),id=contactText(p?.deliveryId),
    revision=contactText(p?.revision),previousRevision=contactText(p?.previousRevision),phone=contactE164(p?.phoneE164),
    at=contactText(p?.correctedAt);
  if(event.event_type!=='order.contact_corrected'||event.source_system!=='dfl_site'||event.entity_type!=='order'||
    !/^[A-Za-z0-9_-]{1,160}$/.test(orderId)||event.entity_id!==orderId||siteDeliveryId(orderId)!==id||
    !contactRevisionPattern.test(revision)||(previousRevision&&!contactRevisionPattern.test(previousRevision))||
    revision===previousRevision||event.causation_id!==revision||!phone||phone!==p.phoneE164||
    typeof p.consent!=='boolean'||at!==event.occurred_at||!Number.isFinite(Date.parse(at)))
    throw Error('Espelho de contato inválido.');
  const fingerprint=integrationEventFingerprint(event);
  const ref=adminDb.collection('deliveries').doc(id);
  const inbox=adminDb.collection(INTEGRATION_COLLECTIONS.inbox).doc(encodeURIComponent(event.event_id));
  const identity=adminDb.collection(INTEGRATION_COLLECTIONS.identities).doc(externalIdentityLinkId({
    source_system:'dfl_site',external_entity_type:'order',external_entity_id:orderId}));
  return adminDb.runTransaction(async tx=>{
    const [seen,linked,snap]=await Promise.all([tx.get(inbox),tx.get(identity),tx.get(ref)]);
    const d=snap.data()||{},link=linked.data()||{};
    if(!snap.exists||!linked.exists||d.source_system!=='dfl_site'||d.external_order_id!==orderId||
      link.source_system!=='dfl_site'||link.external_entity_type!=='order'||link.external_entity_id!==orderId||
      link.local_entity_type!=='delivery'||link.local_entity_id!==id)throw Error('Vínculo externo inconsistente.');
    if(seen.exists){
      assertIntegrationReceipt(event,seen.data(),'delivery',id,fingerprint);
      if(seen.data()?.contact_revision!==revision||seen.data()?.local_entity_id!==id)throw Error('Recibo conflitante.');
      return {already_processed:true};
    }
    const decision=contactMirrorDecision(d.site_contact_revision,previousRevision,revision);
    if(decision==='conflict')throw Error('Revisão de contato anterior ainda não reconciliada.');
    const now=new Date().toISOString();
    if(decision==='apply')tx.update(ref,{phone,site_contact_revision:revision,site_contact_corrected_at:at,
      site_contact_consent:p.consent,updated_at:now});
    // O ID do Customer permanece intacto, não sobrescreve telefones de outros pedidos.
    tx.create(inbox,{event_id:event.event_id,event_type:event.event_type,source_system:event.source_system,
      entity_type:event.entity_type,entity_id:event.entity_id,schema_version:event.schema_version,event_fingerprint_v1:fingerprint,
      local_entity_type:'delivery',local_entity_id:id,contact_revision:revision,status:'processed',
      received_at:now,processed_at:now,updated_at:now});
    return {already_processed:decision==='duplicate'};
  });
}
