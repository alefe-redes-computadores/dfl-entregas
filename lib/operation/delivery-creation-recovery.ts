import type { Delivery } from '@/types';
import { deliveryImportDocumentId } from './delivery-import-identity';
import {finishLinkedDeliveryFormDraft,validDeliveryFormDraftLink,validDeliveryPlaceSelection,sameDeliveryPlaceSelection,type DeliveryFormDraftLink} from './delivery-form-draft';

type LocalStorage = Pick<Storage,'length'|'key'|'getItem'|'setItem'|'removeItem'>;
export type DeliveryInboxLink={dayKey:string;id:string;createdAt:string;source:'ifood'|'food99'|'keeta'|'whatsapp'|'loja'|'texto'};
export type DeliveryCreationAttempt = {
  version: 1;
  day: string;
  shiftOpenedAt: string | null;
  orders: Delivery[];
  writer?:'single'|'batch';
  inbox?:DeliveryInboxLink|null;
  formDraft?:DeliveryFormDraftLink|null;
};
export type StoredDeliveryAttempt = { owner:string; key:string; raw:string; attempt:DeliveryCreationAttempt };
const prefix=(owner:string,epoch1=process.env.NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1==='true')=>{
  if(!owner.trim()||owner.length>256)throw Error('Entre na conta antes de recuperar pedidos.');
  return (epoch1?'dfl-epoch1:':'')+'dfl:delivery-creation:v1:'+encodeURIComponent(owner)+':';
};
const isDate=(s:unknown):s is string=>typeof s==='string'&&s.length<=40&&Number.isFinite(Date.parse(s));
const idOk=(s:unknown):s is string=>typeof s==='string'&&/^dfl-[A-Za-z0-9-]{12,160}$/.test(s);
const revisionOk=(s:unknown):s is string=>typeof s==='string'&&/^bot-v1-[a-f0-9-]{36}$/i.test(s);
const originOk=(s:unknown)=>['ifood','food99','keeta','loja'].includes(String(s));
const modeOk=(s:unknown)=>['delivery','external_delivery','pickup','counter'].includes(String(s));
const paymentOk=(s:unknown)=>['dinheiro','pix','cartao','cartao_credito','cartao_debito'].includes(String(s));
function validateOrder(value:unknown):value is Delivery{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const d=value as Delivery;
 if(!idOk(d.id)||!revisionOk(d.manual_contact_revision)||!isDate(d.created_at)||d.createdAt!==d.created_at||d.updated_at!==d.created_at||
    d.source_system!==undefined||!originOk(d.origin)||!modeOk(d.fulfillment_mode)||!(paymentOk(d.payment_method)||(d.payment_method===null&&(d.fulfillment_mode==='external_delivery'?d.payment_state==='platform_managed'&&d.is_paid===false:d.receipt_authority==='platform'&&d.payment_state==='paid'&&d.is_paid===true)&&!d.payment_splits?.length&&!d.change_for))||
    typeof d.value!=='number'||!Number.isFinite(d.value)||d.value<0||typeof d.is_paid!=='boolean'||
    typeof d.customer_id!=='string'||typeof d.route_id!=='string'||typeof d.address_string!=='string'||typeof d.maps_link!=='string'||
    typeof d.notify_whatsapp!=='boolean'||typeof d.manual_messaging_opt_in_v1!=='boolean')return false;
 if(d.fulfillment_mode==='delivery'?!d.route_id:Boolean(d.route_id))return false;
 // Recebimento pela loja só existe em entrega pela plataforma e com forma real.
 if(d.receipt_authority!==undefined&&!(d.receipt_authority==='store'&&d.fulfillment_mode==='external_delivery'&&paymentOk(d.payment_method))&&!(d.receipt_authority==='platform'&&d.payment_method===null&&['ifood','food99','keeta'].includes(String(d.origin))))return false;
 if(d.platform_informed_method!==undefined&&(d.receipt_authority!=='platform'||!paymentOk(d.platform_informed_method)))return false;
 if(d.selected_place!==undefined&&(!validDeliveryPlaceSelection(d.selected_place)||d.fulfillment_mode!=='delivery'||d.customer_id!==d.selected_place.customerId||d.address_string!==d.selected_place.addressSnapshot))return false;
 const canonical=deliveryImportDocumentId(d);
 if((d.origin==='food99'||d.origin==='keeta')&&!canonical)return false;
 if(canonical&&canonical!==d.id)return false;
 // A criação não pode conter campos de conclusão, cancelamento, integração
 // externa ou histórico. Um rascunho não é uma atualização de documento.
 const allowed=new Set(['id','route_id','fulfillment_mode','logistics_provider','receipt_authority','platform_informed_method','stop_group_id','origin','manual_commercial_channel','order_id','ifood_id','confirmation_code','customer_id','customer_name','exclude_from_reports','exclude_customer_metrics','developer_test','owner_order_context','value','customer_charge','ifood_subsidy','charged_delivery_fee','is_paid','is_urgent','payment_method','payment_splits','payment_state','change_for','address_string','maps_link','phone','notify_whatsapp','manual_order_items','manual_contact_revision','manual_messaging_opt_in_v1','observation','address_complement','address_reference','drinks','drinks_catalog_links','selected_place','createdAt','created_at','updated_at']);
 return Object.keys(d).every(k=>allowed.has(k));
}
function validInboxLink(value:unknown):value is DeliveryInboxLink{
 if(!value||typeof value!=='object')return false;
 const v=value as DeliveryInboxLink;
 return /^\d{4}-\d{2}-\d{2}$/.test(v.dayKey)&&typeof v.id==='string'&&v.id.startsWith('inbox-')&&v.id.length<=180&&isDate(v.createdAt)&&['ifood','food99','keeta','whatsapp','loja','texto'].includes(v.source);
}
function parse(raw:string):DeliveryCreationAttempt{
 let a:DeliveryCreationAttempt;
 try{a=JSON.parse(raw);}catch{throw Error('Tentativa de pedido ilegível. Preserve os dados deste aparelho.');}
 if(!a||a.version!==1||! /^\d{4}-\d{2}-\d{2}$/.test(a.day)||!(a.shiftOpenedAt===null||isDate(a.shiftOpenedAt))||
    !(a.formDraft===undefined||a.formDraft===null||validDeliveryFormDraftLink(a.formDraft))||
    !(a.inbox===undefined||a.inbox===null||validInboxLink(a.inbox))||
    !Array.isArray(a.orders)||a.orders.length<1||a.orders.length>250||!a.orders.every(validateOrder)||
    !(a.writer===undefined||a.writer==='batch'||(a.writer==='single'&&a.orders.length===1))||
    new Set(a.orders.map(d=>d.id)).size!==a.orders.length||
    a.orders.some(d=>d.created_at!==a.orders[0].created_at)||
    new Set(a.orders.map(d=>d.manual_contact_revision)).size!==a.orders.length)
   throw Error('Tentativa de pedido inválida. Nenhuma nova gravação foi iniciada.');
 return a;
}
export function listDeliveryAttempts(storage:LocalStorage,owner:string,epoch1=process.env.NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1==='true'):StoredDeliveryAttempt[]{
 const base=prefix(owner,epoch1), result:StoredDeliveryAttempt[]=[];
 for(let i=0;i<storage.length;i++){
  const key=storage.key(i);
  if(!key?.startsWith(base))continue;
  const raw=storage.getItem(key);
  if(raw===null)continue;
  const attempt=parse(raw);
  if(key!==base+attempt.orders[0].manual_contact_revision)throw Error('Identidade da tentativa inválida.');
  result.push({owner,key,raw,attempt});
 }
 return result.sort((a,b)=>a.attempt.orders[0].created_at!.localeCompare(b.attempt.orders[0].created_at!));
}
/** P0: tentativas são independentes. Uma tentativa antiga não bloqueia pedidos novos;
 * a identidade (revisão do primeiro pedido) continua única e a unicidade do documento
 * é garantida pelo store, em transação, antes de qualquer gravação. */
export function reserveDeliveryAttempt(storage:LocalStorage,owner:string,attempt:DeliveryCreationAttempt):StoredDeliveryAttempt{
 const raw=JSON.stringify(attempt);
 const checked=parse(raw);
 // Cada tentativa tem uma chave própria. Abas concorrentes jamais sobrescrevem
 // uma tentativa distinta; a leitura seguinte encontrará ambas.
 const key=prefix(owner)+checked.orders[0].manual_contact_revision;
 if(storage.getItem(key)!==null)throw Error('Identidade de tentativa já reservada.');
 storage.setItem(key,raw);
 if(storage.getItem(key)!==raw)throw Error('Não foi possível preservar a tentativa neste aparelho.');
 return {owner,key,raw,attempt:checked};
}
export function assertDeliveryAttemptCurrent(storage:LocalStorage,entry:StoredDeliveryAttempt):void{
 if(storage.getItem(entry.key)!==entry.raw)throw Error('A tentativa mudou em outra tela. Confira novamente.');
}
export function finishDeliveryAttempt(storage:LocalStorage,entry:StoredDeliveryAttempt):void{
 assertDeliveryAttemptCurrent(storage,entry);
 if(entry.attempt.formDraft)finishLinkedDeliveryFormDraft(storage,entry.owner,entry.attempt.formDraft);
 storage.removeItem(entry.key);
 if(storage.getItem(entry.key)!==null)throw Error('Não foi possível encerrar a tentativa local.');
}
export type DeliveryAttemptEvidence={id:string;exists:boolean;fromCache:boolean;hasPendingWrites:boolean;data?:Partial<Delivery>;placeLink?:{id:string;delivery_id:string;place_id:string;unit_id:string;customer_id:string;address_id:string;address_snapshot:string}|null};
export function classifyDeliveryAttempt(attempt:DeliveryCreationAttempt,evidence:readonly DeliveryAttemptEvidence[]):'confirmed'|'absent'|'uncertain'|'conflict'{
 if(evidence.length!==attempt.orders.length||new Set(evidence.map(e=>e.id)).size!==evidence.length)return 'uncertain';
 let found=0;
 for(const order of attempt.orders){
  const e=evidence.find(item=>item.id===order.id);
  if(!e||e.fromCache!==false||e.hasPendingWrites!==false)return 'uncertain';
  if(!e.exists){if(e.placeLink)return 'conflict';continue;}
  // Same actual creation receipt, not just an occupied commercial ID.
  if(!e.data||e.data.id!==order.id||e.data.created_at!==order.created_at||e.data.manual_contact_revision!==order.manual_contact_revision)return 'conflict';
  if(order.selected_place){const choice=order.selected_place,link=e.placeLink;if(!sameDeliveryPlaceSelection(e.data.selected_place,choice)||!link||link.delivery_id!==order.id||link.place_id!==choice.placeId||link.unit_id!==choice.unitId||link.customer_id!==choice.customerId||link.address_id!==choice.addressId||link.address_snapshot!==choice.addressSnapshot)return 'conflict';}
  found++;
 }
 return found===attempt.orders.length?'confirmed':found===0?'absent':'conflict';
}
/** Prova de não gravação: nenhum pedido desta tentativa existe com o recibo desta
 * tentativa (mesma criação e mesma revisão), e a leitura veio do servidor sem escrita pendente.
 * Documentos de outros pedidos que ocupem o mesmo número NÃO contam como gravação desta tentativa. */
export function deliveryAttemptNotWritten(attempt:DeliveryCreationAttempt,evidence:readonly DeliveryAttemptEvidence[]):boolean{
 if(evidence.length!==attempt.orders.length||new Set(evidence.map(e=>e.id)).size!==evidence.length)return false;
 return attempt.orders.every(order=>{
  const e=evidence.find(item=>item.id===order.id);
  if(!e||e.fromCache!==false||e.hasPendingWrites!==false)return false;
  if(!e.exists)return !e.placeLink;
  const own=e.data?.id===order.id&&e.data?.created_at===order.created_at&&e.data?.manual_contact_revision===order.manual_contact_revision;
  return !own;
 });
}
const releasedPrefix=(owner:string,epoch1=process.env.NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1==='true')=>(epoch1?'dfl-epoch1:':'')+'dfl:delivery-creation-released:v1:'+encodeURIComponent(owner)+':';
/** Libera a tentativa somente com prova de não gravação. O conteúdo original é arquivado
 * em chave separada (zero perda de dados); nenhum pedido ou mensagem é criado ou repetido. */
export function releaseUnwrittenDeliveryAttempt(storage:LocalStorage,entry:StoredDeliveryAttempt,evidence:readonly DeliveryAttemptEvidence[]):void{
 if(!deliveryAttemptNotWritten(entry.attempt,evidence))throw Error('A gravação pode ter ocorrido. A tentativa foi preservada; confira a lista antes de liberar.');
 assertDeliveryAttemptCurrent(storage,entry);
 const archiveKey=releasedPrefix(entry.owner)+entry.attempt.orders[0].manual_contact_revision;
 const prior=storage.getItem(archiveKey);
 if(prior!==null&&prior!==entry.raw)throw Error('Já existe um arquivo diferente para esta tentativa. Nada foi removido.');
 storage.setItem(archiveKey,entry.raw);
 if(storage.getItem(archiveKey)!==entry.raw)throw Error('Não foi possível preservar a tentativa liberada.');
 storage.removeItem(entry.key);
 if(storage.getItem(entry.key)!==null)throw Error('Não foi possível encerrar a tentativa local.');
}
export function sameDeliveryAttemptContext(a:DeliveryCreationAttempt,day:string,shiftOpenedAt:string|null):boolean{
 return a.day===day&&a.shiftOpenedAt===shiftOpenedAt;
}

/** The original iFood form always uses the batch authority, even for one item.
 * Older local receipts have no writer field; preserve their original form contract.
 */
export function deliveryAttemptWriter(attempt:DeliveryCreationAttempt):'single'|'batch'{
 return attempt.writer??(attempt.orders.length>1||attempt.orders[0]?.origin==='ifood'?'batch':'single');
}
export function requiresConfirmedCreation(order:Pick<Delivery,'source_system'|'manual_contact_revision'|'selected_place'>):boolean{
 return order.source_system!=='dfl_site'&&Boolean(order.manual_contact_revision||order.selected_place);
}
/** A server snapshot may already have arrived during the write. Never replace
 * that version (or duplicate it) with the prepared creation payload.
 */
export function appendConfirmedCreations<T extends {id:string}>(current:T[],confirmed:readonly T[]):T[]{
 const known=new Set(current.map(row=>row.id));
 const missing:T[]=[];
 for(const row of confirmed){if(!known.has(row.id)){known.add(row.id);missing.push(row);}}
 return missing.length?[...missing,...current]:current;
}
