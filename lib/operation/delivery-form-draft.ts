/** Account-scoped input snapshots. Never a remote writer or an authorization. */
type DraftStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export type DeliveryFormDraftLink={scope:string;stamp:string};
export type StoredDeliveryFormDraft<T>={version:1;stamp:string;savedAt:string;revision:string|null;value:T};
export type ReadDeliveryFormDraft<T>={raw:string;draft:StoredDeliveryFormDraft<T>};
const validStamp=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9-]{36}$/i.test(v);
export function deliveryFormDraftKey(owner:string,scope:string){
 if(!owner.trim()||owner.length>256||!scope||scope.length>800)throw Error('Contexto do rascunho inválido.');
 return (process.env.NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1==='true'?'dfl-epoch1:':'')+'dfl:delivery-form:v1:'+encodeURIComponent(owner)+':'+encodeURIComponent(scope);
}
export function validDeliveryFormDraftLink(v:unknown):v is DeliveryFormDraftLink{
 if(!v||typeof v!=='object')return false;
 const x=v as DeliveryFormDraftLink;return typeof x.scope==='string'&&x.scope.length>0&&x.scope.length<=800&&validStamp(x.stamp);
}
export function parseDeliveryFormDraft<T>(raw:string,validate:(v:unknown)=>v is T):ReadDeliveryFormDraft<T>{
 let d:StoredDeliveryFormDraft<T>;
 try{d=JSON.parse(raw);}catch{throw Error('Rascunho ilegível. A cópia anterior foi preservada.');}
 if(!d||d.version!==1||!validStamp(d.stamp)||typeof d.savedAt!=='string'||!Number.isFinite(Date.parse(d.savedAt))||
   !(d.revision===null||typeof d.revision==='string')||!validate(d.value))throw Error('Rascunho incompatível. A cópia anterior foi preservada.');
 return {raw,draft:d};
}
export function readDeliveryFormDraft<T>(storage:DraftStorage,key:string,validate:(v:unknown)=>v is T):ReadDeliveryFormDraft<T>|null{
 const raw=storage.getItem(key);return raw===null?null:parseDeliveryFormDraft(raw,validate);
}
export function writeDeliveryFormDraft<T>(storage:DraftStorage,key:string,expected:string|null,revision:string|null,value:T,validate:(v:unknown)=>v is T,stamp:()=>string,now:()=>string):ReadDeliveryFormDraft<T>{
 if(storage.getItem(key)!==expected)throw Error('O rascunho mudou em outra tela. Nenhuma versão foi sobrescrita.');
 if(expected!==null){
  const previous=parseDeliveryFormDraft(expected,validate);
  if(previous.draft.revision===revision&&JSON.stringify(previous.draft.value)===JSON.stringify(value))return previous;
 }
 const raw=JSON.stringify({version:1,stamp:stamp(),savedAt:now(),revision,value});
 const result=parseDeliveryFormDraft(raw,validate);
 storage.setItem(key,raw);
 if(storage.getItem(key)!==raw)throw Error('Não foi possível conferir a cópia local.');
 return result;
}
export function removeDeliveryFormDraft(storage:DraftStorage,key:string,expected:string|null){
 const current=storage.getItem(key);
 if(current===null)return;
 if(current!==expected)throw Error('Outra versão do rascunho foi preservada.');
 storage.removeItem(key);
 if(storage.getItem(key)!==null)throw Error('Não foi possível remover a cópia local.');
}
/** Retire only the exact input revision of the confirmed creation. Newer drafts
 * are never deleted; a corrupt copy remains for explicit review. */
export function finishLinkedDeliveryFormDraft(storage:DraftStorage,owner:string,link:DeliveryFormDraftLink){
 const key=deliveryFormDraftKey(owner,link.scope),raw=storage.getItem(key);
 if(raw===null)return;
 const parsed=JSON.parse(raw);
 if(!parsed||parsed.version!==1||!validStamp(parsed.stamp))throw Error('Rascunho anterior precisa de conferência.');
 if(parsed.stamp===link.stamp)removeDeliveryFormDraft(storage,key,raw);
}
const str=(v:unknown):v is string=>typeof v==='string';
const bool=(v:unknown):v is boolean=>typeof v==='boolean';
const isObject=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
const inValues=(v:unknown,values:readonly string[])=>str(v)&&values.includes(v);
export type DeliveryPlaceSelection={placeId:string;bindingId:string;unitId:string;customerId:string;addressId:string;addressSnapshot:string;unitLabel:string};
export function validDeliveryPlaceSelection(v:unknown):v is DeliveryPlaceSelection{
 if(!isObject(v))return false;
 const keys=['placeId','bindingId','unitId','customerId','addressId','addressSnapshot','unitLabel'];
 if(Object.keys(v).length!==keys.length||!keys.every(k=>str(v[k])))return false;
 const id=(s:unknown)=>str(s)&&s.length>0&&s.length<=256&&s.trim()===s&&!/[\/\x00-\x1f\x7f]/.test(s);
 return /^place-[a-f0-9]{64}$/.test(String(v.placeId))&&/^destination-[a-f0-9]{64}$/.test(String(v.bindingId))&&
 (v.unitId===''||/^unit-[a-f0-9]{64}$/.test(String(v.unitId)))&&id(v.customerId)&&id(v.addressId)&&
 String(v.addressSnapshot).trim().length>0&&String(v.addressSnapshot).length<=2000&&String(v.unitLabel).length<=240;
}
export function sameDeliveryPlaceSelection(a:unknown,b:DeliveryPlaceSelection):boolean{
 return validDeliveryPlaceSelection(a)&&a.placeId===b.placeId&&a.bindingId===b.bindingId&&a.unitId===b.unitId&&a.customerId===b.customerId&&a.addressId===b.addressId&&a.addressSnapshot===b.addressSnapshot&&a.unitLabel===b.unitLabel;
}
/** Multiple destinations stay unselected unless the operator explicitly selected a valid ID. */
export function initialDeliveryAddressId(addresses:readonly {id:string}[],explicitId?:string):string{
 if(explicitId&&addresses.filter(item=>item.id===explicitId).length===1)return explicitId;
 return addresses.length===1?addresses[0].id:'';
}
const payments=['dinheiro','pix','cartao','cartao_credito','cartao_debito'];
function beverageLinks(v:unknown):boolean{
 return Array.isArray(v)&&v.every(x=>isObject(x)&&str(x.name)&&str(x.product_id)&&str(x.product_name)&&typeof x.qty==='number'&&Number.isFinite(x.qty)&&x.qty>0&&x.unit==='un');
}
export type ContactDraft={name:string;phone:string;address:string;mapsLink:string;neighborhood:string;observation:string};
export type SelectionReceipt={id:string;before:ContactDraft;applied:ContactDraft};
function validReceipt(v:unknown,id:unknown){
 if(v===undefined||v===null)return true;
 return isObject(v)&&str(v.id)&&id===v.id&&[v.before,v.applied].every(row=>isObject(row)&&['name','phone','address','mapsLink','neighborhood','observation'].every(k=>str(row[k])));
}
export function restoreContact(current:ContactDraft,receipt:SelectionReceipt|null|undefined,id:string):ContactDraft{
 if(!receipt||receipt.id!==id)return current;
 const {before,applied}=receipt;
 const restore=(field:keyof ContactDraft)=>current[field]===applied[field]?before[field]:current[field];
 const changed=current.address!==applied.address;
 return {name:restore('name'),phone:restore('phone'),observation:restore('observation'),address:restore('address'),
   mapsLink:changed?current.mapsLink:restore('mapsLink'),neighborhood:changed?current.neighborhood:restore('neighborhood')};
}
function extraOrder(v:unknown):boolean{
 if(!isObject(v))return false;
 return validReceipt(v.selectionReceipt,v.selectedCustomerId)&&(v.neighborhood===undefined||str(v.neighborhood))&&(v.selectedCustomerId===undefined||str(v.selectedCustomerId))&&['id','orderId','ifoodId','confirmationCode','customerName','customerCharge','subsidy','changeFor','address','phone','mapsLink','drinks','observation'].every(k=>str(v[k]))&&inValues(v.paymentMethod,payments)&&bool(v.isPaid)&&bool(v.notifyWhatsapp)&&(v.beverageLinks===undefined||beverageLinks(v.beverageLinks))&&(v.deliveryFee===undefined||str(v.deliveryFee));
}
/** Validate actual controlled fields. No general DOM scraping, no credentials,
 * no persisted single-use consent tokens, and no unknown object merging. */
export function validateDeliveryFormFields(variant:'new'|'edit',v:unknown):boolean{
 if(!isObject(v))return false;
 const strings=['magicText','routeId','orderId','ifoodId','confirmationCode','customerName','phone','streetAddress','mapsLink','selectedAddressNeighborhood','value','changeFor','splitCash','splitOther','ifoodSubsidy','drinks','manualOrderItems','observation'];
 const booleans=['isPaid','splitEnabled','hasIfoodSubsidy','isUrgent','excludeFromReports'];
 if(!strings.every(k=>str(v[k]))||!booleans.every(k=>bool(v[k]))||
   !inValues(v.origin,['ifood','food99','keeta','loja'])||!(v.manualCommercialChannel===null||v.manualCommercialChannel==='whatsapp')||
   !inValues(v.fulfillmentMode,['delivery','external_delivery','pickup','counter'])||!(inValues(v.paymentMethod,payments)||(variant==='edit'&&v.paymentMethod===null))||
   !inValues(v.splitOtherMethod,variant==='new'?['pix','cartao']:['pix','cartao','cartao_credito','cartao_debito'])||
   !(v.temporaryCustomerId===null||str(v.temporaryCustomerId))||!beverageLinks(v.beverageLinks))return false;
 if(!validReceipt(v.selectionReceipt,v.selectedCustomerId)||!(v.deliveryFee===undefined||str(v.deliveryFee)))return false;
 if(!(v.platformPrepaid===undefined||v.platformPrepaid===null||bool(v.platformPrepaid))||!(v.informedMethod===undefined||v.informedMethod===null||inValues(v.informedMethod,payments)))return false;
 if(v.selectedPlace!==undefined&&v.selectedPlace!==null&&!validDeliveryPlaceSelection(v.selectedPlace))return false;
 if(variant==='edit')return (v.excludeCustomerMetrics===undefined||bool(v.excludeCustomerMetrics))&&bool(v.notifyWhatsapp)&&bool(v.moveWholeStop)&&(v.selectedCustomerId===undefined||str(v.selectedCustomerId));
 if(!['selectedCustomerId','selectedCustomerLabel','activeDraftId'].every(k=>str(v[k]))||
    !['keetaMethodKnown','isParserOpen','whatsappNoticeRequested','excludeCustomerMetrics'].every(k=>bool(v[k]))||
    !(v.importedMethodUnknown===undefined||bool(v.importedMethodUnknown))||
    !inValues(v.sameStopIdentityMode,['new','same'])||!inValues(v.ownerOrderContext,['','customer','owner_test','owner_provisional','store_pickup'])||
    !Array.isArray(v.extraIfoodOrders)||v.extraIfoodOrders.length>249||!v.extraIfoodOrders.every(extraOrder))return false;
 const ids=v.extraIfoodOrders.map(x=>x.id);
 return new Set(ids).size===ids.length&&!ids.includes('primary')&&(v.activeDraftId==='primary'||ids.includes(v.activeDraftId));
}
