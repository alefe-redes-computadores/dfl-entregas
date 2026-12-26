import { neighborhoodKey } from '@/lib/operation/neighborhood-intelligence';
import type {Customer,CustomerAddress,Delivery} from '@/types';
import {trustedMapsLink} from '@/lib/maps';
import {getFulfillmentMode} from '@/lib/delivery-mode';
import {isCancelledSiteDelivery} from '@/lib/integration/site-order';

export type PlaceFields={name:string;street:string;number:string;neighborhood:string;city:string;uf:string;postal_code:string;maps_link:string;access_reference:string};
export type PlaceUnitFields={kind:'apartamento'|'casa'|'sala'|'outro';tower:string;number:string};
export type PlaceUnit=PlaceUnitFields & {id:string};
export type CustomerPlace=PlaceFields & {id:string;aliases:string[];units:PlaceUnit[];created_at:string;updated_at:string};
export type PlaceDestinationLink={id:string;place_id:string;unit_id:string;customer_id:string;address_id:string;address_snapshot:string;updated_at:string;created_at:string;history:{place_id:string;unit_id:string;address_snapshot:string;at:string}[]};
export type PlaceOrderLink={id:string;place_id:string;unit_id:string;customer_id:string;address_id:string;address_snapshot:string;delivery_id:string;created_at:string};
export type PlaceDetails={place:CustomerPlace;destinations:PlaceDestinationLink[];orders:PlaceOrderLink[]};
export const EMPTY_PLACE:PlaceFields={name:'',street:'',number:'',neighborhood:'',city:'',uf:'',postal_code:'',maps_link:'',access_reference:''};
export const EMPTY_UNIT:PlaceUnitFields={kind:'apartamento',tower:'',number:''};
const UFS=new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
export const placeSearchKey=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g,' ').trim();
const streetKey=(s:string)=>placeSearchKey(s).replace(/^r /,'rua ').replace(/^av /,'avenida ').replace(/^trav /,'travessa ');
const exactText=(s:string)=>s.trim().normalize('NFC').replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
export function validPlaceId(id:string){return /^place-[a-f0-9]{64}$/.test(id)}
export function validRelationId(id:string){return typeof id==='string'&&id.length>0&&id.length<=256&&id.trim()===id&&!/[\/\x00-\x1f\x7f]/.test(id)}
const bounded=(s:string,max:number,min=0)=>{const v=s.trim().replace(/\s+/g,' ');if(v.length<min||v.length>max)throw Error('Confira os campos do local.');return v;};
export function normalizePlace(input:PlaceFields):PlaceFields{
 const fields={name:bounded(input.name,100,2),street:bounded(input.street,120,3),number:bounded(input.number,16,1),neighborhood:bounded(input.neighborhood,100,2),city:bounded(input.city,80,2),uf:input.uf.trim().toUpperCase(),postal_code:input.postal_code.replace(/\D/g,''),maps_link:input.maps_link.trim(),access_reference:input.access_reference.trim()};
 if(!/^\d{1,6}[a-zA-Z]?$/.test(fields.number)||!UFS.has(fields.uf)||!/[a-zà-ÿ]/i.test(fields.street)||!/[a-zà-ÿ]/i.test(fields.city)||!/[a-zà-ÿ]/i.test(fields.neighborhood))throw Error('Informe rua, número, bairro, cidade e UF completos.');
 if(fields.postal_code&&fields.postal_code.length!==8)throw Error('Confira o CEP.');
 if(fields.maps_link.length>1500||(fields.maps_link&&!trustedMapsLink(fields.maps_link)))throw Error('Informe um link de navegação reconhecido.');
 if(fields.access_reference.length>600)throw Error('Referência de acesso muito longa.');
 return fields;
}
export const placePhysicalKey=(p:PlaceFields)=>JSON.stringify([placeSearchKey(p.uf),placeSearchKey(p.city),streetKey(p.street),p.number.toLowerCase(),(neighborhoodKey(p.neighborhood,p.city)||placeSearchKey(p.neighborhood))]);
async function digest(parts:unknown):Promise<string>{const bytes=new TextEncoder().encode(JSON.stringify(parts));const hash=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');}
export async function placeDocumentId(fields:PlaceFields){return 'place-'+await digest(placePhysicalKey(normalizePlace(fields)));}
export async function destinationDocumentId(customerId:string,addressId:string){if(!validRelationId(customerId)||!validRelationId(addressId))throw Error('Destino sem identidade válida.');return 'destination-'+await digest([customerId,addressId]);}
export async function orderDocumentId(deliveryId:string){if(!validRelationId(deliveryId))throw Error('Pedido sem identidade válida.');return 'order-'+await digest(deliveryId);}
export async function placeUnit(placeId:string,input:PlaceUnitFields):Promise<PlaceUnit>{
 if(!validPlaceId(placeId)||!['apartamento','casa','sala','outro'].includes(input.kind))throw Error('Unidade inválida.');
 const tower=bounded(input.tower,80),number=bounded(input.number,40,1);
 if(!placeSearchKey(number))throw Error('Identifique a unidade.');
 return {kind:input.kind,tower,number,id:'unit-'+await digest([placeId,input.kind,exactText(tower),exactText(number)])};
}
export const unitLabel=(u:PlaceUnit|undefined)=>u?[u.tower,({apartamento:'Apartamento',casa:'Casa',sala:'Sala',outro:'Unidade'}[u.kind])+' '+u.number].filter(Boolean).join(' · '):'Unidade não informada';
export function placeAddress(p:PlaceFields){return [p.street+', '+p.number,p.neighborhood,p.city+' - '+p.uf,p.postal_code].filter(Boolean).join(' · ');}
/** Preserve raw destination IDs. Never turn a synthesized display ID into a relation. */
export function rawPlaceAddresses(c:Customer):CustomerAddress[]{
 if(c.merged_into)return [];
 const stored=(c.addresses||[]).filter(a=>a.address?.trim());
 const source=stored.length?stored:c.address?.trim()?[{id:'legacy-address',address:c.address,neighborhood:c.neighborhood,maps_link:c.maps_link,primary:true}]:[];
 return source.filter(a=>validRelationId(a.id)&&source.filter(b=>b.id===a.id).length===1);
}
export function confirmedPlaceAddress(c:Customer|undefined,addressId:string,snapshot:string):CustomerAddress{
 if(!c||c.merged_into)throw Error('Cliente não está ativo. Atualize a ficha.');
 const address=rawPlaceAddresses(c).find(a=>a.id===addressId);
 if(!address||exactText(address.address)!==exactText(snapshot))throw Error('Destino alterado ou ambíguo. Reabra o cadastro do cliente.');
 return address;
}
/** Text only checks compatibility of the explicitly selected relation. It never creates a place/customer link. */
export function assertPlaceAddressCompatible(place:CustomerPlace,address:CustomerAddress){
 const street=streetKey(place.street);
 const tokens=placeSearchKey(address.address).replace(/\br\b/g,'rua').replace(/\bav\b/g,'avenida').replace(/\btrav\b/g,'travessa').split(' ');
 const target=street.split(' ');
 let matched=false;
 for(let i=0;i<=tokens.length-target.length;i++){
  if(!target.every((part,j)=>tokens[i+j]===part))continue;
  let n=i+target.length;
  if(['n','no','numero','num'].includes(tokens[n]||''))n++;
  if(tokens[n]===place.number.toLowerCase())matched=true;
 }
 if(!matched)throw Error('Rua e número do destino não correspondem ao local. Revise o endereço antes de vincular.');
}
export const currentPlaceBinding=(link:PlaceDestinationLink,customer?:Customer)=>{
 try{return !!customer&&customer.id===link.customer_id&&!!confirmedPlaceAddress(customer,link.address_id,link.address_snapshot);}catch{return false;}
};
export function eligiblePlaceOrder(delivery:Delivery|undefined,link:PlaceDestinationLink):boolean{
 return Boolean(delivery&&delivery.id&&delivery.customer_id===link.customer_id&&!delivery.operational_dismissed_at&&!isCancelledSiteDelivery(delivery)&&!delivery.developer_test&&!delivery.exclude_from_reports&&!delivery.exclude_customer_metrics&&delivery.owner_order_context!=='owner_test'&&delivery.owner_order_context!=='owner_provisional'&&['delivery','external_delivery'].includes(getFulfillmentMode(delivery))&&delivery.address_string?.trim()&&exactText(delivery.address_string)===exactText(link.address_snapshot));
}
/** Orders already confirmed retain their independent snapshot even if the current address is moved. */
export function placeDetailProjection(details:PlaceDetails,customers:Customer[],deliveries:Delivery[]){
 const byCustomer=new Map(customers.map(c=>[c.id,c])),byOrder=new Map(deliveries.map(d=>[d.id,d]));
 const rows=details.destinations.map(link=>({link,customer:byCustomer.get(link.customer_id),current:currentPlaceBinding(link,byCustomer.get(link.customer_id))}));
 const current=rows.filter(r=>r.current);
 const orders=[...new Map(details.orders.map(o=>[o.delivery_id,o])).values()];
 const orderCounts=new Map<string,number>();
 for(const order of orders){const key=JSON.stringify([order.customer_id,order.address_id,order.unit_id]);orderCounts.set(key,(orderCounts.get(key)||0)+1);}
 return {rows,current,customerCount:new Set(current.map(r=>r.link.customer_id)).size,unitCount:details.place.units.length,orderCount:orders.length,orderCounts,orders:orders.map(link=>({link,delivery:byOrder.get(link.delivery_id)}))};
}
