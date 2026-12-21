import type {Delivery} from '@/types';
import {buildIntegrationEvent,buildOutboxRecord} from './contracts';
import {integrationEventId} from './idempotency';
import {siteDeliveryId} from './site-order';

/** Durable reverse receipt only for a confirmed, exact Site commercial revision.
 * Legacy kitchen reviews remain local; no synthetic commercial authority. */
export function buildAtomicPreparationReviewRecord(delivery:Delivery){
  const ref=delivery.site_commercial_revision_ref,review=delivery.preparation_review;
  const orderId=delivery.external_order_id||'';
  if(!ref||!review||!review.acknowledged_at)return null;
  if(delivery.source_system!=='dfl_site'||!orderId||delivery.id!==siteDeliveryId(orderId)||
    !Number.isSafeInteger(ref.revision)||ref.revision<1||review.event_id!==ref.eventId||
    !ref.eventId.startsWith('evt-v1__order.updated__'+encodeURIComponent(orderId)+'__commercial-')||
    !Number.isFinite(Date.parse(review.acknowledged_at))||
    Date.parse(review.acknowledged_at)<Date.parse(review.occurred_at))throw Error('Revisão comercial inválida.');
  const eventType='delivery.preparation_review_acknowledged';
  const eventId=integrationEventId({event_type:eventType,entity_id:delivery.id,occurrence_id:'revision-'+ref.revision});
  return buildOutboxRecord(buildIntegrationEvent({event_id:eventId,event_type:eventType,source_system:'dfl_entregas',
    entity_type:'delivery',entity_id:delivery.id,correlation_id:orderId,causation_id:ref.eventId,
    occurred_at:review.acknowledged_at,payload:{externalOrderId:orderId,externalOrderSource:'dfl_site',deliveryId:delivery.id,
      commercialRevisionRef:ref,acknowledgedAt:review.acknowledged_at}}),review.acknowledged_at);
}
