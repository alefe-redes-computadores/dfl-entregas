import {collection,doc,getDocFromServer,getDocsFromServer,query,where,runTransaction,type Firestore,type Transaction} from 'firebase/firestore';
import type {Customer,Delivery} from '@/types';
import {nextEntityRevision,assertEntityRevision} from '@/lib/store/guardedEntityUpdate';
import {normalizePlace,placeDocumentId,placePhysicalKey,placeSearchKey,validPlaceId,validRelationId,placeUnit,destinationDocumentId,orderDocumentId,confirmedPlaceAddress,assertPlaceAddressCompatible,eligiblePlaceOrder,unitLabel,type PlaceFields,type PlaceUnitFields,type CustomerPlace,type PlaceDestinationLink,type PlaceOrderLink,type PlaceDetails} from '@/lib/customer-places';

import {validDeliveryPlaceSelection} from '@/lib/operation/delivery-form-draft';

/** Prepare historical relation inside the SAME transaction as the delivery. All reads precede writes. */
export async function prepareSelectedPlaceOrder(db:Firestore,tx:Transaction,delivery:Delivery){
 const selection=delivery.selected_place;
 if(!selection)return null;
 if(!validDeliveryPlaceSelection(selection)||delivery.source_system==='dfl_site'||delivery.fulfillment_mode!=='delivery'||delivery.customer_id!==selection.customerId||delivery.address_string!==selection.addressSnapshot)throw Error('Destino selecionado diverge do pedido. Confira cliente e unidade.');
 if(await destinationDocumentId(selection.customerId,selection.addressId)!==selection.bindingId)throw Error('Identidade do destino inválida.');
 const id=await orderDocumentId(delivery.id),ref=doc(db,'customer_place_orders',id);
 const [p,b,c,previous]=await Promise.all([tx.get(doc(db,'customer_places',selection.placeId)),tx.get(doc(db,'customer_place_destinations',selection.bindingId)),tx.get(doc(db,'customers',selection.customerId)),tx.get(ref)]);
 const place=p.exists()?p.data() as CustomerPlace:undefined,binding=b.exists()?b.data() as PlaceDestinationLink:undefined;
 if(!place||place.id!==selection.placeId||!Array.isArray(place.units)||!binding||binding.id!==selection.bindingId||binding.place_id!==selection.placeId||binding.unit_id!==selection.unitId||binding.customer_id!==selection.customerId||binding.address_id!==selection.addressId||binding.address_snapshot!==selection.addressSnapshot)throw Error('O vínculo do local mudou. Selecione novamente a unidade.');
 const unit=place.units.find(item=>item.id===selection.unitId);
 if((selection.unitId&&!unit)||unitLabel(unit)!==selection.unitLabel)throw Error('A unidade mudou. Confira o destino.');
 const customer=c.exists()?{...c.data(),id:c.id} as Customer:undefined;
 confirmedPlaceAddress(customer,selection.addressId,selection.addressSnapshot);
 if(delivery.customer_name?.trim()&&delivery.customer_name.trim()!==customer?.name.trim())throw Error('O nome do cliente mudou. Confirme o cadastro selecionado novamente.');
 if(!eligiblePlaceOrder(delivery,binding))throw Error('Pedido ou destino não elegível para o vínculo confirmado.');
 if(previous.exists()){
  const old=previous.data() as PlaceOrderLink;
  if(old.id===id&&old.delivery_id===delivery.id&&old.place_id===selection.placeId&&old.unit_id===selection.unitId&&old.customer_id===selection.customerId&&old.address_id===selection.addressId&&old.address_snapshot===selection.addressSnapshot)return null;
  throw Error('Pedido já possui outro vínculo histórico. Corrija pelo cadastro de locais; o histórico foi preservado.');
 }
 const link:PlaceOrderLink={id,place_id:selection.placeId,unit_id:selection.unitId,customer_id:selection.customerId,address_id:selection.addressId,address_snapshot:selection.addressSnapshot,delivery_id:delivery.id,created_at:nextEntityRevision()};
 return {ref,link};
}

/** Local operational authority. No writes to customer, delivery, Site or messaging snapshots.
 * All document identities are stable. No implicit migration, merge or on-mount write. */
export function createPlaceRepository(db:Firestore,guard:()=>void){
 const places='customer_places',destinations='customer_place_destinations',orders='customer_place_orders';
 const placeRef=(id:string)=>{if(!validPlaceId(id))throw Error('Local inválido.');return doc(db,places,id);};
 const record=(snapshot:{exists:()=>boolean;id:string;data:()=>unknown}):CustomerPlace=>{
  if(!snapshot.exists())throw Error('Local não encontrado.');
  const p=snapshot.data() as CustomerPlace;
  if(!p||p.id!==snapshot.id||!Array.isArray(p.units)||!Array.isArray(p.aliases))throw Error('Cadastro do local requer revisão.');
  return p;
 };
 return {
  async list():Promise<CustomerPlace[]>{
   guard();const snapshot=await getDocsFromServer(collection(db,places));guard();
   return snapshot.docs.map(record).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  },
  async details(id:string):Promise<PlaceDetails>{
   guard();const ref=placeRef(id);
   const [p,links,history]=await Promise.all([getDocFromServer(ref),getDocsFromServer(query(collection(db,destinations),where('place_id','==',id))),getDocsFromServer(query(collection(db,orders),where('place_id','==',id)))]);
   guard();const place=record(p);
   const addressLinks=links.docs.map(d=>d.data() as PlaceDestinationLink),orderLinks=history.docs.map(d=>d.data() as PlaceOrderLink);
   if(addressLinks.some((l,i)=>l.id!==links.docs[i].id||l.place_id!==id)||orderLinks.some((l,i)=>l.id!==history.docs[i].id||l.place_id!==id))throw Error('Vínculo do local requer revisão.');
   return {place,destinations:addressLinks,orders:orderLinks};
  },
  async create(fields:PlaceFields):Promise<{place:CustomerPlace;existing:boolean}>{
   guard();const clean=normalizePlace(fields),id=await placeDocumentId(clean),ref=placeRef(id);
   return runTransaction(db,async tx=>{
    const current=await tx.get(ref);guard();
    if(current.exists()){
     const p=record(current);if(placePhysicalKey(p)!==placePhysicalKey(clean))throw Error('Identidade física divergente.');
     if(p.postal_code&&clean.postal_code&&p.postal_code!==clean.postal_code)throw Error('CEP divergente em local existente. Revise o endereço.');
     return {place:p,existing:true};
    }
    const now=nextEntityRevision(),place:CustomerPlace={...clean,id,aliases:[],units:[],created_at:now,updated_at:now};
    tx.set(ref,place);return {place,existing:false};
   });
  },
  async revise(id:string,expected:string,fields:PlaceFields):Promise<CustomerPlace>{
   guard();const clean=normalizePlace(fields),ref=placeRef(id);
   return runTransaction(db,async tx=>{
    const current=record(await tx.get(ref));guard();assertEntityRevision(current,expected);
    if(placePhysicalKey(current)!==placePhysicalKey(clean)||current.street!==clean.street||current.number!==clean.number||current.city!==clean.city||current.uf!==clean.uf||current.neighborhood!==clean.neighborhood||current.postal_code!==clean.postal_code)throw Error('A identidade física não pode ser alterada por renomeação.');
    const aliases=[...current.aliases];
    if(placeSearchKey(current.name)!==placeSearchKey(clean.name)&&!aliases.some(a=>placeSearchKey(a)===placeSearchKey(current.name)))aliases.push(current.name);
    if(aliases.length>100)throw Error('Histórico de nomes requer revisão.');
    const patch={name:clean.name,maps_link:clean.maps_link,access_reference:clean.access_reference,aliases,updated_at:nextEntityRevision(current.updated_at)};
    tx.update(ref,patch);return {...current,...patch};
   });
  },
  async binding(customerId:string,addressId:string):Promise<PlaceDestinationLink|null>{
   guard();const id=await destinationDocumentId(customerId,addressId);
   const snap=await getDocFromServer(doc(db,destinations,id));guard();
   if(!snap.exists())return null;
   const link=snap.data() as PlaceDestinationLink;
   if(link.id!==id||link.customer_id!==customerId||link.address_id!==addressId||!Array.isArray(link.history))throw Error('Vínculo anterior inválido.');
   return link;
  },
  async bind(input:{placeId:string;customerId:string;addressId:string;addressSnapshot:string;unit:PlaceUnitFields|null;expectedBinding:string|null;confirmMove:boolean}):Promise<PlaceDestinationLink>{
   guard();const ref=placeRef(input.placeId),id=await destinationDocumentId(input.customerId,input.addressId),linkRef=doc(db,destinations,id);
   const selectedUnit=input.unit?await placeUnit(input.placeId,input.unit):null;
   return runTransaction(db,async tx=>{
    const [p,c,l]=await Promise.all([tx.get(ref),tx.get(doc(db,'customers',input.customerId)),tx.get(linkRef)]);
    const place=record(p);
    const address=confirmedPlaceAddress(c.exists()?{...c.data(),id:c.id} as Customer:undefined,input.addressId,input.addressSnapshot);
    assertPlaceAddressCompatible(place,address);
    const prior=l.exists()?l.data() as PlaceDestinationLink:null;
    if(prior&&(prior.id!==id||prior.customer_id!==input.customerId||prior.address_id!==input.addressId||!Array.isArray(prior.history)))throw Error('Vínculo anterior inválido.');
    const unitId=selectedUnit?.id||'';
    guard();
    if(prior&&prior.place_id===place.id&&prior.unit_id===unitId&&prior.address_snapshot===address.address)return prior;
    if((prior?.updated_at??null)!==input.expectedBinding)throw Error('Vínculo alterado em outro aparelho. Confira novamente.');
    if(prior&&!input.confirmMove)throw Error('Confirme a substituição do vínculo atual.');
    const now=nextEntityRevision(prior?.updated_at??null);
    const history=prior?[...prior.history,{place_id:prior.place_id,unit_id:prior.unit_id,address_snapshot:prior.address_snapshot,at:now}]:[];
    if(history.length>100)throw Error('Histórico do vínculo requer revisão.');
    const link:PlaceDestinationLink={id,place_id:place.id,unit_id:unitId,customer_id:input.customerId,address_id:address.id,address_snapshot:address.address,created_at:prior?.created_at||now,updated_at:now,history};
    if(selectedUnit&&!place.units.some(u=>u.id===selectedUnit.id)){
     if(place.units.length>=500)throw Error('Limite de unidades deste local atingido. Revise o cadastro.');
     tx.update(ref,{units:[...place.units,selectedUnit],updated_at:nextEntityRevision(place.updated_at)});
    }
    tx.set(linkRef,link);return link;
   });
  },
  async linkOrder(placeId:string,bindingId:string,deliveryId:string):Promise<PlaceOrderLink>{
   guard();if(!/^destination-[a-f0-9]{64}$/.test(bindingId)||!validRelationId(deliveryId))throw Error('Vínculo inválido.');
   const ref=placeRef(placeId),id=await orderDocumentId(deliveryId),orderRef=doc(db,orders,id);
   return runTransaction(db,async tx=>{
    const [p,b,d,existing]=await Promise.all([tx.get(ref),tx.get(doc(db,destinations,bindingId)),tx.get(doc(db,'deliveries',deliveryId)),tx.get(orderRef)]);
    const place=record(p);guard();
    if(existing.exists()){
     const previous=existing.data() as PlaceOrderLink;
     const observed=b.exists()?b.data() as PlaceDestinationLink:null;
     if(previous.id===id&&previous.delivery_id===deliveryId&&previous.place_id===placeId&&observed&&observed.customer_id===previous.customer_id&&observed.address_id===previous.address_id&&observed.unit_id===previous.unit_id)return previous;
     throw Error('Pedido já possui vínculo histórico com outro local. Não será sobrescrito.');
    }
    const binding=b.exists()?b.data() as PlaceDestinationLink:null;
    if(!binding||binding.id!==bindingId||binding.place_id!==placeId||(binding.unit_id&&!place.units.some(u=>u.id===binding.unit_id)))throw Error('Destino vinculado não está mais neste local.');
    const customer=await tx.get(doc(db,'customers',binding.customer_id));
    confirmedPlaceAddress(customer.exists()?{...customer.data(),id:customer.id} as Customer:undefined,binding.address_id,binding.address_snapshot);
    const delivery=d.exists()?{...d.data(),id:d.id} as Delivery:undefined;
    if(!eligiblePlaceOrder(delivery,binding))throw Error('Pedido ou destino diverge do vínculo confirmado.');
    guard();const link:PlaceOrderLink={id,place_id:placeId,unit_id:binding.unit_id,customer_id:binding.customer_id,address_id:binding.address_id,address_snapshot:delivery!.address_string!,delivery_id:deliveryId,created_at:nextEntityRevision()};
    tx.set(orderRef,link);return link;
   });
  }
 };
}
