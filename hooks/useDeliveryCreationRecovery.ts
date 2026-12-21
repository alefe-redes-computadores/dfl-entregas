'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {doc,getDocFromServer} from 'firebase/firestore';
import {db} from '@/lib/firebase';
import {firebaseAuthenticatedUid} from '@/lib/operation/authenticated-owner';
import {useAppStore} from '@/store/useAppStore';
import {dateKey} from '@/lib/operational-time';
import {currentOpenShift} from '@/lib/operation/shift-context';
import {toast} from '@/lib/operational-toast';
import {assertDeliveryAttemptCurrent,classifyDeliveryAttempt,deliveryAttemptNotWritten,deliveryAttemptWriter,finishDeliveryAttempt,listDeliveryAttempts,releaseUnwrittenDeliveryAttempt,reserveDeliveryAttempt,sameDeliveryAttemptContext,type StoredDeliveryAttempt,type DeliveryInboxLink} from '@/lib/operation/delivery-creation-recovery';
import {finishLinkedInboxDraft} from '@/lib/delivery-inbox';
import {hasArchivedCutoverAttempt,discardArchivedCutoverAttempt} from '@/lib/operation/financial-cutover-recovery';
import type {Delivery} from '@/types';
import {orderDocumentId,type PlaceOrderLink} from '@/lib/customer-places';
import type {DeliveryFormDraftLink} from '@/lib/operation/delivery-form-draft';

function context(){
 const now=new Date(),shift=currentOpenShift(useAppStore.getState().storeSettings,now);
 return {day:shift?.date||dateKey(now),shiftOpenedAt:shift?.openedAt??null};
}
export function useDeliveryCreationRecovery(owner:string|undefined,onRecovered:()=>void){
 // Bloqueio por tentativa, nunca global: só a tentativa recuperada nesta tela
 // impede nova gravação enquanto ela ainda existir no armazenamento local.
 const completedRawRef=useRef<string|null>(null);
 const [completedRaw,setCompletedRaw]=useState<string|null>(null);
 const markCompleted=(entry:StoredDeliveryAttempt)=>{completedRawRef.current=entry.raw;setCompletedRaw(entry.raw);};
 const [discarded,setDiscarded]=useState(false);
 const [entries,setEntries]=useState<StoredDeliveryAttempt[]>([]);
 const [issue,setIssue]=useState('');
 const [ready,setReady]=useState(false);
 const [checking,setChecking]=useState(false);
 const [proof,setProof]=useState<{raw:string;state:'confirmed'|'absent'|'uncertain'|'conflict';notWritten:boolean}|null>(null);
 const lock=useRef(false);
 const mounted=useRef(false);
 const sameAccount=()=>Boolean(owner&&firebaseAuthenticatedUid()===owner&&useAppStore.getState().user?.uid===owner);
 const refresh=useCallback(()=>{
  setProof(null);
  if(!owner){setEntries([]);setReady(false);return;}
  try{
   const list=listDeliveryAttempts(localStorage,owner);
   if(completedRawRef.current!==null&&!list.some(item=>item.raw===completedRawRef.current)){completedRawRef.current=null;setCompletedRaw(null);}
   setEntries(list);setIssue('');setReady(true);
  }
  catch{setIssue('Não foi possível ler as tentativas locais. Preserve os dados do aparelho antes de continuar.');setReady(false);}
 },[owner]);
 useEffect(()=>{
  mounted.current=true;refresh();
  const changed=()=>refresh();
  window.addEventListener('storage',changed);
  return()=>{mounted.current=false;window.removeEventListener('storage',changed);};
 },[refresh]);
 function assertAvailable(){
  if(!owner||!sameAccount())throw Error('A conta mudou. Reabra o cadastro.');
  // P0: sem bloqueio global. Só a mesma tentativa em andamento impede nova gravação.
  if(completedRawRef.current!==null||lock.current)throw Error('Aguarde a conferência em andamento antes de salvar.');
 }
 function reserve(orders:Delivery[],formDraft:DeliveryFormDraftLink|null,inbox:DeliveryInboxLink|null):StoredDeliveryAttempt{
  assertAvailable();
  const attempt={version:1 as const,...context(),orders,formDraft,inbox};
  const entry=reserveDeliveryAttempt(localStorage,owner!,{...attempt,writer:deliveryAttemptWriter(attempt)});
  refresh();return entry;
 }
 function confirm(entry:StoredDeliveryAttempt){
  // A falha local posterior ao ACK nunca converte o pedido salvo em erro.
  if(!sameAccount())return;
  try{
   assertDeliveryAttemptCurrent(localStorage,entry);
   if(entry.attempt.inbox)finishLinkedInboxDraft(localStorage,entry.attempt.inbox,entry.attempt.orders.map(d=>d.id));
   finishDeliveryAttempt(localStorage,entry);
  }
  catch{toast.warning('Pedido confirmado; a tentativa local ainda precisa de conferência.');}
  if(mounted.current&&sameAccount())refresh();
 }
 async function inspect(entry:StoredDeliveryAttempt){
  if(!sameAccount())throw Error('A conta mudou.');
  assertDeliveryAttemptCurrent(localStorage,entry);
  const evidence=await Promise.all(entry.attempt.orders.map(async order=>{
   const snap=await getDocFromServer(doc(db,'deliveries',order.id));
   const relation=order.selected_place?await getDocFromServer(doc(db,'customer_place_orders',await orderDocumentId(order.id))):null;
   return {id:snap.id,exists:snap.exists(),fromCache:snap.metadata.fromCache||Boolean(relation?.metadata.fromCache),hasPendingWrites:snap.metadata.hasPendingWrites||Boolean(relation?.metadata.hasPendingWrites),data:snap.exists()?snap.data() as Partial<Delivery>:undefined,placeLink:relation?.exists()?relation.data() as PlaceOrderLink:null};
  }));
  if(!sameAccount()||!mounted.current)throw Error('A conta ou a tela mudou.');
  assertDeliveryAttemptCurrent(localStorage,entry);
  return {state:classifyDeliveryAttempt(entry.attempt,evidence),notWritten:deliveryAttemptNotWritten(entry.attempt,evidence),evidence};
 }
 function canDiscard(entry:StoredDeliveryAttempt){
  try{return sameAccount()&&proof?.raw===entry.raw&&proof.state==='absent'&&hasArchivedCutoverAttempt(localStorage,entry);}catch{return false;}
 }
 async function run(entry:StoredDeliveryAttempt,action:'inspect'|'acknowledge'|'retry'|'discard'|'release'){
  if(lock.current||!sameAccount())return;
  // 'release' sempre refaz a leitura do servidor; não depende de prova anterior na tela.
  if(action!=='inspect'&&action!=='release'&&proof?.raw!==entry.raw)return;
  if(action==='discard'&&!canDiscard(entry))return;
  lock.current=true;setChecking(true);setIssue('');
  try{
   const {state,notWritten,evidence}=await inspect(entry);
   setProof({raw:entry.raw,state,notWritten});
   if(action==='release'){
    releaseUnwrittenDeliveryAttempt(localStorage,entry,evidence);
    if(mounted.current&&sameAccount())refresh();
    toast.success('Tentativa liberada: nenhum pedido foi gravado por ela. Os dados foram preservados e o cadastro segue disponível.');
    return;
   }
   if(action==='acknowledge'){
    if(state!=='confirmed')throw Error('A confirmação anterior mudou. Confira o estado atual.');
    onRecovered();markCompleted(entry);
    confirm(entry);
    toast.success('Pedido anterior localizado. Nenhuma nova gravação ou mensagem foi solicitada.');
   }else if(action==='discard'){
    if(state!=='absent'||!sameAccount()||!mounted.current)throw Error('A ausência do pedido não foi confirmada. Confira novamente.');
    onRecovered();
    discardArchivedCutoverAttempt(localStorage,entry,state);
    markCompleted(entry);setDiscarded(true);refresh();
    toast.success('Tentativa descartada. O arquivo original foi preservado; nenhum pedido ou aviso foi criado.');
   }else if(action==='retry'){
    if(state!=='absent')throw Error('A tentativa não está integralmente ausente do servidor. Confira novamente.');
    const current=context();
    if(!sameDeliveryAttemptContext(entry.attempt,current.day,current.shiftOpenedAt))throw Error('O expediente mudou. Preserve a tentativa e confira a operação antes de registrar.');
    if(!sameAccount())throw Error('A conta mudou.');
    // Não refazer cadastro de cliente, gerar IDs ou emitir WhatsApp.
    // A store revalida cada documento/cliente/rota/expediente em transação.
    const orders=entry.attempt.orders;
    const store=useAppStore.getState();
    if(deliveryAttemptWriter(entry.attempt)==='single')await store.addDelivery(orders[0]);
    else await store.addDeliveries(orders);
    if(!mounted.current||!sameAccount())return;
    onRecovered();markCompleted(entry);
    confirm(entry);
    if(mounted.current&&sameAccount())toast.success('Tentativa original confirmada. Confira a Caixa de Entrada e os avisos na ficha do pedido.');
   }
  }catch(error){
   if(mounted.current&&sameAccount()){setIssue(error instanceof Error?error.message:'Não foi possível confirmar a tentativa.');}
  }finally{lock.current=false;if(mounted.current&&sameAccount())setChecking(false);}
 }
 return {entries,issue,ready,checking,completed:completedRaw!==null,discarded,proof,canDiscard,assertAvailable,reserve,confirm,run,accountCurrent:sameAccount};
}
