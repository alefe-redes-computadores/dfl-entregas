'use client';
import {useEffect,useSyncExternalStore} from 'react';
import {Capacitor} from '@capacitor/core';
import {auth} from '@/lib/firebase';
import {isSuperadminUid,isHmlOperator} from '@/lib/access/roles';
import {useAppStore} from '@/store/useAppStore';
import {createHealthReader,EMPTY_HEALTH,HEALTH_TTL_MS,combinedHealthRows,siteHealthEvidence,healthSummary} from '@/lib/operation/live-health';
import { clientCredentials } from '@/lib/native/client-credentials';
let sessionEpoch=0;
export function ownerDiagnosticSession(uid:string|undefined){return uid&&isSuperadminUid(uid)&&auth.currentUser?.uid===uid&&useAppStore.getState().user?.uid===uid?sessionEpoch:null;}
const origin=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');
export async function readOwnerDiagnostic(uid:string,path:string){
 const u=auth.currentUser,epoch=ownerDiagnosticSession(uid);if(!u||epoch===null)throw Error('Unauthorized');
 if(!/^\/api\/integration\/(?:messaging-diagnostics\?scope=(?:health|order&deliveryId=[A-Za-z0-9_%.-]+)|diagnostic\/message-trace\?id=[A-Za-z0-9_%.-]+)$/.test(path))throw Error('Invalid scope');
 const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),15000);
 try{
  const token=await u.getIdToken();
  if(ownerDiagnosticSession(uid)!==epoch)throw Error('Session changed');
  const res=await fetch((Capacitor.isNativePlatform()?origin:'')+path,{headers:{authorization:'Bearer '+token},cache:'no-store',credentials:clientCredentials(),signal:controller.signal,redirect:'error'});
  if(!res.ok)throw Error('Unavailable');
  const data:unknown=await res.json();
  if(ownerDiagnosticSession(uid)!==epoch)throw Error('Session changed');
  return data;
 }finally{window.clearTimeout(timer);}
}
type Reader=ReturnType<typeof createHealthReader>;
let current:{uid:string;reader:Reader}|null=null;
const empty=()=>EMPTY_HEALTH,noop=()=>()=>{};
function readerFor(uid:string):Reader{
 if(current?.uid!==uid)current={uid,reader:createHealthReader(()=>readOwnerDiagnostic(uid,'/api/integration/messaging-diagnostics?scope=health'),Date.now,true)};
 return current.reader;
}
/** Import only the already-read, sanitized queue counts from the existing admin diagnostic. */
export function shareQueueDiagnostic(uid:string,epoch:number|null,raw:{ok:boolean;checkedAt:string;reverseOutbox:Record<string,number>}){
 if(epoch===null||ownerDiagnosticSession(uid)!==epoch)return false;
 return readerFor(uid).acceptObservation({ok:raw.ok,scope:'reverse_queue_only',checkedAt:raw.checkedAt,reverseOutbox:raw.reverseOutbox});
}
// Single browser lifecycle subscription per reader, shared by all consumers.
const lifecycle=new WeakMap<Reader,{count:number;dispose:()=>void}>();
function attach(reader:Reader){
 let entry=lifecycle.get(reader);
 if(!entry){
  const update=()=>{reader.setOffline(navigator.onLine===false);reader.tick();};
  let timer:number|undefined;
  const schedule=()=>{window.clearTimeout(timer);const s=reader.getSnapshot(),now=Date.now(),times=[...(s.queue?[s.queue.observedAt+HEALTH_TTL_MS]:[]),...siteHealthEvidence(s.shared).map(e=>e.validUntil),...(s.shared?[s.shared.checkedAt+HEALTH_TTL_MS]:[])].filter(t=>t>now);if(times.length)timer=window.setTimeout(()=>reader.tick(),Math.min(...times)-now+10);};
  const unsubscribe=reader.subscribe(schedule);
  window.addEventListener('online',update);window.addEventListener('offline',update);window.addEventListener('focus',update);document.addEventListener('visibilitychange',update);
  entry={count:0,dispose:()=>{unsubscribe();window.clearTimeout(timer);window.removeEventListener('online',update);window.removeEventListener('offline',update);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update);}};
  lifecycle.set(reader,entry);update();schedule();
 }
 entry.count++;
 return()=>{if(--entry!.count===0){entry!.dispose();lifecycle.delete(reader);}};
}
// Clear cached observations when the authorized account departs, including logout.
useAppStore.subscribe((state,old)=>{if(state.user?.uid!==old.user?.uid){sessionEpoch++;current=null;}});
export function useLiveHealth(){
 // Conta de teste da homologação: o servidor não dá diagnóstico de proprietário a ela, então não consultamos.
 const uid=useAppStore(s=>s.user?.uid),reader=uid&&isSuperadminUid(uid)&&!isHmlOperator(uid)&&typeof window!=='undefined'?readerFor(uid):null;
 const state=useSyncExternalStore(reader?.subscribe||noop,reader?.getSnapshot||empty,empty);
 useEffect(()=>reader?attach(reader):undefined,[reader]);
 const rows=combinedHealthRows(state,state.now||Date.now());
 return {state,rows,summary:healthSummary(rows,state.offline,state.error&&state.sharedStatus!=='ok'),history:reader?.getHistory()||[],refresh:()=>reader?.refresh()};
}
