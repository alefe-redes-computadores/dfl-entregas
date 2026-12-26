'use client';
import {useDeferredValue,useEffect,useMemo,useRef,useState} from 'react';
import {MapPin,Phone,User,ChevronRight,UserPlus,Search,Building2} from 'lucide-react';
import type {Customer,CustomerAddress,Delivery} from '@/types';
import {customerPhones,customerAddresses,customerPhoneMatches,customerSearchBlob} from '@/lib/customer-contact-book';
import {normalizeCustomerAddress,normalizeCustomerName,normalizeCustomerPhone,sameCustomerIdentityAddress} from '@/lib/customer-identity';
import {deliveryChannel,type DeliveryChannel} from '@/lib/delivery-presentation';
import {DeliveryOriginBadge} from '@/components/deliveries/DeliveryOriginBadge';
import {temporalTouch} from '@/components/ui/TemporalSelectionSheet';
import {RegisteredPlaces} from '@/components/customers/RegisteredPlaces';
import {ownerPlaceRepository} from '@/lib/customer-places-client';
import {currentPlaceBinding,confirmedPlaceAddress,placeSearchKey,unitLabel,type CustomerPlace,type PlaceDetails} from '@/lib/customer-places';
import {useAppStore} from '@/store/useAppStore';
import {isSuperadminUid} from '@/lib/access/roles';
import {isCancelledSiteDelivery} from '@/lib/integration/site-order';

export type CustomerDestinationChoice={address:CustomerAddress;placeId:string;unitId:string;bindingId:string;unitLabel:string};
interface CustomerAutocompleteProps {
 value:string; onChange:(value:string)=>void; onSelect?:(customer:Customer,typedQuery?:string,destination?:CustomerDestinationChoice)=>void;
 customers:Customer[]; deliveries?:readonly Delivery[]; addressContext?:string; strictMatch?:boolean; linkedCustomerId?:string; allowNew?:boolean; showAddress?:boolean; enablePlaces?:boolean;
}
const EMPTY:readonly Delivery[]=[];
export function useCustomerHistory(deliveries:readonly Delivery[]){
 return useMemo(()=>{
  const map=new Map<string,{count:number;last:number;channels:Set<DeliveryChannel>;references:Set<string>;destinations:Set<string>}>();
  const seen=new Set<string>();
  for(const d of deliveries){
   if(!d.id||seen.has(d.id)||!d.customer_id||d.operational_dismissed_at||isCancelledSiteDelivery(d)||d.exclude_customer_metrics||d.developer_test||d.exclude_from_reports||d.owner_order_context==='owner_test'||d.owner_order_context==='owner_provisional')continue;
   seen.add(d.id);
   let row=map.get(d.customer_id);
   if(!row){row={count:0,last:0,channels:new Set(),references:new Set(),destinations:new Set()};map.set(d.customer_id,row);}
   row.count++;const at=Date.parse(d.created_at||d.createdAt||'');if(Number.isFinite(at))row.last=Math.max(at,row.last);
   const channel=deliveryChannel(d);if(channel!=='unknown')row.channels.add(channel);
   for(const id of [d.order_id,d.ifood_id,d.external_order_id])if(id)row.references.add(String(id).toLowerCase());
   if(d.address_string?.trim())row.destinations.add(d.address_string.trim());
  }return map;
 },[deliveries]);

}
export function IdentifiedCustomer({id,name,deliveries,addressCount=0,onAlter}:{id:string;name:string;deliveries:readonly Delivery[];addressCount?:number;onAlter:()=>void}){
 const row=useCustomerHistory(deliveries).get(id);
 const facts=['Cliente existente',addressCount>0?addressCount+(addressCount===1?' endereço':' endereços'):'',row?row.count+(row.count===1?' pedido vinculado':' pedidos vinculados'):''].filter(Boolean).join(' · ');
 return <div data-identified-customer aria-live="polite" className="flex items-center gap-3">
  <User size={22} className="shrink-0 text-emerald-300" aria-hidden="true"/>
  <div className="min-w-0 flex-1"><strong className="block break-words text-base font-bold text-zinc-50">{name}</strong>
   <div className="flex flex-wrap items-center gap-1 text-xs text-zinc-400">{facts}{row&&[...row.channels].map(channel=><DeliveryOriginBadge key={channel} channel={channel} size="compact"/>)}</div>
  </div>
  <button type="button" className="min-h-11 shrink-0 px-1 text-sm font-bold text-emerald-300" onClick={onAlter}>Alterar</button>
 </div>;
}
export function CustomerAutocomplete({value,onChange,onSelect,customers,deliveries=EMPTY,addressContext,strictMatch=false,linkedCustomerId,allowNew=true,showAddress=true,enablePlaces=false}:CustomerAutocompleteProps){
 const [showSuggestions,setShowSuggestions]=useState(false);
 const [visibleLimit,setVisibleLimit]=useState(6);
 const wrapperRef=useRef<HTMLDivElement>(null);
 const uid=useAppStore(s=>s.user?.uid);
 const [placesOpen,setPlacesOpen]=useState(false),[placeQuery,setPlaceQuery]=useState('');
 const [placeDetails,setPlaceDetails]=useState<PlaceDetails|null>(null),[placeStatus,setPlaceStatus]=useState<'idle'|'loading'|'error'|'ready'>('idle');
 const placeRequest=useRef(0);
 useEffect(()=>{placeRequest.current++;setPlacesOpen(false);setPlaceDetails(null);setPlaceStatus('idle');},[uid]);
 const selectPlace=async(place:CustomerPlace)=>{if(!uid||!isSuperadminUid(uid))return;const request=++placeRequest.current;setPlaceDetails(null);setPlaceStatus('loading');try{const result=await ownerPlaceRepository(uid).details(place.id);if(request===placeRequest.current&&useAppStore.getState().user?.uid===uid){setPlaceDetails(result);setPlaceStatus('ready');}}catch{if(request===placeRequest.current)setPlaceStatus('error');}};
 const closePlaces=()=>{placeRequest.current++;setPlacesOpen(false);setPlaceDetails(null);setPlaceStatus('idle');};
 const hydrated=useAppStore(s=>s.hasHydrated);
  const failed=useAppStore(s=>s.syncError);
  const [newQuery,setNewQuery]=useState('');
  const deferredQuery=useDeferredValue(value);
 useEffect(()=>setVisibleLimit(6),[deferredQuery,uid]);
 const openSuggestions = () => setShowSuggestions(true);
 const closeSuggestions = () => {setNewQuery(value);setShowSuggestions(false);closePlaces();};
 // History is indexed once per local snapshot, not by query and never by name.
 const history=useCustomerHistory(deliveries);
 const suggestions=useMemo(()=>{
  const nameQuery=normalizeCustomerName(deferredQuery),phoneQuery=normalizeCustomerPhone(deferredQuery),addressQuery=normalizeCustomerAddress(deferredQuery);
  if(nameQuery.length<2&&phoneQuery.length<3&&addressQuery.length<2)return [];
  // iFood matching is still conservative where an imported destination exists.
  // Search may display unverified candidates; the operator cannot apply an
  // incompatible imported identity or silently relink an existing order.
  return customers.filter(customer=>!customer.merged_into).map(customer=>{
   const name=normalizeCustomerName(customer.name),data=history.get(customer.id),addresses=customerAddresses(customer);
   const exact=name===nameQuery,partial=name.startsWith(nameQuery)||name.includes(nameQuery);
   const phone=phoneQuery.length>=3&&customerPhoneMatches(customer, deferredQuery);
   const address=showAddress&&addressQuery.length>=4&&[...addresses.map(item=>[item.address,item.label,item.reference,item.neighborhood].filter(Boolean).join(' ')),...(data?.destinations||[])].some(item=>normalizeCustomerAddress(item).includes(addressQuery));
   const reference=nameQuery.length>=3&&[...(data?.references||[])].some(id=>id===deferredQuery.trim().toLowerCase()||id.endsWith(deferredQuery.trim().toLowerCase()));
   const blob=nameQuery.length>=3&&customerSearchBlob(customer).includes(nameQuery);
   const score=(exact?100:partial?60:0)+(phone?80:0)+(address?50:0)+(reference?110:0)+(blob?15:0);
   const addressProof=Boolean(addressContext)&&addresses.some(entry=>sameCustomerIdentityAddress(entry.address,addressContext!));
   const incompatible=Boolean(linkedCustomerId&&customer.id!==linkedCustomerId)||Boolean(strictMatch&&(!exact||!addressProof));
   const reason=reference?'Referência comercial vinculada':phone?'Contato correspondente':address?'Destino correspondente':exact?(addressProof?'Nome e destino correspondentes':'Mesmo nome · identidade a conferir'):partial?'Correspondência parcial do nome':'Dados relacionados';
   return {customer,data,score,reason,incompatible};
  }).filter(item=>item.score>0).sort((a,b)=>Number(a.incompatible)-Number(b.incompatible)||b.score-a.score||a.customer.name.localeCompare(b.customer.name,'pt-BR'));
 },[customers,history,deferredQuery,addressContext,strictMatch,linkedCustomerId,showAddress]);
 useEffect(()=>{const close=(event:MouseEvent)=>{if(wrapperRef.current&&!wrapperRef.current.contains(event.target as Node))setShowSuggestions(false);};document.addEventListener('mousedown',close);return()=>document.removeEventListener('mousedown',close);},[]);
 function handleSelect(customer:Customer){
  if(deferredQuery!==value||customer.merged_into||!customers.some(current=>current.id===customer.id&&!current.merged_into))return;
  const candidate=suggestions.find(item=>item.customer.id===customer.id);
  if(!candidate||candidate.incompatible)return;
  temporalTouch();const typedQuery=value;
  // Existing form handlers retain authority over selected name, destination and ID.
  // Do not replace a typed query before they validate the selection.
  if(onSelect)onSelect(customer,typedQuery);else onChange(customer.name);
  setShowSuggestions(false);closePlaces();
 }
 return <div ref={wrapperRef} className="relative flex flex-col gap-2">
  <label className="text-sm font-semibold text-zinc-400">Nome do Cliente</label>
  <div className="relative"><Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500"/>
   <input data-customer-search aria-label="Buscar cliente" type="text" placeholder="Nome, telefone ou pedido" value={value} onChange={event=>{setNewQuery("");onChange(event.target.value);openSuggestions();}} onFocus={openSuggestions} onKeyDown={event=>{if(event.key==='Escape')setShowSuggestions(false);}} className="h-14 w-full rounded-2xl border border-zinc-800 bg-zinc-900/50 pl-11 pr-4 text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none" autoComplete="off"/>
  </div>
  {strictMatch&&!!value.trim()&&<p role="status" className="text-[10px] text-zinc-500">iFood: vínculo exige nome e destino completos correspondentes.</p>}
  {showSuggestions&&enablePlaces&&!strictMatch&&isSuperadminUid(uid)&&!placesOpen&&<button type="button" onClick={()=>{temporalTouch();setPlaceQuery(value);setPlacesOpen(true);}} className="flex min-h-11 items-center gap-2 rounded-xl border border-sky-500/20 bg-sky-500/[.04] px-3 text-left text-xs font-bold text-sky-300"><Building2 size={17}/>Consultar condomínios, torres e unidades</button>}
  {enablePlaces&&placesOpen&&!strictMatch&&isSuperadminUid(uid)&&<section aria-label="Busca de locais vinculados" className="space-y-2 rounded-2xl border border-sky-500/20 bg-zinc-950 p-3">
   <div className="flex items-center justify-between gap-2"><strong className="text-xs text-sky-200">Destinos cadastrados</strong><button type="button" onClick={closePlaces} className="min-h-11 text-xs font-bold text-zinc-400">Fechar locais</button></div>
   <input value={placeQuery} onChange={event=>setPlaceQuery(event.target.value)} aria-label="Buscar condomínio ou unidade" placeholder="Nome, torre, apartamento" className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-sm"/>
   {!placeDetails&&<RegisteredPlaces query={placeQuery} onSelectPlace={place=>void selectPlace(place)}/>}
   {placeStatus==='loading'&&<p role="status" className="text-xs text-zinc-400">Consultando vínculos do local…</p>}
   {placeStatus==='error'&&<p role="alert" className="text-xs text-amber-300">Não foi possível confirmar os vínculos. Selecione o local novamente.</p>}
   {placeDetails&&<><button type="button" onClick={()=>{placeRequest.current++;setPlaceDetails(null);setPlaceStatus('idle');}} className="min-h-11 text-xs font-bold text-sky-300">Voltar aos locais</button><h3 className="text-sm font-black text-zinc-100">{placeDetails.place.name}</h3>
    {(()=>{const current=placeDetails.destinations.flatMap(link=>{const customer=customers.find(c=>c.id===link.customer_id&&!c.merged_into);if(!customer||!currentPlaceBinding(link,customer))return [];const unit=unitLabel(placeDetails.place.units.find(u=>u.id===link.unit_id));return [{link,customer,unit}];});const term=placeSearchKey(placeQuery);const specific=current.filter(row=>!term||placeSearchKey([row.unit,row.customer.name,row.link.address_snapshot].join(' ')).includes(term));const rows=specific.length?specific:current;return <>{rows.slice(0,30).map(({link,customer,unit})=><button key={link.id} type="button" disabled={Boolean(linkedCustomerId&&linkedCustomerId!==customer.id)} onClick={()=>{if(strictMatch||linkedCustomerId&&linkedCustomerId!==customer.id)return;temporalTouch();const current=customers.find(c=>c.id===link.customer_id&&!c.merged_into);if(!current||!currentPlaceBinding(link,current))return;const address=confirmedPlaceAddress(current,link.address_id,link.address_snapshot);if(onSelect)onSelect(current,value,{address,placeId:link.place_id,unitId:link.unit_id,bindingId:link.id,unitLabel:unit});else onChange(current.name);closePlaces();setShowSuggestions(false);}} className="flex min-h-14 w-full flex-col justify-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-left disabled:opacity-50"><span className="text-[10px] font-bold text-sky-300">{unit}</span><strong className="text-sm text-zinc-100">{customer.name}</strong><small className="text-zinc-400">{link.address_snapshot}</small></button>)}{!rows.length&&<p className="text-xs text-zinc-500">Nenhum cliente com vínculo atual confirmado neste local.</p>}{rows.length>30&&<p className="text-xs text-zinc-500">Refine a unidade para consultar outros clientes.</p>}</>;})()}
   </>}
  </section>}
  {allowNew&&!linkedCustomerId&&value.trim().length>=2&&(!placesOpen||!enablePlaces)&&<div role="status" className="text-xs text-violet-300">
      {failed&&!hydrated?"Consulta indisponível. Confira a conexão.":!hydrated||deferredQuery!==value?'Buscando clientes…':failed&&!suggestions.length?'Consulta incompleta. Confira a conexão antes de cadastrar.':!suggestions.length||newQuery===value?<span className="flex items-center gap-2"><UserPlus size={16}/>Novo cliente · Dados verificados ao salvar</span>:null}
    </div>}
    {showSuggestions&&hydrated&&suggestions.length>0&&newQuery!==value&&(!placesOpen||!enablePlaces||strictMatch)&&deferredQuery === value&&value.trim().length>=2&&<div aria-label="Clientes encontrados" className="divide-y divide-zinc-800">
   <div className="flex items-center justify-between px-2 pb-2 text-[10px] font-bold text-zinc-500"><span>Clientes encontrados</span><span>{suggestions.length} {suggestions.length===1?'resultado':'resultados'}</span></div>
   <div className="max-h-[min(54dvh,420px)] space-y-1.5 overflow-y-auto overscroll-contain">
   {suggestions.slice(0,visibleLimit).map(({customer,data,reason,incompatible})=>{
    const phones=customerPhones(customer),addresses=customerAddresses(customer);
    const phone=phones.find(item=>normalizeCustomerPhone(value).length>=3&&normalizeCustomerPhone(item.number).includes(normalizeCustomerPhone(value)))||phones[0];
    const dest=addresses.find(item=>normalizeCustomerAddress(value).length>=4&&normalizeCustomerAddress([item.address,item.reference,item.label].filter(Boolean).join(' ')).includes(normalizeCustomerAddress(value)))||addresses[0];
    return <button key={customer.id} type="button" data-customer-result={customer.id} disabled={incompatible} onClick={()=>handleSelect(customer)} className="flex w-full items-center gap-3 border-b border-zinc-800 py-3 text-left disabled:opacity-75 active:bg-zinc-800">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-zinc-800 text-zinc-400"><User size={18}/></span>
      <span className="min-w-0 flex-1 space-y-1"><strong className="block break-words text-sm font-bold text-zinc-100">{customer.name}</strong>
{data&&      <span className="block text-[10px] text-zinc-400">{data.count} {data.count===1?'pedido vinculado':'pedidos vinculados'}{data?.last?' · Último: '+new Date(data.last).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}):''}</span>}
      {!!data?.channels.size&&<span className="flex flex-wrap gap-1">{[...data.channels].map(channel=><DeliveryOriginBadge key={channel} channel={channel} size="compact"/>)}</span>}
      {phone&&<span className="flex items-start gap-1 break-all text-[11px] text-emerald-300"><Phone size={12} className="shrink-0"/>{phone.number}</span>}
{showAddress&&      <span className="flex items-start gap-1 text-[11px] text-zinc-400"><MapPin size={13} className="shrink-0"/><span className="break-words">{dest?.address||[...(data?.destinations||[])][0]||'Sem endereço cadastrado'}{dest?.reference?' · '+dest.reference:''}</span></span>}
{(showAddress&&addresses.length>1||phones.length>1)&&<span className="block text-[11px] text-zinc-400">{[showAddress&&addresses.length>1?addresses.length+' endereços':'',phones.length>1?phones.length+' telefones':''].filter(Boolean).join(' · ')}</span>}
      <span className="block border-t border-zinc-800 pt-1 text-[10px] text-sky-300">{incompatible?'Identidade protegida · confira vínculo e destino':reason}</span></span><ChevronRight size={15} className="shrink-0 text-zinc-500"/>
    </button>;
   })}
   {suggestions.length>visibleLimit&&<button type="button" onClick={()=>setVisibleLimit(limit=>limit+12)} className="flex min-h-11 w-full items-center justify-center rounded-xl border border-sky-500/20 text-xs font-bold text-sky-300">Mostrar mais clientes · {suggestions.length-visibleLimit} restantes</button>}
   </div>
   {allowNew&&!linkedCustomerId&&<button type="button" onClick={closeSuggestions} className="mt-2 flex min-h-11 w-full items-center gap-2 px-1 text-xs font-bold text-violet-300"><UserPlus size={16}/>Continuar como novo cliente</button>}
  </div>}
 </div>;
}
