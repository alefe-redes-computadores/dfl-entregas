'use client';
import {Suspense,useEffect,useMemo,useRef,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {Building2,CheckCircle2,ChevronRight,Edit3,Info,Link2,MapPin,Plus,RefreshCw,UserRound} from 'lucide-react';
import {PageHeader} from '@/components/layout/PageHeader';
import {FilterSheet} from '@/components/ui/FilterSheet';
import {CustomerAutocomplete} from '@/components/deliveries/CustomerAutocomplete';
import {RegisteredPlaces} from '@/components/customers/RegisteredPlaces';
import {useAppStore} from '@/store/useAppStore';
import {ownerPlaceRepository} from '@/lib/customer-places-client';
import {EMPTY_PLACE,EMPTY_UNIT,normalizePlace,placeAddress,rawPlaceAddresses,unitLabel,eligiblePlaceOrder,placeDetailProjection,validPlaceId,type PlaceFields,type PlaceUnitFields,type CustomerPlace,type PlaceDetails,type PlaceDestinationLink} from '@/lib/customer-places';
import {withCurrentOperationalReturnTo,operationalBackTarget} from '@/lib/native/navigation';
import {locationEvidence} from '@/lib/location-evidence';
import {toast} from '@/lib/operational-toast';
import {useEntityFormSession} from '@/components/navigation/useEntityFormSession';
import {isSuperadminUid} from '@/lib/access/roles';
import type {Customer,Delivery} from '@/types';

const errorText=(e:unknown)=>e instanceof Error&&!('code' in e)&&!/(firebase|firestore|network|crypto|undefined|null|permission|TypeError)/i.test(e.message)?e.message:'Não foi possível confirmar a operação. Confira a conexão e tente novamente.';
const currentOwner=(uid:string)=>useAppStore.getState().user?.uid===uid;
function PlaceFieldsEditor({value,onChange,editing=false}:{value:PlaceFields;onChange:(v:PlaceFields)=>void;editing?:boolean}){
 const field=(key:keyof PlaceFields,label:string,max:number,disabled=false)=> <label className="block min-w-0 text-xs font-semibold text-zinc-300">{label}<input value={value[key]} onChange={e=>onChange({...value,[key]:e.target.value})} maxLength={max} disabled={disabled} className="mt-1 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-100 disabled:opacity-60"/></label>;
 return <div className="space-y-3">{field('name','Nome do local',100)}
  {field('street','Rua ou avenida',120,editing)}
  <div className="grid grid-cols-[1fr_2fr] gap-2">{field('number','Número',16,editing)}{field('neighborhood','Bairro',100,editing)}</div>
  <div className="grid grid-cols-[1fr_72px] gap-2">{field('city','Cidade',80,editing)}{field('uf','UF',2,editing)}</div>
  {field('postal_code','CEP (opcional)',9,editing)}
  {field('maps_link','Link de navegação (opcional)',1500)}
  <label className="block text-xs font-semibold text-zinc-300">Referências compartilhadas de acesso<textarea value={value.access_reference} onChange={e=>onChange({...value,access_reference:e.target.value})} maxLength={600} rows={3} placeholder="Portaria, entrada, instruções gerais do local" className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-100"/></label>
  {editing&&<p className="text-[11px] text-zinc-400">Renomear ou revisar as referências não altera o endereço físico, as unidades ou os pedidos já registrados.</p>}
 </div>;
}
function NewPlace({uid,customerId,addressId}:{uid:string;customerId:string;addressId:string}){
 const router=useRouter(),customer=useAppStore(s=>s.customers.find(c=>c.id===customerId));
 const selected=customer?rawPlaceAddresses(customer).find(a=>a.id===addressId):undefined;
 const [value,setValue]=useState<PlaceFields>(EMPTY_PLACE),[ack,setAck]=useState(false),[busy,setBusy]=useState(false);
 const session=useEntityFormSession({fallback:'/clientes/local',busy,label:'Local não salvo',record:uid,values:value});
 const save=async()=>{
  if(!ack||!session.tryBegin())return;setBusy(true);
  try{
   const result=await ownerPlaceRepository(uid).create(normalizePlace(value));if(!currentOwner(uid))return;
   toast.success(result.existing?'Local existente localizado.':'Local cadastrado.',{description:result.existing?'Confira o cadastro existente antes de vincular.':'Vincule clientes e unidades na ficha.'});
   const p=new URLSearchParams({id:result.place.id});
   if(customerId&&addressId){p.set('customer',customerId);p.set('addressId',addressId);}
   const back=operationalBackTarget(window.location.pathname,window.location.search);
   if(back)p.set('returnTo',back);
   router.replace('/clientes/local?'+p.toString());
  }catch(e){if(currentOwner(uid))toast.error(errorText(e));}
  finally{session.end();setBusy(false);}
 };
 return <div className="dfl-page space-y-3"><PageHeader title="Cadastrar local" to="/clientes/local" tone="violet"/>{session.guard.dialog}
  {selected&&<section className="rounded-xl border border-sky-500/20 p-3 text-xs text-zinc-300"><p className="font-bold text-sky-200">Destino a relacionar após o cadastro</p><p className="mt-1 break-words">{customer?.name} · {selected.address}</p></section>}
  <PlaceFieldsEditor value={value} onChange={v=>{setValue(v);setAck(false);}}/>
  <label className="flex items-start gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)} className="h-5 w-5 shrink-0 accent-sky-500"/>Conferi o endereço físico completo. Não estou criando outro local apenas por um nome diferente.</label>
  <button type="button" disabled={!ack||busy} onClick={()=>void save()} className="min-h-12 w-full rounded-xl bg-emerald-500 text-sm font-black text-zinc-950 disabled:opacity-40">{busy?'Confirmando…':'Salvar local'}</button>
 </div>;
}
function LinkDestination({uid,place,customers,initialCustomer,initialAddress,onClose,onSaved}:{uid:string;place:CustomerPlace;customers:Customer[];initialCustomer:string;initialAddress:string;onClose:()=>void;onSaved:()=>void}){
 const [name,setName]=useState(customers.find(c=>c.id===initialCustomer)?.name||''),[customerId,setCustomerId]=useState(initialCustomer),[addressId,setAddressId]=useState(initialAddress);
 const [choice,setChoice]=useState(''),[unit,setUnit]=useState<PlaceUnitFields>(EMPTY_UNIT),[ack,setAck]=useState(false),[move,setMove]=useState(false),[busy,setBusy]=useState(false);
 const [remote,setRemote]=useState<{key:string;link:PlaceDestinationLink|null;error:boolean}|null>(null);
 const lock=useRef(false);
 const customer=customers.find(c=>c.id===customerId&&!c.merged_into),addresses=customer?rawPlaceAddresses(customer):[],address=addresses.find(a=>a.id===addressId);
 const key=JSON.stringify([uid,customerId,addressId,address?.address]);
 useEffect(()=>{
  setAck(false);setMove(false);setRemote(null);
  if(!customerId||!addressId||!address)return;
  let alive=true;
  ownerPlaceRepository(uid).binding(customerId,addressId).then(link=>{if(alive)setRemote({key,link,error:false});}).catch(()=>{if(alive)setRemote({key,link:null,error:true});});
  return ()=>{alive=false;};
 },[key,uid,customerId,addressId,Boolean(address)]);
 const observed=remote?.key===key?remote:null;
 const existing=observed?.link;
 const existingUnit=place.units.find(u=>u.id===choice);
 const chosenUnit=choice==='new'?unit:existingUnit||null;
 const validChoice=choice==='none'||choice==='new'&&!!unit.number.trim()||!!existingUnit;
 const revision=JSON.stringify([key,choice,chosenUnit,existing?.updated_at,place.updated_at]);
 const [checkedRevision,setCheckedRevision]=useState('');
 const ready=Boolean(customer&&address&&observed&&!observed.error&&validChoice&&ack&&checkedRevision===revision&&(!existing||move));
 const save=async()=>{
  if(!ready||!customer||!address||!observed||lock.current)return;
  lock.current=true;setBusy(true);
  try{
   await ownerPlaceRepository(uid).bind({placeId:place.id,customerId:customer.id,addressId:address.id,addressSnapshot:address.address,unit:chosenUnit,expectedBinding:observed.link?.updated_at??null,confirmMove:move});
   if(!currentOwner(uid))return;toast.success('Destino vinculado ao local.');onSaved();
  }catch(e){if(currentOwner(uid))toast.error(errorText(e));}
  finally{lock.current=false;setBusy(false);}
 };
 return <FilterSheet title="Vincular cliente e unidade" headerIcon={<Link2 size={20}/>} closeLabel="Voltar ao local" onClose={()=>{if(!lock.current)onClose();}}>
  <p className="rounded-xl border border-sky-500/20 p-3 text-xs font-bold text-sky-200">{place.name} · {placeAddress(place)}</p>
  <CustomerAutocomplete allowNew={false} value={name} onChange={v=>{setName(v);setCustomerId('');setAddressId('');}} customers={customers} onSelect={c=>{setName(c.name);setCustomerId(c.id);setAddressId('');}}/>
  {customer&&<section className="space-y-2"><p className="text-xs font-bold">Destino já cadastrado de {customer.name}</p>{addresses.map(a=><button key={a.id} type="button" aria-pressed={addressId===a.id} onClick={()=>setAddressId(a.id)} className={'min-h-11 w-full rounded-xl border p-3 text-left text-xs '+(addressId===a.id?'border-sky-400/50 bg-sky-500/10 text-sky-100':'border-zinc-800 text-zinc-300')}><span className="block break-words">{a.address}</span>{a.reference&&<small className="mt-1 block text-zinc-400">{a.reference}</small>}</button>)}{!addresses.length&&<p className="text-xs text-amber-200">Nenhum destino com ID inequívoco. Revise o cadastro do cliente.</p>}</section>}
  {address&&<section className="space-y-2"><h3 className="text-xs font-black">Unidade física</h3>{place.units.map(u=><button key={u.id} type="button" aria-pressed={choice===u.id} onClick={()=>{setChoice(u.id);setAck(false);}} className={'min-h-11 w-full rounded-xl border p-2 text-left text-xs '+(choice===u.id?'border-sky-400 text-sky-200':'border-zinc-800 text-zinc-300')}>{unitLabel(u)}</button>)}
   <div className="grid grid-cols-2 gap-2">{[['none','Não informada'],['new','Outra unidade']].map(([id,label])=><button key={id} type="button" aria-pressed={choice===id} onClick={()=>{setChoice(id);setAck(false);}} className={'min-h-11 rounded-xl border text-xs font-bold '+(choice===id?'border-sky-400 text-sky-200':'border-zinc-800 text-zinc-300')}>{label}</button>)}</div>
   {choice==='new'&&<div className="space-y-2 rounded-xl border border-zinc-800 p-3"><div className="grid grid-cols-2 gap-1">{(['apartamento','casa','sala','outro'] as const).map(kind=><button key={kind} type="button" aria-pressed={unit.kind===kind} onClick={()=>{setUnit(v=>({...v,kind}));setAck(false);}} className={'min-h-10 rounded-lg border text-xs capitalize '+(unit.kind===kind?'border-sky-400 text-sky-200':'border-zinc-800 text-zinc-400')}>{kind}</button>)}</div><label className="block text-xs text-zinc-300">Torre ou bloco (quando houver)<input value={unit.tower} onChange={e=>{setUnit(v=>({...v,tower:e.target.value}));setAck(false);}} maxLength={80} className="mt-1 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3"/></label><label className="block text-xs text-zinc-300">Número ou identificação da unidade<input value={unit.number} onChange={e=>{setUnit(v=>({...v,number:e.target.value}));setAck(false);}} maxLength={40} className="mt-1 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3"/></label></div>}
  </section>}
  {address&&(!observed?<p role="status" className="text-xs text-zinc-400">Consultando vínculo anterior…</p>:observed.error?<p role="alert" className="text-xs text-amber-200">Vínculo anterior não confirmado. Feche e abra novamente.</p>:existing&&<label className="flex items-start gap-2 rounded-xl border border-amber-500/30 p-3 text-xs text-amber-200"><input type="checkbox" checked={move} onChange={e=>{setMove(e.target.checked);setAck(false);}} className="h-5 w-5 shrink-0 accent-amber-500"/>O destino já possui vínculo {existing.place_id===place.id?'neste local':'em outro local'}. Confirmo manter ou corrigir a associação atual, sem reescrever pedidos anteriores.</label>)}
  <label className="flex items-start gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300"><input type="checkbox" disabled={busy||!address||!validChoice} checked={ack&&checkedRevision===revision} onChange={e=>{setAck(e.target.checked);setCheckedRevision(e.target.checked?revision:'');}} className="h-5 w-5 shrink-0 accent-sky-500"/>Conferi que este endereço e esta unidade pertencem ao local. Não estou unificando pessoas.</label>
  <button type="button" disabled={!ready||busy} onClick={()=>void save()} className="min-h-12 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">{busy?'Confirmando…':'Confirmar vínculo'}</button>
 </FilterSheet>;
}
function LinkOrders({uid,details,customers,deliveries,onClose,onSaved}:{uid:string;details:PlaceDetails;customers:Customer[];deliveries:Delivery[];onClose:()=>void;onSaved:()=>void}){
 const candidates=useMemo(()=>{
  const linked=new Set(details.orders.map(o=>o.delivery_id));
  const current=placeDetailProjection(details,customers,deliveries).current;
  const byCustomer=new Map<string,PlaceDestinationLink[]>();
  for(const row of current){const bucket=byCustomer.get(row.link.customer_id)||[];bucket.push(row.link);byCustomer.set(row.link.customer_id,bucket);}
  return deliveries.flatMap(d=>{
   if(linked.has(d.id))return [];
   const matched=(byCustomer.get(d.customer_id)||[]).filter(link=>eligiblePlaceOrder(d,link));
   return matched.length===1?[{delivery:d,binding:matched[0]}]:[];
  });
 },[details,customers,deliveries]);
 const [selection,setSelection]=useState(''),[busy,setBusy]=useState(false),[limit,setLimit]=useState(20);
 const lock=useRef(false);
 const chosen=candidates.find(c=>c.delivery.id===selection);
 const save=async()=>{
  if(!chosen||lock.current)return;lock.current=true;setBusy(true);
  try{await ownerPlaceRepository(uid).linkOrder(details.place.id,chosen.binding.id,chosen.delivery.id);if(!currentOwner(uid))return;toast.success('Pedido vinculado. Histórico original preservado.');onSaved();}
  catch(e){if(currentOwner(uid))toast.error(errorText(e));}finally{lock.current=false;setBusy(false);}
 };
 return <FilterSheet title="Vincular pedido ao local" closeLabel="Voltar ao local" headerIcon={<Link2 size={20}/>} onClose={()=>{if(!lock.current)onClose();}}>
  <p className="text-xs text-zinc-400">Sugestões usam o ID do cliente e o endereço integral do pedido. Nenhuma sugestão é vinculada automaticamente.</p>
  {candidates.slice(0,limit).map(({delivery:d,binding:b})=><button key={d.id} type="button" aria-pressed={selection===d.id} onClick={()=>setSelection(d.id)} className={'min-h-14 w-full rounded-xl border p-3 text-left text-xs '+(selection===d.id?'border-sky-400 bg-sky-500/10 text-sky-100':'border-zinc-800 text-zinc-300')}><strong className="block">{d.order_id?'Pedido #'+d.order_id:'Pedido registrado'} · {customers.find(c=>c.id===b.customer_id)?.name||'Cliente vinculado'}</strong><span className="mt-1 block break-words">{d.address_string} · {unitLabel(details.place.units.find(u=>u.id===b.unit_id))}</span></button>)}
  {!candidates.length&&<p className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">Nenhum pedido ainda não vinculado com evidência concordante neste recorte carregado.</p>}
  {candidates.length>limit&&<button type="button" onClick={()=>setLimit(v=>v+20)} className="min-h-11 w-full rounded-xl border border-zinc-800 text-xs font-bold">Mostrar mais pedidos</button>}
  <button type="button" disabled={!chosen||busy} onClick={()=>void save()} className="min-h-12 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">{busy?'Confirmando…':'Confirmar vínculo do pedido selecionado'}</button>
 </FilterSheet>;
}
function PlaceRecord({uid,id,customerId,addressId}:{uid:string;id:string;customerId:string;addressId:string}){
 const router=useRouter(),customers=useAppStore(s=>s.customers),deliveries=useAppStore(s=>s.deliveries);
 const [details,setDetails]=useState<PlaceDetails|null>(null),[failed,setFailed]=useState(false),[loading,setLoading]=useState(true),[attempt,setAttempt]=useState(0);
 const [linking,setLinking]=useState(Boolean(customerId&&addressId)),[ordersOpen,setOrdersOpen]=useState(false),[editing,setEditing]=useState(false),[editDraft,setEditDraft]=useState<PlaceFields>(EMPTY_PLACE),[editRevision,setEditRevision]=useState(''),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 const reload=()=>setAttempt(v=>v+1);
 useEffect(()=>{let alive=true;setLoading(true);setFailed(false);ownerPlaceRepository(uid).details(id).then(d=>{if(alive&&currentOwner(uid))setDetails(d);}).catch(()=>{if(alive)setFailed(true);}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;};},[id,uid,attempt]);
 const projection=useMemo(()=>details?placeDetailProjection(details,customers,deliveries):null,[details,customers,deliveries]);
 if(!details||!projection)return <div className="dfl-page"><PageHeader title="Detalhes do local" subtitle="Condomínios e residenciais" to="/clientes" tone="violet"/>{failed?<div role="alert" className="rounded-xl border border-amber-500/30 p-4 text-sm text-amber-200">Local indisponível.<button type="button" onClick={reload} className="mt-3 block text-sky-300">Tentar novamente</button></div>:<p role="status" className="p-4 text-xs text-zinc-400">Consultando o local…</p>}</div>;
 const p=details.place,evidence=locationEvidence(p.street+', '+p.number+' - '+p.neighborhood+', '+p.city+' - '+p.uf,p.maps_link);
 const openEdit=()=>{setEditDraft(p);setEditRevision(p.updated_at);setEditing(true);};
 const saveEdit=async()=>{
  if(lock.current||loading||failed)return;lock.current=true;setBusy(true);
  try{await ownerPlaceRepository(uid).revise(p.id,editRevision,editDraft);if(!currentOwner(uid))return;toast.success('Local atualizado.');setEditing(false);reload();}
  catch(e){if(currentOwner(uid))toast.error(errorText(e));}finally{lock.current=false;setBusy(false);}
 };
 const writable=!loading&&!failed;
 const linkedRows=projection.rows;
 return <div className="dfl-page !gap-3" data-dfl-place-record="true">
  <PageHeader title="Detalhes do local" subtitle="Condomínios e residenciais" tone="violet" to="/clientes" action={<button type="button" aria-label="Editar local" disabled={!writable} onClick={openEdit} className="dfl-icon-button text-sky-300 disabled:opacity-40"><Edit3 size={18}/></button>}/>
  {(loading||failed)&&<div role="status" className="rounded-xl border border-amber-500/20 p-3 text-xs text-amber-200">{failed?'Atualização indisponível. Dados da última leitura; ações bloqueadas.':'Atualizando vínculos…'}{failed&&<button type="button" onClick={reload} className="ml-2 text-sky-300">Tentar novamente</button>}</div>}
  <section className="space-y-2 rounded-2xl border border-sky-500/20 bg-sky-500/10 p-4"><Building2 size={26} className="text-sky-300"/><h2 className="break-words font-heading text-xl font-black">{p.name}</h2><p className="break-words text-sm text-zinc-200">{p.street}, {p.number} · {p.neighborhood}</p><p className="text-xs text-zinc-400">{p.city} — {p.uf}{p.postal_code?' · CEP '+p.postal_code:''}</p>{p.maps_link&&evidence.mapsUrl?<a href={evidence.mapsUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-10 items-center gap-2 text-xs font-bold text-sky-300"><MapPin size={16}/>Localização cadastrada · conferir mapa</a>:<p className="text-xs text-zinc-400">Sem localização confirmada no cadastro.</p>}{p.aliases.length>0&&<p className="text-[11px] text-zinc-400">Nomes anteriores: {p.aliases.join(' · ')}</p>}</section>
  <div className="grid grid-cols-3 gap-2">{[[projection.customerCount,'Clientes'],[projection.unitCount,'Unidades'],[projection.orderCount,'Pedidos vinculados']].map(([n,label])=><div key={label} className="rounded-2xl bg-zinc-900/70 p-3 text-center"><p className="text-xl font-black">{n}</p><p className="mt-1 break-words text-[10px] text-zinc-400">{label}</p></div>)}</div>
  <section className="space-y-2 rounded-2xl border border-zinc-800 p-4"><h3 className="flex items-center gap-2 text-sm font-black"><Info size={17} className="text-sky-300"/>Referências de acesso</h3><p className="whitespace-pre-wrap break-words text-xs text-zinc-200">{p.access_reference||'Nenhuma referência compartilhada cadastrada.'}</p><p className="text-[11px] text-zinc-400">Informação compartilhada do local, não do cadastro de uma pessoa.</p></section>
  <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-black">Clientes neste local</h2><button type="button" disabled={!writable} onClick={()=>setLinking(true)} className="flex min-h-11 items-center gap-1 rounded-xl border border-sky-500/25 px-3 text-xs font-bold text-sky-300 disabled:opacity-40"><Plus size={15}/>Vincular</button></div>
  <div className="space-y-2" aria-label="Vínculos de clientes e unidades">{linkedRows.map(({link,customer,current})=><article key={link.id} className="space-y-1 rounded-2xl border border-zinc-800 bg-zinc-900/55 p-3"><p className="text-xs text-zinc-400">{unitLabel(p.units.find(u=>u.id===link.unit_id))}</p>{customer?<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/clientes/details?id='+encodeURIComponent(customer.id)+'&addressId='+encodeURIComponent(link.address_id),true))} className="flex min-h-11 w-full items-center gap-2 text-left text-sm font-bold"><UserRound size={18} className="shrink-0 text-violet-300"/><span className="min-w-0 flex-1 break-words">{customer.name}</span><ChevronRight size={16}/></button>:<p className="text-xs text-zinc-400">Cadastro não disponível no recorte atual</p>}<p className="break-words text-[11px] text-zinc-400">{link.address_snapshot}</p><p className="text-[11px] text-zinc-400">{projection.orderCounts.get(JSON.stringify([link.customer_id,link.address_id,link.unit_id]))||0} {(projection.orderCounts.get(JSON.stringify([link.customer_id,link.address_id,link.unit_id]))||0)===1?'pedido vinculado':'pedidos vinculados'} nesta unidade</p>{!current&&<p className="text-xs text-amber-200">Destino alterado ou cliente não disponível. Vínculo histórico a revisar.</p>}</article>)}
  {!linkedRows.length&&<p className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">Nenhum cliente vinculado. Escolha um cadastro existente e sua unidade.</p>}</div>
  <section className="space-y-2 rounded-2xl border border-zinc-800 p-3"><div className="flex items-center justify-between gap-2"><h2 className="text-sm font-black">Pedidos do local</h2><button type="button" disabled={!writable||!projection.current.length} onClick={()=>setOrdersOpen(true)} className="min-h-11 rounded-xl border border-sky-500/25 px-2 text-xs font-bold text-sky-300 disabled:opacity-40">Vincular pedido</button></div><p className="text-[11px] text-zinc-400">Apenas vínculos confirmados por ID. Pedidos antigos não são atribuídos por semelhança de endereço.</p>{projection.orders.map(({link,delivery})=><div key={link.id} className="rounded-xl border border-zinc-800 p-3"><p className="text-xs font-bold">{delivery?.order_id?'Pedido #'+delivery.order_id:'Registro vinculado'} · {unitLabel(p.units.find(u=>u.id===link.unit_id))}</p><p className="mt-1 break-words text-[11px] text-zinc-400">{link.address_snapshot}</p>{delivery?<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/entregas/details?id='+encodeURIComponent(delivery.id),true))} className="mt-1 min-h-10 text-xs font-bold text-sky-300">Abrir pedido</button>:<p className="text-[11px] text-zinc-400">Pedido não carregado no recorte atual.</p>}</div>)}</section>
  {editing&&<FilterSheet title="Editar local" closeLabel="Voltar ao local" headerIcon={<Edit3 size={20}/>} onClose={()=>{if(!lock.current)setEditing(false);}}><PlaceFieldsEditor value={editDraft} onChange={setEditDraft} editing/><button type="button" disabled={busy||!writable} onClick={()=>void saveEdit()} className="min-h-12 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">{busy?'Confirmando…':'Salvar alterações'}</button></FilterSheet>}
  {linking&&writable&&<LinkDestination uid={uid} place={p} customers={customers.filter(c=>!c.merged_into)} initialCustomer={customerId} initialAddress={addressId} onClose={()=>setLinking(false)} onSaved={()=>{setLinking(false);reload();}}/>}
  {ordersOpen&&writable&&<LinkOrders uid={uid} details={details} customers={customers} deliveries={deliveries} onClose={()=>setOrdersOpen(false)} onSaved={()=>{setOrdersOpen(false);reload();}}/>}
 </div>;
}
function Content(){
 const uid=useAppStore(s=>s.user?.uid),params=useSearchParams(),id=params.get('id'),customerId=params.get('customer')||'',addressId=params.get('addressId')||'',create=params.get('create')==='1';
 const [query,setQuery]=useState('');
 if(!uid||!isSuperadminUid(uid))return <PageHeader title="Locais indisponíveis" to="/clientes"/>;
 if(id)return validPlaceId(id)?<PlaceRecord key={uid+':'+id} uid={uid} id={id} customerId={customerId} addressId={addressId}/>:<PageHeader title="Local inválido" to="/clientes"/>;
 if(create)return <NewPlace key={uid+':'+customerId+':'+addressId} uid={uid} customerId={customerId} addressId={addressId}/>;
 return <div className="dfl-page"><PageHeader title="Locais" subtitle="Selecione o local físico" tone="violet" to="/clientes"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nome, endereço ou nome anterior" className="dfl-search"/><RegisteredPlaces query={query} customerId={customerId} addressId={addressId}/></div>;
}
export default function Page(){return <Suspense fallback={<p className="p-4 text-xs text-zinc-400">Carregando local…</p>}><Content/></Suspense>;}
