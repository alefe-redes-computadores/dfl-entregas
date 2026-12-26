import { NextRequest,NextResponse } from 'next/server';
import { provenPaymentMethod } from '@/lib/payment-evidence';
import { timingSafeEqual } from 'node:crypto';
import { adminDb } from '@/lib/integration/server/admin';
import { botManualEvents,botManualRecipientAuthority } from '@/lib/integration/botManualRecipientAuthority';
import { planManualNextStopTransition } from '@/lib/integration/manualNextStopPolicy';
import { botRecoveryStages } from '@/lib/integration/botRecoveryPolicy';
import type { Delivery,Route } from '@/types';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{'cache-control':'private, no-store'}});
const txt=(x:unknown)=>typeof x==='string'?x.trim():'';
export async function POST(req:NextRequest){
 const secret=process.env.DFL_MESSAGING_WORKER_TOKEN?.trim()||'';
 const supplied=req.headers.get('x-dfl-messaging-worker-token')||'';
 const expected=Buffer.from(secret),actual=Buffer.from(supplied);
 if(!secret||expected.length!==actual.length||!timingSafeEqual(expected,actual))return reply({ok:false},401);
 let p:Record<string,unknown>;
 try{const raw=await req.text();if(raw.length>2048)throw Error();p=JSON.parse(raw);if(!p||typeof p!=='object'||Array.isArray(p))throw Error();}catch{return reply({ok:false},422);}
 const id=txt(p.orderId),type=txt(p.eventType),phone=txt(p.phone);
 if(p.source!=='manual'||!/^entregas:dfl-[A-Za-z0-9-]{12,120}$/.test(id)||!(botManualEvents.has(type)||type==='tracking.initial')||!/^\+?55[1-9]\d{9,10}$/.test(phone))return reply({ok:false},422);
 try{
   const deliveryId=id.slice('entregas:'.length);
   const snap=await adminDb.collection('deliveries').doc(deliveryId).get();
   if(!snap.exists)return reply({ok:true,allowed:false,reason:'ORDER_NOT_FOUND'});
   const delivery=snap.data()||{};
   if(delivery.id&&delivery.id!==deliveryId)return reply({ok:true,allowed:false,reason:'ORDER_ID_MISMATCH'});
   if(type==='tracking.initial'){
     const {explicitBrazilPhone}=await import('@/lib/phone');
     const {mayIssueNewTrackingGrant,canonicalOrderKey}=await import('@/lib/tracking/gate1/core');
     const allowed=Boolean(explicitBrazilPhone(txt(delivery.phone)))&&explicitBrazilPhone(txt(delivery.phone))===explicitBrazilPhone(phone)&&
       delivery.notify_whatsapp===true&&delivery.manual_messaging_opt_in_v1===true&&!delivery.developer_test&&!delivery.exclude_from_reports&&!delivery.owner_order_context&&
       delivery.source_system!=='dfl_site'&&!delivery.external_order_id&&['loja','manual','ifood','food99','keeta'].includes(txt(delivery.origin))&&
       ['delivery','pickup'].includes(txt(delivery.fulfillment_mode))&&
       (delivery.fulfillment_mode==='pickup'||!delivery.logistics_provider||delivery.logistics_provider==='dfl')&&canonicalOrderKey({...delivery,id:deliveryId})===id&&mayIssueNewTrackingGrant(delivery);
     return reply({ok:true,allowed});
   }
   const routeId=txt(delivery.route_id);
   let route=null;
   if(routeId){
     if(!/^[A-Za-z0-9_-]{8,160}$/.test(routeId))return reply({ok:true,allowed:false,reason:'ROUTE_INVALID'});
     const routeSnap=await adminDb.collection('routes').doc(routeId).get();
     if(!routeSnap.exists)return reply({ok:true,allowed:false,reason:'ROUTE_NOT_FOUND'});
     route=routeSnap.data()||{};
   }
   if(type==='order.payment_confirmed'&&process.env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED!=='true')return reply({ok:true,allowed:false,reason:'PIX_OFF'});
   let reason=botManualRecipientAuthority({delivery,deliveryId,eventType:type,phone,contactRevision:txt(p.contactRevision),pixConfirmedAt:txt(p.stageOccurredAt),route,allowExternalKitchen:p.recovery===true&&process.env.DFL_BOT_MARKETPLACE_KITCHEN_ENABLED==='true'});
   if(!reason&&p.recovery===true){
     if(process.env.DFL_BOT_RECOVERY_ENABLED!=='true')reason='RECOVERY_DISABLED';
     else {
       const members=routeId?await adminDb.collection('deliveries').where('route_id','==',routeId).limit(101).get():null;
       if(members&&members.size>100)reason='ROUTE_LIMIT';
       else if(!botRecoveryStages({...delivery,id:deliveryId} as Delivery,route?{...route,id:routeId} as Route:undefined,members?.docs.map(doc=>({...doc.data(),id:doc.id}) as Delivery)||[],Date.now(),process.env.DFL_BOT_MARKETPLACE_KITCHEN_ENABLED==='true').some(stage=>stage.eventType===type&&stage.occurredAt===txt(p.stageOccurredAt)))reason='STAGE_NOT_CURRENT';
     }
   }
   if(!reason&&type==='delivery.next_stop'){
     if(!route||!routeId)return reply({ok:true,allowed:false,reason:'ROUTE_NOT_FOUND'});
     const members=await adminDb.collection('deliveries').where('route_id','==',routeId).limit(101).get();
     const current=planManualNextStopTransition({route:{...route,id:routeId} as Route,
       deliveries:members.docs.map(doc=>({...doc.data(),id:doc.id}) as Delivery),now:Date.now()});
     if(!current||current.completedAt!==txt(p.previousStopCompletedAt)||
        !current.nextDeliveries.some(item=>item.id===deliveryId))reason='NEXT_STOP_CHANGED';
   }
   return reply({ok:true,allowed:!reason,...(reason?{reason}:{payment_confirmed:delivery.is_paid===true||delivery.payment_state==='paid',payment_method:txt(provenPaymentMethod(delivery)).slice(0,40),...(type==='order.payment_confirmed'?{pix_confirmed_at:delivery.manual_pix_confirmed_at,pix_amount_cents:Math.round(Number(delivery.customer_charge??delivery.value)*100),pix_fulfillment:delivery.fulfillment_mode}:{})})});
 }catch{return reply({ok:false},503);}
}
