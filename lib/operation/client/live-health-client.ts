'use client';
import {useEffect,useSyncExternalStore} from 'react';
import {Capacitor} from '@capacitor/core';
import {auth} from '@/lib/firebase';
import {isSuperadminUid} from '@/lib/access/roles';
import {useAppStore} from '@/store/useAppStore';
import {createHealthReader,EMPTY_HEALTH,HEALTH_TTL_MS,projectHealth,queueEvidence,healthSummary} from '@/lib/operation/live-health';
const origin=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');
export async function readOwnerDiagnostic(uid:string,path:string){
 const u=auth.currentUser;if(!u||u.uid!==uid||!isSuperadminUid(uid))throw Error('Unauthorized');
 const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),15000);
 try{
  const token=await u.getIdToken();
  if(auth.currentUser?.uid!==uid)throw Error('Session changed');
  const res=await fetch((Capacitor.isNativePlatform()?origin:'')+path,{headers:{authorization:'Bearer '+token},cache:'no-store',credentials:'omit',signal:controller.signal,redirect:'error'});
  if(!res.ok)throw Error('Unavailable');
  const data:unknown=await res.json();
  if(auth.currentUser?.uid!==uid||useAppStore.getState().user?.uid!==uid)throw Error('Session changed');
  return data;
 }finally{window.clearTimeout(timer);}
}
type Reader=ReturnType<typeof createHealthReader>;
let current:{uid:string;reader:Reader}|null=null;
const empty=()=>EMPTY_HEALTH,noop=()=>()=>{};
function readerFor(uid:string):Reader{
 if(current?.uid!==uid)current={uid,reader:createHealthReader(()=>readOwnerDiagnostic(uid,'/api/integration/messaging-diagnostics?scope=health'))};
 return current.reader;
}
// Clear cached observations when the authorized account departs, including logout.
useAppStore.subscribe((state,old)=>{if(state.user?.uid!==old.user?.uid)current=null;});
export function useLiveHealth(){
 const uid=useAppStore(s=>s.user?.uid),reader=uid&&isSuperadminUid(uid)&&typeof window!=='undefined'?readerFor(uid):null;
 const state=useSyncExternalStore(reader?.subscribe||noop,reader?.getSnapshot||empty,empty);
 useEffect(()=>{
  if(!reader)return;
  const update=()=>{reader.setOffline(navigator.onLine===false);reader.tick();};
  update();window.addEventListener('online',update);window.addEventListener('offline',update);window.addEventListener('focus',update);document.addEventListener('visibilitychange',update);
  return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update);};
 },[reader]);
 useEffect(()=>{
  if(!reader||!state.queue)return;
  const delay=state.queue.observedAt+HEALTH_TTL_MS-Date.now();
  if(delay<=0)return;
  const timer=window.setTimeout(()=>reader.tick(),delay+10);
  return()=>window.clearTimeout(timer);
 },[reader,state.queue]);
 const rows=projectHealth(queueEvidence(state.queue),state.now||Date.now(),state.offline,state.error);
 return {state,rows,summary:healthSummary(rows,state.offline,state.error),history:reader?.getHistory()||[],refresh:()=>reader?.refresh()};
}
