import {timingSafeEqual} from 'node:crypto';
import {adminDb} from '@/lib/integration/server/admin';
import {reconcileReverseTrackingOutbox} from '@/lib/integration/server/reverseReconciler';
import {drainReverseIntegrationEventIds} from '@/lib/integration/server/reverseRelay';
import {assertReverseRelayConfigured} from '@/lib/integration/server/reverseConfig';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const response=(body:Record<string,unknown>,status=200)=>Response.json(body,{status,headers:{'cache-control':'private, no-store'}});
function authorized(req:Request){
 const secret=process.env.DFL_REVERSE_WORKER_SECRET||process.env.CRON_SECRET||'';
 const header=req.headers.get('authorization')||'';
 if(!secret||!header.startsWith('Bearer '))return false;
 const a=Buffer.from(header.slice(7)),b=Buffer.from(secret);
 return a.length===b.length&&timingSafeEqual(a,b);
}
function validIds(value:unknown):value is string[]{
 return Array.isArray(value)&&value.length>=1&&value.length<=20&&
  value.every(id=>typeof id==='string'&&id.length>0&&id.length<=512&&!id.includes('/')&&id!=='.'&&id!=='..')&&new Set(value).size===value.length;
}
/** Read-only preflight; use the existing worker's authorization. */
export async function GET(req:Request){
 if(!authorized(req))return response({ok:false},401);
 try{assertReverseRelayConfigured();return response({ok:true,scope:'native-analytics-only',batchLimit:20});}
 catch{return response({ok:false,reason:'RELAY_UNAVAILABLE'},503);}
}
/** Does not stage, alter commercial state, or call the global drain. */
export async function POST(req:Request){
 if(!authorized(req))return response({ok:false},401);
 let ids:unknown;
 try{
  const text=await req.text();if(text.length>16384)return response({ok:false,reason:'INVALID_BATCH'},400);
  const body=JSON.parse(text);if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1)return response({ok:false,reason:'INVALID_BATCH'},400);
  ids=body.ids;
 }catch{return response({ok:false,reason:'INVALID_BATCH'},400);}
 if(!validIds(ids))return response({ok:false,reason:'INVALID_BATCH'},400);
 try{
  assertReverseRelayConfigured();
  const result=await reconcileReverseTrackingOutbox({tracking:false,recovery:false,analytics:true,analyticsDeliveryIds:ids,statusRecoveryReplay:false});
  const eventAllowed=(eventId:string)=>ids.some(id=>['delivery.created','delivery.completed'].some(type=>{
   const prefix='evt-v1__'+type+'__'+encodeURIComponent(id)+'__analytics-v3-';
   return eventId.startsWith(prefix)&&/^[a-f0-9]{24}$/.test(eventId.slice(prefix.length));
  }));
  if(!result.ok||result.siteDeliveries!==0||result.terminalEventIds.length||result.statusRecoveryReplayEventIds.length||
    result.eventIds.length!==result.analyticsEventIds.length||result.analyticsEventIds.some(e=>!eventAllowed(e)))return response({ok:false,reason:'SCOPE_REFUSED'},409);
  const relay=result.analyticsEventIds.length?await drainReverseIntegrationEventIds(result.analyticsEventIds,{respectBackoff:true}):null;
  const after=await adminDb.getAll(...ids.map(id=>adminDb.collection('deliveries').doc(id)));
  const remaining=after.filter(doc=>!doc.exists||doc.data()?.analytics_sync_pending!==false).length;
  const ok=(relay===null||relay.ok===true)&&remaining===0;
  return response({ok,scope:'native-analytics-only',requested:ids.length,remaining,events:result.analyticsEventIds.length,
   sent:relay?.sent??0,alreadySent:relay?.alreadySent??0,failed:relay?.failed??0,unsettled:relay?.unsettled??0},ok?200:207);
 }catch{return response({ok:false,reason:'ANALYTICS_INTERRUPTED_VERIFY_BEFORE_RETRY'},503);}
}
