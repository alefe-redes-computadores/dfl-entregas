import { NextRequest,NextResponse } from 'next/server';
import { createHmac } from 'node:crypto';
import { adminAuth,adminDb } from '@/lib/integration/server/admin';
import { isSuperadminUid } from '@/lib/access/roles';
import { isSiteDeliveryId,siteDeliveryId } from '@/lib/integration/site-order';
import { buildIntegrationEvent } from '@/lib/integration/contracts';
import { assertReverseRelayConfigured } from '@/lib/integration/server/reverseConfig';
import { contactE164,contactDigits,contactComparable,contactRevisionPattern,contactText } from '@/lib/integration/contactCorrectionPolicy';
import { refusedByIsolation } from '@/lib/environment-isolation';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const origins=new Set(['https://localhost','http://localhost','capacitor://localhost']);
const cors=(req:NextRequest):Record<string,string>=>{const o=req.headers.get('origin')||'';return origins.has(o)?{'access-control-allow-origin':o,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type','vary':'Origin'}:{};};
const reply=(req:NextRequest,data:unknown,status=200)=>NextResponse.json(data,{status,headers:{...cors(req),'cache-control':'private, no-store'}});
export function OPTIONS(req:NextRequest){return origins.has(req.headers.get('origin')||'')?new NextResponse(null,{status:204,headers:cors(req)}):new NextResponse(null,{status:403});}
export async function POST(req:NextRequest){
  const bearer=req.headers.get('authorization')||'';
  let actorUid='';
  try{if(!bearer.startsWith('Bearer '))throw Error();const actor=await adminAuth.verifyIdToken(bearer.slice(7),true);
    if(!isSuperadminUid(actor.uid))return reply(req,{ok:false,reason:'forbidden'},403);actorUid=actor.uid;
  }catch{return reply(req,{ok:false,reason:'unauthorized'},401);}
  let p:Record<string,unknown>;
  try{const raw=await req.text();if(raw.length>2048)throw Error();p=JSON.parse(raw);if(!p||typeof p!=='object'||Array.isArray(p))throw Error();}
  catch{return reply(req,{ok:false,reason:'invalid_request'},422);}
  const id=contactText(p.deliveryId),expectedPhone=contactText(p.expectedPhone),previousRevision=contactText(p.previousRevision),phone=contactE164(p.phone);
  if(!isSiteDeliveryId(id)||!/^\d{0,16}$/.test(expectedPhone)||!phone||(previousRevision&&!contactRevisionPattern.test(previousRevision))||typeof p.consent!=='boolean')
    return reply(req,{ok:false,reason:'invalid_contact'},422);
  try{
    const config=assertReverseRelayConfigured(),target=new URL(config.targetUrl);
    if(target.pathname==='/'||target.pathname==='')target.pathname='/api/integration/events';
    target.pathname=target.pathname.replace(/\/+$/,'');
    if(target.protocol!=='https:'||!['dafamilialanches.com.br','www.dafamilialanches.com.br','dafamilialanches.vercel.app'].includes(target.hostname)||refusedByIsolation(target)||target.pathname!=='/api/integration/events'||target.username||target.password||target.search||target.hash)
      return reply(req,{ok:false,reason:'bridge_configuration_invalid'},503);
    const snap=await adminDb.collection('deliveries').doc(id).get(),d=snap.data()||{},orderId=contactText(d.external_order_id);
    if(!snap.exists||d.source_system!=='dfl_site'||!orderId||siteDeliveryId(orderId)!==id||d.completed===true||d.operational_dismissed_at||
       /cancel|finaliz|conclu/i.test(contactText(d.site_order_status).normalize('NFD').replace(/[\u0300-\u036f]/g,'')))
      return reply(req,{ok:false,reason:'not_active_site_order'},409);
    const revision='contact-r85-'+createHmac('sha256',config.signingSecret).update(JSON.stringify([id,previousRevision,expectedPhone,phone,p.consent,actorUid])).digest('hex');
    if(d.site_contact_revision===revision&&contactE164(d.phone)===phone)return reply(req,{ok:true,status:'confirmed'});
    if(contactText(d.site_contact_revision)!==previousRevision||contactComparable(d.phone)!==contactComparable(expectedPhone))
      return reply(req,{ok:false,reason:'contact_conflict'},409);
    if(contactComparable(d.phone)===contactComparable(phone))return reply(req,{ok:true,status:'unchanged'});
    const event=buildIntegrationEvent({event_id:revision,event_type:'delivery.contact_correction_requested',
      occurred_at:new Date().toISOString(),source_system:'dfl_entregas',entity_type:'delivery',entity_id:id,correlation_id:orderId,
      payload:{orderId,deliveryId:id,revision,previousRevision,expectedPhone:contactDigits(expectedPhone),phoneE164:phone,consent:p.consent,actorUid}});
    const body=JSON.stringify(event),timestamp=String(Date.now()),signature=createHmac('sha256',config.signingSecret).update(timestamp+'.'+body).digest('hex');
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),Math.max(10000,Math.min(config.timeoutMs+15000,45000)));
    try{
      const res=await fetch(target.href,{method:'POST',headers:{'content-type':'application/json','x-dfl-event-id':revision,'x-dfl-timestamp':timestamp,'x-dfl-signature':signature},
        body,cache:'no-store',redirect:'error',signal:controller.signal});
      const ack=await res.json().catch(()=>null);
      if(!res.ok||ack?.ok!==true||ack?.accepted!==true||ack?.contact_revision!==revision)
        return reply(req,{ok:false,reason:'site_unconfirmed'},res.status===400||res.status===409?409:503);
      if(ack.mirrored!==true)return reply(req,{ok:true,status:'mirror_pending'},202);
      return reply(req,{ok:true,status:'confirmed'});
    }finally{clearTimeout(timer);}
  }catch{return reply(req,{ok:false,reason:'contact_confirmation_unknown'},503);}
}
