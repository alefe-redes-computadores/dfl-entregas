import type {Firestore,DocumentData,Transaction} from 'firebase-admin/firestore';
import type {Customer,Delivery} from '@/types';
import {identityDecision,identityDisplayName} from '@/lib/customer-identity-360';
import {customerContactPayload,customerPhones,customerAddresses} from '@/lib/customer-contact-book';
import {deliveryCustomerCharge} from '@/lib/delivery-finance';
import {RELATIONSHIP_NOTES_STORED_MAX} from '@/lib/customer-relationship-notes';
const AUDIT='customer_identity_audit',IDENTITIES='integration_external_identities';
/** Never tombstone or undo identities that now own confirmed place relations. */
async function assertNoPlaceRelations(db:Firestore,tx:Transaction,ids:string[]){
 const rows=await Promise.all(ids.flatMap(id=>['customer_place_destinations','customer_place_orders'].map(name=>tx.get(db.collection(name).where('customer_id','==',id).limit(1)))));
 if(rows.some(r=>!r.empty))throw Error('Cliente possui vínculos de local ou pedidos históricos. Revise essas relações antes da unificação ou reversão.');
}
const clean=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const validId=(v:string)=>typeof v==='string'&&v.length>0&&v.length<=180&&!v.includes('/');
function assertCustomer(c:Customer){if(c.merged_into||c.internal_owner_verified||c.exclude_from_rankings||c.exclude_from_analytics||c.operational_review?.events?.length)throw Error('Cadastro protegido ou já incorporado.');}
function assertOrders(rows:Delivery[]){if(rows.some(d=>d.source_system==='dfl_site'||d.external_order_id||d.external_customer_id||!d.completed||d.developer_test||d.owner_order_context==='owner_test'||d.owner_order_context==='owner_provisional'))throw Error('Há pedidos ativos, externos ou protegidos. Revise manualmente antes de consolidar.');}
export async function mergeCustomerIdentity(db:Firestore,uid:string,sourceId:string,targetId:string,automatic:boolean){
 if(!validId(sourceId)||!validId(targetId)||sourceId===targetId)throw Error('Cadastros inválidos.');
 const sourceRef=db.collection('customers').doc(sourceId),targetRef=db.collection('customers').doc(targetId),auditRef=db.collection(AUDIT).doc();
 return db.runTransaction(async tx=>{
  const [ss,ts,sd,td,si,ti]=await Promise.all([tx.get(sourceRef),tx.get(targetRef),tx.get(db.collection('deliveries').where('customer_id','==',sourceId).limit(181)),tx.get(db.collection('deliveries').where('customer_id','==',targetId).limit(181)),tx.get(db.collection(IDENTITIES).where('local_entity_type','==','customer').where('local_entity_id','==',sourceId).limit(1)),tx.get(db.collection(IDENTITIES).where('local_entity_type','==','customer').where('local_entity_id','==',targetId).limit(1))]);
  if(!ss.exists||!ts.exists)throw Error('Cadastro não encontrado.');
  const source={...ss.data(),id:sourceId} as Customer,target={...ts.data(),id:targetId} as Customer;
  if(source.merged_into===targetId&&source.identity_merge_id){const previous=await tx.get(db.collection(AUDIT).doc(source.identity_merge_id));if(previous.exists&&previous.data()?.status==='merged')return {id:previous.id,deliveriesMoved:Number(previous.data()?.deliveriesMoved||0)};}
  assertCustomer(source);assertCustomer(target);
  const decision=identityDecision(source,target);
  if(decision==='distinct'||(automatic&&decision!=='strong'))throw Error('Não há evidência suficiente de que sejam a mesma pessoa.');
  if(!si.empty||!ti.empty)throw Error('Cadastro integrado: preservar os vínculos externos.');
  await assertNoPlaceRelations(db,tx,[sourceId,targetId]);
  if(sd.size+td.size>180)throw Error('Histórico extenso: requer revisão assistida.');
  const orders=[...sd.docs,...td.docs].map(d=>({...d.data(),id:d.id}) as Delivery);
  assertOrders(orders);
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
  const audit={sourceId,targetId,sourceName:identityDisplayName(source),targetName:identityDisplayName(target),sourceBefore:ss.data()!,targetBefore:ts.data()!,deliveryIds:sd.docs.map(d=>d.id),targetDeliveryIds:td.docs.map(d=>d.id),deliveriesMoved:sd.size,at,actor_uid:uid,automatic,status:'merged'};
  if(Buffer.byteLength(JSON.stringify(audit),'utf8')>600000)throw Error('Histórico extenso: requer revisão assistida.');
  tx.create(auditRef,audit);tx.set(targetRef,merged,{merge:true});
  // Tombstone mantém o registro original e sincroniza em leitores incrementais.
  tx.update(sourceRef,{merged_into:targetId,identity_merge_id:auditRef.id,updated_at:at});
  for(const d of sd.docs)tx.update(d.ref,{customer_id:targetId,updated_at:at});
  return {id:auditRef.id,deliveriesMoved:sd.size};
 });
}
export async function undoCustomerIdentity(db:Firestore,uid:string,id:string){
 if(!validId(id))throw Error('Histórico inválido.');
 const auditRef=db.collection(AUDIT).doc(id);
 return db.runTransaction(async tx=>{
  const snapshot=await tx.get(auditRef),a=snapshot.data();if(!a||a.status!=='merged')throw Error('Unificação já desfeita ou inexistente.');
  const sr=db.collection('customers').doc(a.sourceId),tr=db.collection('customers').doc(a.targetId);
  const [s,t,sourceRows,targetRows,si,ti]=await Promise.all([tx.get(sr),tx.get(tr),tx.get(db.collection('deliveries').where('customer_id','==',a.sourceId).limit(1)),tx.get(db.collection('deliveries').where('customer_id','==',a.targetId).limit(181)),tx.get(db.collection(IDENTITIES).where('local_entity_type','==','customer').where('local_entity_id','==',a.sourceId).limit(1)),tx.get(db.collection(IDENTITIES).where('local_entity_type','==','customer').where('local_entity_id','==',a.targetId).limit(1))]);
  if(!s.exists||!t.exists||s.data()?.identity_merge_id!==id||s.data()?.updated_at!==a.at||t.data()?.updated_at!==a.at||!sourceRows.empty||!si.empty||!ti.empty)throw Error('O cadastro recebeu alterações posteriores. Nada foi sobrescrito.');
  await assertNoPlaceRelations(db,tx,[a.sourceId,a.targetId]);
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
