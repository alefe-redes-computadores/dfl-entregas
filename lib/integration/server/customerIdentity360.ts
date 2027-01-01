import type {Firestore,DocumentData,Transaction,QueryDocumentSnapshot} from 'firebase-admin/firestore';
import type {Customer,Delivery} from '@/types';
import {identityDecision,identityDisplayName} from '@/lib/customer-identity-360';
import {customerContactPayload,customerPhones,customerAddresses} from '@/lib/customer-contact-book';
import {deliveryCustomerCharge} from '@/lib/delivery-finance';
import {balanceCents} from '@/lib/operation/receivables';
import {RELATIONSHIP_NOTES_STORED_MAX} from '@/lib/customer-relationship-notes';
const AUDIT='customer_identity_audit',IDENTITIES='integration_external_identities';
/** Lugares confirmados pertencem ao cadastro que os recebeu: quem é incorporado não pode tê-los. */
const PLACE_COLLECTIONS=['customer_place_destinations','customer_place_orders'];
const PLACE_LIMIT=500;
export type MergeBlock={code:'protected'|'distinct'|'external'|'places'|'orders'|'history'|'debt';message:string};
type MergeFacts={customer:Customer;orders:Delivery[];linked:string[];systems:string[];places:string[]};
async function readFacts(db:Firestore,tx:Transaction,id:string):Promise<(MergeFacts&{data:DocumentData;snapshot:QueryDocumentSnapshot<DocumentData>[]})|null>{
 const [doc,rows,links,...places]=await Promise.all([tx.get(db.collection('customers').doc(id)),tx.get(db.collection('deliveries').where('customer_id','==',id).limit(181)),tx.get(db.collection(IDENTITIES).where('local_entity_type','==','customer').where('local_entity_id','==',id).limit(20)),...PLACE_COLLECTIONS.map(name=>tx.get(db.collection(name).where('customer_id','==',id).limit(PLACE_LIMIT)))]);
 if(!doc.exists)return null;
 return {data:doc.data()!,customer:{...doc.data(),id} as Customer,snapshot:rows.docs,orders:rows.docs.map(d=>({...d.data(),id:d.id}) as Delivery),linked:links.docs.map(d=>d.id).sort(),systems:[...new Set(links.docs.map(d=>String(d.data().source_system||'')).filter(Boolean))],places:places.flatMap((r,i)=>r.docs.map(d=>PLACE_COLLECTIONS[i]+'/'+d.id)).sort()};
}
const protectedCustomer=(c:Customer)=>Boolean(c.merged_into||c.internal_owner_verified||c.exclude_from_rankings||c.exclude_from_analytics||c.operational_review?.events?.length);
const unfinished=(d:Delivery)=>Boolean(!d.completed||d.developer_test||d.owner_order_context==='owner_test'||d.owner_order_context==='owner_provisional');
const external=(d:Delivery)=>Boolean(d.source_system==='dfl_site'||d.external_order_id||d.external_customer_id);
function assertCustomer(c:Customer){if(protectedCustomer(c))throw Error('Cadastro protegido ou já incorporado.');}
/** Uma só regra para a conferência antecipada e para a gravação. Vínculos, lugares e pedidos do
 * cadastro mantido continuam onde estão; só o cadastro incorporado muda de dono. */
export function mergeBlocks(source:MergeFacts,target:MergeFacts,automatic:boolean):MergeBlock[]{
 const blocks:MergeBlock[]=[];
 if(protectedCustomer(source.customer)||protectedCustomer(target.customer))blocks.push({code:'protected',message:'Cadastro protegido ou já incorporado.'});
 const decision=identityDecision(source.customer,target.customer);
 if(decision==='distinct'||(automatic&&decision!=='strong'))blocks.push({code:'distinct',message:'Não há evidência suficiente de que sejam a mesma pessoa.'});
 if(source.linked.length)blocks.push({code:'external',message:'Cadastro integrado: preservar os vínculos externos.'});
 if(source.places.length)blocks.push({code:'places',message:'Cadastro possui vínculos de local ou pedidos históricos.'});
 if(source.orders.some(d=>unfinished(d)||external(d))||target.orders.some(unfinished))blocks.push({code:'orders',message:'Há pedidos ativos, externos ou protegidos. Revise manualmente antes de consolidar.'});
 if(source.orders.length+target.orders.length>180)blocks.push({code:'history',message:'Histórico extenso: requer revisão assistida.'});
 // Unificar nunca muda de quem é uma dívida: quem tem valor a receber precisa ser o mantido.
 if(source.orders.some(d=>d.deferred_payment&&balanceCents(d)>0))blocks.push({code:'debt',message:'Há pedidos com valor a receber em aberto. Revise o recebimento antes.'});
 return blocks;
}
/** Só leitura: diz antes do toque se a unificação pode acontecer e em que sentido. */
export async function checkCustomerIdentity(db:Firestore,sourceId:string,targetId:string){
 if(!validId(sourceId)||!validId(targetId)||sourceId===targetId)throw Error('Cadastros inválidos.');
 return db.runTransaction(async tx=>{
  const [source,target]=await Promise.all([readFacts(db,tx,sourceId),readFacts(db,tx,targetId)]);
  if(!source||!target)throw Error('Cadastro não encontrado.');
  const blocks=mergeBlocks(source,target,false);
  return {blocks,reversible:blocks.length>0&&mergeBlocks(target,source,false).length===0,sourceSystems:source.systems,targetSystems:target.systems,sourceLinked:source.linked.length>0,targetLinked:target.linked.length>0};
 });
}
const clean=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const validId=(v:string)=>typeof v==='string'&&v.length>0&&v.length<=180&&!v.includes('/');
export async function mergeCustomerIdentity(db:Firestore,uid:string,sourceId:string,targetId:string,automatic:boolean){
 if(!validId(sourceId)||!validId(targetId)||sourceId===targetId)throw Error('Cadastros inválidos.');
 const sourceRef=db.collection('customers').doc(sourceId),targetRef=db.collection('customers').doc(targetId),auditRef=db.collection(AUDIT).doc();
 return db.runTransaction(async tx=>{
  const [from,to]=await Promise.all([readFacts(db,tx,sourceId),readFacts(db,tx,targetId)]);
  if(!from||!to)throw Error('Cadastro não encontrado.');
  const source=from.customer,target=to.customer;
  if(source.merged_into===targetId&&source.identity_merge_id){const previous=await tx.get(db.collection(AUDIT).doc(source.identity_merge_id));if(previous.exists&&previous.data()?.status==='merged')return {id:previous.id,deliveriesMoved:Number(previous.data()?.deliveriesMoved||0)};}
  assertCustomer(source);assertCustomer(target);
  const [block]=mergeBlocks(from,to,automatic);
  if(block)throw Error(block.message);
  const orders=[...from.orders,...to.orders];
  const at=new Date().toISOString();
  const contacts=customerContactPayload([...customerPhones(target),...customerPhones(source).map(p=>({...p,primary:false}))],[...customerAddresses(target),...customerAddresses(source).map(a=>({...a,primary:false}))]);
  // Notas de relacionamento do cadastro incorporado acompanham a pessoa (sem duplicar por id).
  // Nota de endereço cujo destino foi consolidado aponta para a entrada equivalente que ficou.
  const finalAddresses=contacts.addresses||[];
  const textKey=(v?:string)=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const sourceAddressText=new Map(customerAddresses(source).map(a=>[a.id,a.address]));
  const remapAddress=(note:NonNullable<Customer['relationship_notes']>[number])=>{
   if(note.scope!=='address'||!note.address_id||finalAddresses.some(a=>a.id===note.address_id))return note;
   const text=sourceAddressText.get(note.address_id)||note.address_snapshot;
   const match=finalAddresses.find(a=>a.address===text)||finalAddresses.find(a=>textKey(a.address)===textKey(text));
   return match?{...note,address_id:match.id}:note;
  };
  const targetNotes=Array.isArray(target.relationship_notes)?target.relationship_notes:[];
  const knownNotes=new Set(targetNotes.map(n=>n?.id));
  const movedNotes=(Array.isArray(source.relationship_notes)?source.relationship_notes:[]).filter(n=>n?.id&&!knownNotes.has(n.id)).map(remapAddress);
  if(targetNotes.length+movedNotes.length>RELATIONSHIP_NOTES_STORED_MAX)throw Error('Histórico de relacionamento extenso: requer revisão assistida.');
  const merged=clean({...contacts,...(movedNotes.length?{relationship_notes:[...targetNotes,...movedNotes]}:{}),name:identityDisplayName(target),observation:[target.observation,source.observation].filter((v,i,a)=>v&&a.indexOf(v)===i).join('\n'),last_confirmation_code:target.last_confirmation_code||source.last_confirmation_code||'',orderCount:orders.length,totalSpent:orders.reduce((sum,d)=>sum+deliveryCustomerCharge(d),0),updated_at:at});
  const audit={sourceId,targetId,sourceName:identityDisplayName(source),targetName:identityDisplayName(target),sourceBefore:from.data,targetBefore:to.data,deliveryIds:from.orders.map(d=>d.id),targetDeliveryIds:to.orders.map(d=>d.id),targetLinkIds:to.linked,targetPlaceIds:to.places,deliveriesMoved:from.orders.length,at,actor_uid:uid,automatic,status:'merged'};
  if(Buffer.byteLength(JSON.stringify(audit),'utf8')>600000)throw Error('Histórico extenso: requer revisão assistida.');
  tx.create(auditRef,audit);tx.set(targetRef,merged,{merge:true});
  // Tombstone mantém o registro original e sincroniza em leitores incrementais.
  tx.update(sourceRef,{merged_into:targetId,identity_merge_id:auditRef.id,updated_at:at});
  for(const d of from.snapshot)tx.update(d.ref,{customer_id:targetId,updated_at:at});
  return {id:auditRef.id,deliveriesMoved:from.orders.length};
 });
}
export async function undoCustomerIdentity(db:Firestore,uid:string,id:string){
 if(!validId(id))throw Error('Histórico inválido.');
 const auditRef=db.collection(AUDIT).doc(id);
 return db.runTransaction(async tx=>{
  const snapshot=await tx.get(auditRef),a=snapshot.data();if(!a||a.status!=='merged')throw Error('Unificação já desfeita ou inexistente.');
  const sr=db.collection('customers').doc(a.sourceId),tr=db.collection('customers').doc(a.targetId);
  const [s,t,sourceRows,targetRows,si]=await Promise.all([tx.get(sr),tx.get(tr),tx.get(db.collection('deliveries').where('customer_id','==',a.sourceId).limit(1)),tx.get(db.collection('deliveries').where('customer_id','==',a.targetId).limit(181)),tx.get(db.collection(IDENTITIES).where('local_entity_type','==','customer').where('local_entity_id','==',a.sourceId).limit(1))]);
  if(!s.exists||!t.exists||s.data()?.identity_merge_id!==id||s.data()?.updated_at!==a.at||t.data()?.updated_at!==a.at||!sourceRows.empty||!si.empty)throw Error('O cadastro recebeu alterações posteriores. Nada foi sobrescrito.');
  const [from,to]=await Promise.all([readFacts(db,tx,a.sourceId),readFacts(db,tx,a.targetId)]);
  const same=(now:string[],before:unknown)=>JSON.stringify(now)===JSON.stringify(Array.isArray(before)?before:[]);
  if(!from||!to||from.places.length||to.places.length>=PLACE_LIMIT||!same(to.linked,a.targetLinkIds)||!same(to.places,a.targetPlaceIds))throw Error('O cadastro recebeu alterações posteriores. Nada foi sobrescrito.');
  const expected=new Set<string>([...a.deliveryIds,...a.targetDeliveryIds]),moved=new Set<string>(a.deliveryIds);
  if(targetRows.size!==expected.size||targetRows.docs.some(d=>!expected.has(d.id)||(moved.has(d.id)&&d.data().updated_at!==a.at)))throw Error('Pedidos alterados após a unificação. Revise antes de desfazer.');
  const at=new Date().toISOString();
  tx.set(sr,{...a.sourceBefore,updated_at:at});tx.set(tr,{...a.targetBefore,updated_at:at});
  for(const d of targetRows.docs)if(moved.has(d.id))tx.update(d.ref,{customer_id:a.sourceId,updated_at:at});
  tx.update(auditRef,{status:'undone',undone_at:at,undone_by:uid});return {id,deliveriesMoved:moved.size};
 });
}
export async function customerIdentityHistory(db:Firestore,uid:string){
 const [rows,decisions]=await Promise.all([db.collection(AUDIT).orderBy('at','desc').limit(60).get(),db.collection('customer_identity_decisions').doc(uid).get()]);
 return {history:rows.docs.map(d=>{const a=d.data();return {id:d.id,sourceName:a.sourceName,targetName:a.targetName,deliveriesMoved:a.deliveriesMoved,at:a.at,status:a.status};}),dismissed:Array.isArray(decisions.data()?.keys)?decisions.data()!.keys:[]};
}
export async function saveIdentityDecisions(db:Firestore,uid:string,keys:unknown){
 if(!Array.isArray(keys)||keys.length>100||keys.some(k=>typeof k!=='string'||k.length>4000))throw Error('Revisão inválida.');
 const ref=db.collection('customer_identity_decisions').doc(uid);
 await db.runTransaction(async tx=>{const s=await tx.get(ref);const previous=Array.isArray(s.data()?.keys)?s.data()!.keys:[];const next=[...new Set([...previous,...keys])];if(next.length>2000||Buffer.byteLength(JSON.stringify(next),'utf8')>600000)throw Error('Limite de revisões atingido.');tx.set(ref,{keys:next,updated_at:new Date().toISOString()});});
}
