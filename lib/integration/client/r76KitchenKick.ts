/** R76 P2: acionamento pós-escrita, sem acesso direto a Supabase/Evolution. */
import { Capacitor } from '@capacitor/core';
import { auth } from '@/lib/firebase';
import { hmlRelayKick, hmlPixKick } from '@/lib/integration/client/hmlRelayKick';
import type { KitchenStage } from '@/lib/integration/r76KitchenPolicy';
import { isSiteDeliveryId } from '@/lib/integration/site-order';
import { clientCredentials } from '@/lib/native/client-credentials';
export type KitchenKick={ok?:boolean;status?:'off'|'skipped'|'queued'|'duplicate'|'review_required';reason?:string};
export async function kickR76KitchenStage(deliveryId:string,stage:KitchenStage):Promise<KitchenKick>{
  const user=auth.currentUser;
  if(!user)return {status:'off',reason:'session_unavailable'};
  if(!/^dfl-[A-Za-z0-9-]{12,120}$/.test(deliveryId))return {status:'skipped',reason:'invalid_id'};
  const base=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');
  const url=Capacitor.isNativePlatform()?`${base}/api/integration/kitchen-stage`:'/api/integration/kitchen-stage';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);
  try{const token=await user.getIdToken();const res=await fetch(url,{method:'POST',
    headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},
    body:JSON.stringify({deliveryId,stage}),credentials:clientCredentials(),cache:'no-store',keepalive:true,signal:controller.signal});
    const data=await res.json().catch(()=>null) as KitchenKick|null;
    return data&&typeof data==='object'?data:{status:'review_required',reason:'response_unknown'};
  }catch{return {status:'review_required',reason:'transport_unknown'};}
  finally{clearTimeout(timer);}
}

/** R82: so o Site registra a transicao comercial e autoriza avisos para seus pedidos. */
export async function kickSiteKitchenStage(deliveryId:string,stage:KitchenStage):Promise<KitchenKick>{
  const user=auth.currentUser;
  if(!user)return {status:'review_required',reason:'session_unavailable'};
  if(!isSiteDeliveryId(deliveryId))return {status:'skipped',reason:'invalid_id'};
  const base=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');
  const url=Capacitor.isNativePlatform()?`${base}/api/integration/site-kitchen-sync`:'/api/integration/site-kitchen-sync';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);
  try{
    const token=await user.getIdToken();
    const res=await fetch(url,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},
      body:JSON.stringify({deliveryId,stage}),credentials:clientCredentials(),cache:'no-store',keepalive:true,signal:controller.signal});
    const data=await res.json().catch(()=>null) as KitchenKick|null;
    return data&&typeof data==='object'?data:{status:'review_required',reason:'response_unknown'};
  }catch{return {status:'review_required',reason:'transport_unknown'};}
  finally{clearTimeout(timer);}
}

/** R83 — so reprocessa um evento persistido de retirada no Site. */
export async function kickSitePickupStage(deliveryId:string,stage:'ready'|'completed'):Promise<KitchenKick>{
  const user=auth.currentUser;
  if(!user)return {status:'review_required',reason:'session_unavailable'};
  if(!isSiteDeliveryId(deliveryId))return {status:'skipped',reason:'invalid_id'};
  const hml=await hmlRelayKick();
  if(hml!==null)return hml?{status:'queued'}:{status:'review_required',reason:'transport_unknown'};
  const base=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');
  const url=Capacitor.isNativePlatform()?`${base}/api/integration/site-pickup-sync`:'/api/integration/site-pickup-sync';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);
  try{
    const token=await user.getIdToken();
    const res=await fetch(url,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},
      body:JSON.stringify({deliveryId,stage}),credentials:clientCredentials(),cache:'no-store',keepalive:true,signal:controller.signal});
    const data=await res.json().catch(()=>null) as KitchenKick|null;
    return data&&typeof data==='object'?data:{status:'review_required',reason:'response_unknown'};
  }catch{return {status:'review_required',reason:'transport_unknown'};}
  finally{clearTimeout(timer);}
}

/** Correção de contato só é confirmada depois do espelho autoritativo do Site. */
export async function kickSiteContactCorrection(input:{deliveryId:string;expectedPhone:string;previousRevision:string;phone:string;consent:boolean}):Promise<{ok:boolean;status?:string;reason?:string}>{
  const user=auth.currentUser;
  if(!user||!isSiteDeliveryId(input.deliveryId))return {ok:false,reason:'session_unavailable'};
  const base=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');
  const url=Capacitor.isNativePlatform()?base+'/api/integration/site-contact-sync':'/api/integration/site-contact-sync';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),55000);
  try{
    const token=await user.getIdToken();
    const res=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify(input),cache:'no-store',credentials:clientCredentials(),signal:controller.signal});
    const data=await res.json().catch(()=>null);
    return {ok:res.ok&&data?.ok===true,status:typeof data?.status==='string'?data.status:undefined,reason:typeof data?.reason==='string'?data.reason:undefined};
  }catch{return {ok:false,reason:'contact_confirmation_unknown'};}
  finally{clearTimeout(timer);}
}

/** No recipient, amount or payment status is accepted from this request. */
export async function kickSitePixConfirmation(deliveryId:string):Promise<{ok:boolean;status?:string}>{
 const user=auth.currentUser;
 if(!user||!isSiteDeliveryId(deliveryId))return {ok:false};
 const hml=await hmlPixKick(deliveryId);
 if(hml)return hml;
 const base=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');
 const url=Capacitor.isNativePlatform()?base+'/api/integration/site-pix-sync':'/api/integration/site-pix-sync';
 try{
  const token=await user.getIdToken();
  const res=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({deliveryId}),cache:'no-store',credentials:clientCredentials(),signal:AbortSignal.timeout(20000)});
  const d=await res.json().catch(()=>null);
  return {ok:res.ok&&d?.ok===true&&d?.status==='confirmed',status:typeof d?.status==='string'?d.status:undefined};
 }catch{return {ok:false};}
}

/** Fail closed on old servers, offline devices and pre-activation builds. */
export async function canNotifyPixConfirmation():Promise<boolean>{
 const user=auth.currentUser;if(!user)return false;
 const base=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');
 const url=Capacitor.isNativePlatform()?base+'/api/integration/site-pix-sync':'/api/integration/site-pix-sync';
 try{const token=await user.getIdToken();const res=await fetch(url,{headers:{authorization:'Bearer '+token},cache:'no-store',credentials:clientCredentials(),signal:AbortSignal.timeout(6000)});return res.ok&&(await res.json()).notifyEnabled===true;}catch{return false;}
}

/** Fast lane manual: somente ID, com fatos financeiros relidos pelo servidor. */
export async function kickManualPixConfirmation(deliveryId:string,recover=false):Promise<{ok:boolean;status?:string}>{
 const user=auth.currentUser;
 if(!user||!/^dfl-[A-Za-z0-9-]{12,120}$/.test(deliveryId))return {ok:false};
 const base=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');
 const url=Capacitor.isNativePlatform()?base+'/api/integration/site-pix-sync':'/api/integration/site-pix-sync';
 try{
  const token=await user.getIdToken();
  const res=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({deliveryId,...(recover?{recover:true}:{})}),cache:'no-store',credentials:clientCredentials(),signal:AbortSignal.timeout(20000)});
  const data=await res.json().catch(()=>null);
  return {ok:res.ok&&data?.ok===true,status:typeof data?.status==='string'?data.status:undefined};
 }catch{return {ok:false};}
}

/** FIN01: an old server or unavailable authority can never allow a new conversion. */
export async function canConvertSiteCashPix():Promise<boolean>{
 const user=auth.currentUser;if(!user)return false;
 const base=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');
 const url=Capacitor.isNativePlatform()?base+'/api/integration/site-pix-sync':'/api/integration/site-pix-sync';
 try{const token=await user.getIdToken();const res=await fetch(url,{headers:{authorization:'Bearer '+token},cache:'no-store',credentials:clientCredentials(),signal:AbortSignal.timeout(6000)});return res.ok&&(await res.json()).cashToPixEnabled===true;}catch{return false;}
}
