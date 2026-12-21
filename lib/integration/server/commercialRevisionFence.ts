import 'server-only';
import { adminDb } from './admin';
import { siteDeliveryId } from '../site-order';
import { nextEntityRevision } from '@/lib/store/guardedEntityUpdate';

export type RevisionFence={orderId:string;eventId:string;revision:number;baseCents:number;nextCents:number};
export function parseRevisionFence(raw:unknown):RevisionFence&{action:'reserve'|'release'} {
 if(!raw||typeof raw!=='object')throw Error('REVISION_INVALID');
 const v=raw as Record<string,unknown>;
 if(!['reserve','release'].includes(String(v.action))||typeof v.orderId!=='string'||!/^[A-Za-z0-9_-]{8,80}$/.test(v.orderId)||
 typeof v.eventId!=='string'||!v.eventId.startsWith('evt-v1__order.updated__'+v.orderId+'__commercial-')||v.eventId.length>300||
 !Number.isSafeInteger(v.revision)||Number(v.revision)<1||!Number.isSafeInteger(v.baseCents)||Number(v.baseCents)<1||!Number.isSafeInteger(v.nextCents)||Number(v.nextCents)<1)
 throw Error('REVISION_INVALID');
 return {action:v.action as 'reserve'|'release',orderId:v.orderId,eventId:v.eventId,revision:Number(v.revision),baseCents:Number(v.baseCents),nextCents:Number(v.nextCents)};
}
// The reservation and departure read/write the same Delivery and Route documents.
// No timeout unlock: a lost reply is ambiguous until the Site's durable decision.
export async function applyRevisionFence(input:ReturnType<typeof parseRevisionFence>){
 const {action,...fence}=input;
 const ref=adminDb.collection('deliveries').doc(siteDeliveryId(fence.orderId));
 const receipt=adminDb.collection('commercial_revision_fences').doc(encodeURIComponent(fence.eventId));
 return adminDb.runTransaction(async tx=>{
  const [snap,seen]=await Promise.all([tx.get(ref),tx.get(receipt)]);
  const d=snap.data(), saved=seen.data();
  if(saved&&Object.entries(fence).some(([key,value])=>saved.fence?.[key]!==value))throw Error('REVISION_CONFLICT');
  if(action==='release'){
   if(saved?.state==='applied')throw Error('REVISION_CONFLICT');
   if(d?.site_commercial_revision_fence?.eventId===fence.eventId)tx.update(ref,{site_commercial_revision_fence:null,updated_at:nextEntityRevision(d.updated_at??null)});
   tx.set(receipt,{fence,state:'released'});
   return {state:'released'};
  }
  if(saved?.state==='released')throw Error('REVISION_CONFLICT');
  if(saved?.state==='applied')return {state:'applied'};
  if(saved?.state==='reserved'&&d?.site_commercial_revision_fence?.eventId===fence.eventId)return {state:'reserved'};
  if(!snap.exists||!d||d.source_system!=='dfl_site'||d.external_order_id!==fence.orderId||d.completed||d.operational_dismissed_at||
     /cancel|finaliz|conclu|entregue|retirad|saiu para entrega/i.test(String(d.site_order_status))||d.site_commercial_revision_fence||
     Number(d.site_commercial_revision_ref?.revision??0)!==fence.revision-1||Math.round(Number(d.value)*100)!==fence.baseCents)throw Error('REVISION_OPERATIONAL_CONFLICT');
  if(d.route_id){
   const route=await tx.get(adminDb.collection('routes').doc(d.route_id));
   if(!route.exists||route.data()?.status!=='aberta'||route.data()?.started_at||route.data()?.departure_time)throw Error('REVISION_OPERATIONAL_CONFLICT');
  }
  if(fence.baseCents!==fence.nextCents&&(d.is_paid||d.payment_state==='paid'||d.site_payment_confirmed_at||d.manual_pix_confirmed_at||d.site_cash_pix_conversion_v1||d.payment_splits?.length))throw Error('REVISION_PAYMENT_REVIEW');
  tx.update(ref,{site_commercial_revision_fence:fence,updated_at:nextEntityRevision(d.updated_at??null)});
  tx.set(receipt,{fence,state:'reserved'});
  return {state:'reserved'};
 });
}
