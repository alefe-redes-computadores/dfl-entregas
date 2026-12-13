import {NextRequest,NextResponse} from 'next/server';
import {buildAtomicManualPixRecord} from '@/lib/integration/atomicPixRecord';
import {sitePixHashParts} from '@/lib/delivery-finance';
import type {Delivery} from '@/types';
import {createHash} from 'node:crypto';
import {adminAuth,adminDb} from '@/lib/integration/server/admin';
import {isSuperadminUid} from '@/lib/access/roles';
import {isSiteDeliveryId,siteDeliveryId} from '@/lib/integration/site-order';
import {buildIntegrationEvent,buildOutboxRecord} from '@/lib/integration/contracts';
import {drainReverseIntegrationEventIds} from '@/lib/integration/server/reverseRelay';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const native=new Set(['https://localhost','http://localhost','capacitor://localhost']);
const headers=(r:NextRequest):Record<string,string>=>native.has(r.headers.get('origin')||'')?{'access-control-allow-origin':r.headers.get('origin')!,'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'authorization, content-type','vary':'Origin'}:{};
const reply=(r:NextRequest,v:unknown,status=200)=>NextResponse.json(v,{status,headers:{...headers(r),'cache-control':'private, no-store'}});
export function OPTIONS(r:NextRequest){return new NextResponse(null,{status:native.has(r.headers.get('origin')||'')?204:403,headers:headers(r)});}
export async function GET(r:NextRequest){
 const bearer=r.headers.get('authorization')||'';
 if(!bearer.startsWith('Bearer '))return reply(r,{ok:false},401);
 try{const actor=await adminAuth.verifyIdToken(bearer.slice(7),true);if(!isSuperadminUid(actor.uid))return reply(r,{ok:false},403);}catch{return reply(r,{ok:false},401);}
 return reply(r,{ok:true,notifyEnabled:process.env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED==='true',cashToPixEnabled:process.env.DFL_SITE_CASH_PIX_V1_ENABLED==='true'&&process.env.DFL_BOT_PIX_SYNC_ENABLED==='true'});
}
export async function POST(r:NextRequest){
 const bearer=r.headers.get('authorization')||'';
 if(!bearer.startsWith('Bearer '))return reply(r,{ok:false},401);
 try{const actor=await adminAuth.verifyIdToken(bearer.slice(7),true);if(!isSuperadminUid(actor.uid))return reply(r,{ok:false},403);}catch{return reply(r,{ok:false},401);}

 try{
  const raw=await r.text();if(raw.length>512)return reply(r,{ok:false},422);
  const p=JSON.parse(raw),id=String(p?.deliveryId||'');
  if(/^dfl-[A-Za-z0-9-]{12,120}$/.test(id)){
   if(Object.keys(p).some(k=>k!=='deliveryId'&&k!=='recover')||(p.recover!==undefined&&p.recover!==true))return reply(r,{ok:false},422);
   if(process.env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED!=='true')return reply(r,{ok:false,status:'off'},409);
   const result=await adminDb.runTransaction(async tx=>{
    const ref=adminDb.collection('deliveries').doc(id),snap=await tx.get(ref);
    if(!snap.exists)throw Error('Pedido não encontrado.');
    const d={...snap.data(),id} as Delivery;
    const at=d.manual_pix_confirmed_at||(p.recover===true?new Date().toISOString():'');
    if(!at||!Number.isFinite(Date.parse(at))||Date.parse(at)>Date.now()+30000)throw Error('Sem confirmação persistida.');
    // Explicit owner review, without changing amount, payment method or financial state.
    const event=buildAtomicManualPixRecord({...d,pix_confirmation_notify_requested:p.recover===true?true:d.pix_confirmation_notify_requested},at);
    if(!event)throw Error('Pedido não elegível.');
    const out=adminDb.collection('integration_outbox').doc(encodeURIComponent(event.event_id)),seen=await tx.get(out);
    if(!seen.exists){tx.create(out,event);if(p.recover===true)tx.update(ref,{manual_pix_confirmed_at:at,pix_confirmation_notify_requested:true});}
    return event.event_id;
   });
   const ack=await drainReverseIntegrationEventIds([result]);
   return reply(r,{ok:ack.ok,status:ack.ok?'queued':'review_required'},ack.ok?200:503);
  }
  if(process.env.DFL_BOT_PIX_SYNC_ENABLED!=='true')return reply(r,{ok:true,status:'off'});
  if(!isSiteDeliveryId(id)||Object.keys(p).length!==1)return reply(r,{ok:false},422);
  const result=await adminDb.runTransaction(async tx=>{
   const snap=await tx.get(adminDb.collection('deliveries').doc(id)),d=snap.data()||{};
   const orderId=String(d.external_order_id||''),confirmedAt=String(d.site_payment_confirmed_at||''),amountCents=Math.round(Number(d.customer_charge??d.value)*100);
   if(!snap.exists||d.source_system!=='dfl_site'||siteDeliveryId(orderId)!==id||d.payment_method!=='pix'||d.is_paid!==true||d.payment_state!=='paid'||d.payment_splits?.length||
      !Number.isFinite(Date.parse(confirmedAt))||Date.parse(confirmedAt)>Date.now()+30000||!Number.isSafeInteger(amountCents)||amountCents<=0||/cancel|reembols|devolv/i.test(String(d.site_order_status||'')))throw Error('Pagamento sem prova persistida.');
   const parts=sitePixHashParts({...d,id} as Delivery,orderId,confirmedAt,amountCents);
   const eventId='pix-entregas-v1-'+createHash('sha256').update(JSON.stringify(parts)).digest('hex');
   const ref=adminDb.collection('integration_outbox').doc(encodeURIComponent(eventId)),seen=await tx.get(ref);
   if(!seen.exists){
     const event=buildIntegrationEvent({event_id:eventId,event_type:'delivery.payment_confirmed',source_system:'dfl_entregas',entity_type:'delivery',entity_id:id,correlation_id:orderId,occurred_at:confirmedAt,payload:{orderId,deliveryId:id,confirmedAt,amountCents,method:'pix',paid:true,...(parts.length===4?{cashToPixV1:true}:{}),...(d.pix_confirmation_notify_requested===true?{notifyCustomer:true}:{})}});
     tx.create(ref,buildOutboxRecord(event));
   }
   return eventId;
  });
  const ack=await drainReverseIntegrationEventIds([result]);
  return reply(r,{ok:ack.ok,status:ack.ok?'confirmed':'review_required'},ack.ok?200:503);
 }catch{return reply(r,{ok:false,status:'review_required'},503);}
}
