'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useAppStore} from '@/store/useAppStore';
import {firebaseAuthenticatedUid} from '@/lib/operation/authenticated-owner';
import {toast} from '@/lib/operational-toast';
import {deliveryFormDraftKey,readDeliveryFormDraft,removeDeliveryFormDraft,writeDeliveryFormDraft,type DeliveryFormDraftLink,type ReadDeliveryFormDraft} from '@/lib/operation/delivery-form-draft';

type Phase='loading'|'recover'|'ready'|'blocked'|'detached';
type Options<T>={owner:string|undefined;scope:string;enabled:boolean;value:T;revision:()=>string|null;dirty:boolean;suspended:boolean;validate:(v:unknown)=>v is T;restore:(value:T)=>void};
export function useDeliveryFormDraft<T>(options:Options<T>){
 const latest=useRef(options);latest.current=options;
 const [phase,setPhase]=useState<Phase>('loading');
 const [issue,setIssue]=useState('');
 const [savedAt,setSavedAt]=useState('');
 const phaseRef=useRef<Phase>('loading');
 const expected=useRef<string|null>(null);
 const stored=useRef<ReadDeliveryFormDraft<T>|null>(null);
 const stopped=useRef(false);
 const key=options.owner?deliveryFormDraftKey(options.owner,options.scope):null;
 const change=(next:Phase)=>{phaseRef.current=next;setPhase(next);};
 const ownerCurrent=()=>Boolean(options.owner&&firebaseAuthenticatedUid()===options.owner&&useAppStore.getState().user?.uid===options.owner);
 useEffect(()=>{
  stopped.current=false;stored.current=null;expected.current=null;setIssue('');setSavedAt('');change('loading');
  if(!key||!options.enabled)return;
  try{
   expected.current=localStorage.getItem(key);
   stored.current=readDeliveryFormDraft(localStorage,key,latest.current.validate);
   if(stored.current){setSavedAt(stored.current.draft.savedAt);change('recover');}
   else change('ready');
  }catch{setIssue('Não foi possível ler o rascunho local. A cópia não foi sobrescrita.');change('blocked');}
 },[key,options.enabled]);
 const persist=useCallback((force=false):DeliveryFormDraftLink|null=>{
  const o=latest.current;
  if(phaseRef.current==='detached')return null;
  if(!key||!o.enabled||stopped.current||phaseRef.current!=='ready'||!o.owner||firebaseAuthenticatedUid()!==o.owner||useAppStore.getState().user?.uid!==o.owner){
   if(force)throw Error('O rascunho ainda não está pronto ou a conta mudou.');
   return null;
  }
  if(!force&&(!o.dirty||o.suspended))return null;
  try{
   const next=writeDeliveryFormDraft(localStorage,key,expected.current,o.revision(),o.value,o.validate,()=>crypto.randomUUID(),()=>new Date().toISOString());
   expected.current=next.raw;stored.current=next;setSavedAt(next.draft.savedAt);setIssue('');
   return {scope:o.scope,stamp:next.draft.stamp};
  }catch(error){
   setIssue('Não foi possível preservar as alterações neste aparelho. Os campos continuam na tela.');
   if(force)throw error;
   return null;
  }
 },[key]);
 useEffect(()=>{
  if(phase!=='ready'||!options.dirty||options.suspended)return;
  const timer=window.setTimeout(()=>persist(),180);
  return()=>window.clearTimeout(timer);
 },[phase,options.dirty,options.suspended,options.value,persist]);
 useEffect(()=>{
  const flush=()=>{persist();};
  const hidden=()=>{if(document.visibilityState==='hidden')flush();};
  window.addEventListener('pagehide',flush);window.addEventListener('dfl:app-background',flush);document.addEventListener('visibilitychange',hidden);
  return()=>{window.removeEventListener('pagehide',flush);window.removeEventListener('dfl:app-background',flush);document.removeEventListener('visibilitychange',hidden);};
 },[persist]);
 const canRestore=phase==='recover'&&Boolean(stored.current&&stored.current.draft.revision===options.revision());
 function restore(){
  if(!key||!canRestore||!stored.current||!ownerCurrent())return;
  try{
   if(localStorage.getItem(key)!==stored.current.raw)throw Error('O rascunho mudou em outra tela.');
   latest.current.restore(stored.current.draft.value);change('ready');setIssue('');
  }catch{setIssue('Não foi possível recuperar a versão original. Nenhuma cópia foi apagada.');}
 }
 function discardSaved(){
  if(!key||!ownerCurrent())return;
  try{
   removeDeliveryFormDraft(localStorage,key,expected.current);expected.current=null;stored.current=null;setSavedAt('');setIssue('');change('ready');
  }catch{setIssue('Outra versão ou erro de armazenamento impediu remover o rascunho.');}
 }
 function detach(){stopped.current=true;change('detached');setIssue('O rascunho anterior permanece neste aparelho. Esta edição não o sobrescreverá.');}
 function stop(){stopped.current=true;}
 function finish(){
  stopped.current=true;
  if(phaseRef.current!=='ready'||!key||!ownerCurrent())return;
  try{removeDeliveryFormDraft(localStorage,key,expected.current);}
  catch{toast.warning('Pedido confirmado; a cópia local anterior permanece para conferência.');}
 }
 function discardOnLeave(){
  if(stopped.current||phaseRef.current==='detached')return true;
  if(!key||!ownerCurrent())return false;
  try{removeDeliveryFormDraft(localStorage,key,expected.current);stopped.current=true;return true;}
  catch{setIssue('Não foi possível descartar a versão local.');toast.warning('Rascunho preservado. Confira o armazenamento antes de sair.');return false;}
 }
 function saveAndLeave(){
  try{const receipt=persist(true);if(!receipt)return false;stopped.current=true;return true;}
  catch{toast.warning('Não foi possível preservar o rascunho. Os campos continuam na tela.');return false;}
 }
 return {phase,issue,savedAt,canRestore,restore,discardSaved,detach,persist,stop,finish,discardOnLeave,saveAndLeave};
}
