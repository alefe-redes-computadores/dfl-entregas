import { NextRequest,NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { adminDb } from '@/lib/integration/server/admin';
import { botManualEvents,botManualRecipientAuthority } from '@/lib/integration/botManualRecipientAuthority';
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
 if(p.source!=='manual'||!/^entregas:dfl-[A-Za-z0-9-]{12,120}$/.test(id)||!botManualEvents.has(type)||!/^\+?55[1-9]\d{9,10}$/.test(phone))return reply({ok:false},422);
 try{
   const deliveryId=id.slice('entregas:'.length);
   const snap=await adminDb.collection('deliveries').doc(deliveryId).get();
   if(!snap.exists)return reply({ok:true,allowed:false,reason:'ORDER_NOT_FOUND'});
   const delivery=snap.data()||{};
   if(delivery.id&&delivery.id!==deliveryId)return reply({ok:true,allowed:false,reason:'ORDER_ID_MISMATCH'});
   const routeId=txt(delivery.route_id);
   let route=null;
   if(routeId){
     if(!/^[A-Za-z0-9_-]{8,160}$/.test(routeId))return reply({ok:true,allowed:false,reason:'ROUTE_INVALID'});
     const routeSnap=await adminDb.collection('routes').doc(routeId).get();
     if(!routeSnap.exists)return reply({ok:true,allowed:false,reason:'ROUTE_NOT_FOUND'});
     route=routeSnap.data()||{};
   }
   const reason=botManualRecipientAuthority({delivery,deliveryId,eventType:type,phone,route});
   return reply({ok:true,allowed:!reason,...(reason?{reason}:{})});
 }catch{return reply({ok:false},503);}
}
