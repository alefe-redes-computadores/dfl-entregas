import {NextRequest,NextResponse} from 'next/server';
import {createHash,createHmac} from 'node:crypto';
import {adminAuth,adminDb} from '@/lib/integration/server/admin';
import {isSuperadminUid} from '@/lib/access/roles';
import {botRecoveryEvents,botRecoveryStages,type BotRecoveryStage} from '@/lib/integration/botRecoveryPolicy';
import {normalizeManualMessagePhone} from '@/lib/integration/manualMessagingPolicy';
import {manualPickupItems} from '@/lib/integration/manualPickupPolicy';
import type {Delivery,Route} from '@/types';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const native=new Set(['https://localhost','http://localhost','capacitor://localhost']);
const headers=(req:NextRequest):Record<string,string>=>{const origin=req.headers.get('origin')||'';return native.has(origin)?{'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type','vary':'Origin'}:{}};
const reply=(req:NextRequest,data:unknown,status=200)=>NextResponse.json(data,{status,headers:{...headers(req),'cache-control':'private, no-store'}});
export function OPTIONS(req:NextRequest){return new NextResponse(null,{status:native.has(req.headers.get('origin')||'')?204:403,headers:headers(req)});}
const sha=(v:string)=>createHash('sha256').update(v).digest('hex');
export async function POST(req:NextRequest){
 const bearer=req.headers.get('authorization')||'';
 if(!bearer.startsWith('Bearer '))return reply(req,{ok:false},401);
 try{const actor=await adminAuth.verifyIdToken(bearer.slice(7),true);if(!isSuperadminUid(actor.uid))return reply(req,{ok:false},403);}catch{return reply(req,{ok:false},401);}
 if(process.env.DFL_BOT_RECOVERY_ENABLED!=='true'||process.env.DFL_MANUAL_MESSAGING_ENABLED!=='true'||process.env.DFL_MANUAL_MESSAGING_KILL_SWITCH!=='false')return reply(req,{ok:true,status:'off'});
 let input:Record<string,unknown>;
 try{const raw=await req.text();if(raw.length>2048)throw Error();input=JSON.parse(raw);if(!input||typeof input!=='object'||Array.isArray(input))throw Error();}catch{return reply(req,{ok:false},422);}
 const id=String(input.deliveryId||'');
 const stages=Array.isArray(input.stages)?input.stages:[];
 if(!/^dfl-[A-Za-z0-9-]{12,120}$/.test(id)||!stages.length||stages.length>2||new Set(stages).size!==stages.length||stages.some(x=>!botRecoveryEvents.has(x as BotRecoveryStage)))return reply(req,{ok:false},422);
 const configured=process.env.DFL_SITE_INTEGRATION_URL||'',secret=process.env.DFL_INTEGRATION_SIGNING_SECRET||'';
 try{
  const target=new URL(configured);
  if(!secret||target.protocol!=='https:'||!['dafamilialanches.com.br','www.dafamilialanches.com.br','dafamilialanches.vercel.app'].includes(target.hostname)||target.port||target.username||target.password)return reply(req,{ok:false},503);
  const snap=await adminDb.collection('deliveries').doc(id).get();
  if(!snap.exists)return reply(req,{ok:true,status:'skipped'});
  const d={...snap.data(),id} as Delivery;
  if(d.notify_whatsapp!==true||d.manual_messaging_opt_in_v1!==true||!d.manual_contact_revision||d.manual_contact_revision!==input.contactRevision)return reply(req,{ok:true,status:'skipped',reason:'consent_changed'});
  const phone=normalizeManualMessagePhone(d.phone);
  if(!phone)return reply(req,{ok:true,status:'skipped',reason:'invalid_phone'});
  let route:Route|undefined,members:Delivery[]=[];
  if(d.route_id){
    const [routeSnap,items]=await Promise.all([adminDb.collection('routes').doc(d.route_id).get(),adminDb.collection('deliveries').where('route_id','==',d.route_id).limit(101).get()]);
    if(!routeSnap.exists||items.size>100)return reply(req,{ok:true,status:'skipped',reason:'route_changed'});
    route={...routeSnap.data(),id:d.route_id} as Route;members=items.docs.map(x=>({...x.data(),id:x.id} as Delivery));
  }
  const now=Date.now(),requested=new Date(now).toISOString();
  const current=botRecoveryStages(d,route,members,now,process.env.DFL_BOT_MARKETPLACE_KITCHEN_ENABLED==='true');
  if(stages.some(stage=>!current.some(item=>item.eventType===stage)))return reply(req,{ok:true,status:'skipped',reason:'stage_changed'});
  const results=[];
  for(const stage of current.filter(item=>stages.includes(item.eventType))){
    const key=sha('bot-recovery-v1|'+id+'|'+stage.eventType+'|'+d.manual_contact_revision);
    const eventId='bot-recovery-v1__'+stage.eventType+'__'+id+'__'+key;
    const event={event_id:eventId,source:'manual',event_type:stage.eventType,order_id:'entregas:'+id,occurred_at:stage.occurredAt,customer_phone:phone,customer_name:(d.customer_name||'').slice(0,80),payload:{
      bot_recovery_v1:true,recovery_key:key,manual_contact_revision:d.manual_contact_revision,
      stage_occurred_at:stage.occurredAt,recovery_requested_at:requested,
      delivery_id:id,fulfillment_mode:d.fulfillment_mode,origin:d.origin,logistics_provider:d.logistics_provider||'dfl',
      manual_messaging_opt_in_v1:true,notify_whatsapp:true,completed:d.completed===true,
      order_number:d.order_id||'',total:Number(d.customer_charge??d.value)||0,payment_method:d.payment_method,payment_state:d.payment_state||'',is_paid:d.is_paid===true,
      ...(stage.eventType==='order.created'?{items:manualPickupItems(d.manual_order_items),observation:d.observation||'',address:d.address_string||'',change_for:d.change_for}:{}),
      ...(stage.previousStopCompletedAt?{previous_stop_completed:true,previous_stop_completed_at:stage.previousStopCompletedAt}:{}),
    }};
    const body=JSON.stringify(event),stamp=String(Date.now());
    const signature=createHmac('sha256',secret).update(stamp+'.'+body,'utf8').digest('hex');
    const res=await fetch(target.origin+'/api/integration/manual-messaging',{method:'POST',headers:{'content-type':'application/json','x-dfl-timestamp':stamp,'x-dfl-signature':signature,'x-dfl-event-id':eventId},body,signal:AbortSignal.timeout(14000),cache:'no-store',redirect:'error'});
    const ack=await res.json().catch(()=>null);
    if(!res.ok||ack?.ok!==true){results.push({stage:stage.eventType,status:'review_required'});break;}
    results.push({stage:stage.eventType,status:ack.duplicate?'duplicate':ack.queued?'queued':'review_required'});
  }
  return reply(req,{ok:true,status:results.some(x=>x.status==='review_required')?'review_required':'processed',results});
 }catch{return reply(req,{ok:false,status:'review_required'},503);}
}
