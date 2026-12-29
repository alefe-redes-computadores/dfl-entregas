// app/clientes/details/page.tsx
'use client';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { customerContextSignals } from '@/lib/operation/ligeiro-signals';
import { buildCustomerIntelligence } from '@/lib/customer-intelligence';
import { readVisualLimit, writeVisualLimit } from '@/lib/operation/visual-session';

import { ProfileAvatar } from '@/components/customers/ProfileAvatar';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { operationalBackTarget, withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { Bike, ChevronLeft, ChevronRight, Clock3, Edit3, Hash, MapPin, MessageCircle, Navigation, PackageOpen, ShoppingBag, Smartphone, Store, UserRound } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { getCustomerStats, getDeliveryCreatedAt, isOperationalCustomer } from '@/lib/customer-analytics';
import { rawPlaceAddresses } from '@/lib/customer-places';
import { customerPhones, customerAddresses, contactEntryLabel } from '@/lib/customer-contact-book';
import { locationEvidence } from '@/lib/location-evidence';
import { explicitBrazilPhone } from '@/lib/phone';
import { deliveryCustomerCharge, deliveryEconomicValue, deliveryIfoodSubsidy } from '@/lib/delivery-finance';
import { CustomerOperationalMemory } from '@/components/intelligence/EntityOperationalMemory';
import { CustomerRelationshipPanel } from '@/components/customers/CustomerRelationshipPanel';
import { CustomerRelationshipHistory } from '@/components/customers/CustomerRelationshipHistory';
import { CustomerHistory360Panel } from '@/components/customers/CustomerHistory360Panel';
import { CustomerReceivables } from '@/components/customers/CustomerReceivables';
import { CustomerReviewPanel } from '@/components/customers/CustomerReviewPanel';
import { firstValidTimestamp, saoPauloDateKey } from '@/lib/reports/time';
import { orderOperationalDate,operationalRouteIndex } from '@/lib/operation/contextual-orders';
import {
  fulfillmentLabel,
  fulfillmentOperationalLabel,
  getFulfillmentMode,
  isDeliveryFulfillment,
} from '@/lib/delivery-mode';

const money=(value:number)=>value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const phoneMask=(value:string)=>{const digits=value.replace(/\D/g,'');return digits.length===11?`(${digits.slice(0,2)}) ${digits.slice(2,7)}-${digits.slice(7)}`:value;};

function CustomerDetailsContent(){
  const router=useRouter();
  const params=useSearchParams();
  const id=params.get('id');
  const addressId=params.get('addressId');
  const backTo=operationalBackTarget('/clientes/details',params.toString()) || '/clientes';
  const customers=useAppStore(state=>state.customers);
  const customer=customers.find(item=>item.id===id);
  const deliveries=useAppStore(state=>state.deliveries);
  const routes=useAppStore(state=>state.routes);
  const motoboys=useAppStore(state=>state.motoboys);
  const routesById=useMemo(()=>new Map(routes.map(route=>[route.id,route])),[routes]);
  const [historyLimit,setHistoryLimit]=useState(8);
  const historyKey=`client-history:${id||'none'}`;
  useEffect(()=>setHistoryLimit(readVisualLimit(historyKey,8)),[historyKey]);
  useEffect(()=>{
    if(!customer||!addressId)return;
    document.getElementById('customer-destination-'+addressId)?.scrollIntoView({block:'center'});
  },[customer?.id,addressId]);
  if(!customer)return <div className="py-20 text-center"><p className="font-bold text-zinc-200">Cliente não encontrado</p><button onClick={()=>router.replace(backTo,{scroll:false})} className="mt-4 text-sm font-bold text-emerald-400">Voltar aos clientes</button></div>;
  const stats=getCustomerStats(customer,deliveries,customers);
  const habit=buildCustomerIntelligence(customer,stats.deliveries);
  const habitSignals=customerContextSignals({customerId:customer.id,orders:habit.verifiedOrders,averageTicket:habit.averageTicket});
  const metricHref=`/entregas?customer=${encodeURIComponent(customer.id)}&allDates=1&customerMetrics=1`;
  const openMetric=()=>router.push(withCurrentOperationalReturnTo(metricHref,true));
  const openAllOrders=()=>router.push(withCurrentOperationalReturnTo(`/entregas?customer=${encodeURIComponent(customer.id)}&allDates=1`,true));
  const lastOrder=firstValidTimestamp(stats.lastOrderAt);
  const openLastOrder=()=>{const order=stats.deliveries[0];if(order){const day=orderOperationalDate(order,operationalRouteIndex(routes));if(day)router.push(withCurrentOperationalReturnTo(`/entregas?customer=${encodeURIComponent(customer.id)}&date=${encodeURIComponent(day)}&customerMetrics=1`,true));}};
  const phones=customerPhones(customer), addresses=customerAddresses(customer);
  const mapsUrl=locationEvidence(customer.address||customer.neighborhood||'',customer.maps_link).mapsUrl;
  return <div className="flex flex-col gap-5">
    <header className="flex items-center gap-3"><button aria-label="Voltar" onClick={()=>router.replace(backTo,{scroll:false})} className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-zinc-400"><ChevronLeft size={21}/></button><div className="min-w-0 flex-1"><p className="text-[11px] font-bold text-violet-300">Ficha do cliente</p><h1 className="truncate font-heading text-xl font-bold text-zinc-50">{customer.name}</h1>{customer.receivable_authority?.allowed===true&&<p data-receivable-authorized className="text-xs text-zinc-400">Recebimento posterior permitido</p>}{isOperationalCustomer(customer)&&<span className="inline-flex rounded-md border border-violet-500/25 bg-violet-500/10 px-2 py-1 text-[11px] font-black text-violet-300">DEV · Interno</span>}</div><button onClick={()=>router.push(withCurrentOperationalReturnTo(`/clientes/editar?id=${encodeURIComponent(customer.id)}`,true))} className="flex h-10 items-center gap-2 px-3 text-xs rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"><Edit3 size={15}/>Editar</button></header>
    <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/45 p-5"><div className="flex items-center gap-3"><ProfileAvatar value={customer.avatar} fallbackTone={(customer.origin||'ifood')==='ifood'?'red':customer.origin==='food99'?'amber':customer.origin==='keeta'?'yellow':'emerald'} size={25} className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl"/><div><p className="flex items-center gap-1.5 text-xs font-bold uppercase text-zinc-500">{customer.origin==='ifood'?<Smartphone size={13}/>:customer.origin==='food99'||customer.origin==='keeta'?<ShoppingBag size={13}/>:<Store size={13}/>}Origem principal: {customer.origin==='ifood'?'iFood':customer.origin==='food99'?'99Food':customer.origin==='keeta'?'Keeta':customer.origin==='loja'?'Loja':'não registrada'}</p>{customer.phone&&<p className="mt-1 font-bold text-zinc-200">{phoneMask(customer.phone)}</p>}</div></div><div className="mt-5 grid grid-cols-2 gap-2 border-t border-zinc-800 pt-4 text-center min-[420px]:grid-cols-4"><Stat value={String(stats.orderCount)} label="Pedidos" onClick={openMetric}/>{(isOperationalCustomer(customer)||customer.exclude_from_analytics===true)&&<><Stat value={money(stats.totalValue)} label="Cobrado" onClick={openMetric}/><Stat value={money(stats.averageTicket)} label="Ticket" onClick={openMetric}/></>}{lastOrder&&<Stat value={lastOrder.toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit"})} label="Último pedido" onClick={openLastOrder}/> }</div>{!isOperationalCustomer(customer)&&habitSignals[0]&&<LigeiroNote domain="clientes" text={habitSignals[0].message} action={habitSignals[0].action} onAction={()=>document.getElementById('historico-de-pedidos')?.scrollIntoView({behavior:'smooth',block:'start'})}/>}</section>
    {!isOperationalCustomer(customer)&&<CustomerReceivables customer={customer} openPreferences={params.get('condicoes')==='1'} deliveries={deliveries} onOpenOrder={order=>router.push(withCurrentOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(order.id)}`,true))}/>}
    <div className="grid grid-cols-2 gap-3"><button disabled={!explicitBrazilPhone(customer.phone)} onClick={()=>window.open(`https://wa.me/55${explicitBrazilPhone(customer.phone)}`,'_blank')} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 font-black text-zinc-950 disabled:opacity-40"><MessageCircle size={18}/>WhatsApp</button><button disabled={!mapsUrl} onClick={()=>{if(mapsUrl)window.open(mapsUrl,'_blank','noopener,noreferrer')}} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-sky-500 font-black text-white disabled:opacity-40"><Navigation size={18}/>Maps</button></div>
    <section className="overflow-hidden rounded-[24px] border border-zinc-800 bg-zinc-900/40">{customer.address&&<Info icon={MapPin} label="Endereço principal" value={customer.address}/>} {customer.neighborhood&&<Info icon={MapPin} label="Bairro" value={customer.neighborhood}/>} {customer.last_confirmation_code&&<Info icon={Hash} label="Último código iFood" value={customer.last_confirmation_code}/>} {customer.observation&&<Info icon={MessageCircle} label="Observações" value={customer.observation}/>}</section>
    <section className="space-y-3 rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-3.5"><h2 className="text-sm font-black text-zinc-100">Contatos e endereços cadastrados</h2><div className="space-y-2">{phones.map(item=><div key={item.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/50 p-3"><MessageCircle size={15} className="shrink-0 text-emerald-400"/><div className="min-w-0 flex-1"><p className="break-all text-xs font-bold text-zinc-200">{phoneMask(item.number)}</p><p className="text-[11px] text-zinc-500">{contactEntryLabel(item,'WhatsApp/Telefone','Outro telefone')}</p></div>{explicitBrazilPhone(item.number)?<a href={`https://wa.me/55${explicitBrazilPhone(item.number)}`} target="_blank" rel="noreferrer" className="shrink-0 text-xs font-bold text-emerald-400">Abrir</a>:<span className="shrink-0 text-xs text-amber-300">Revisar</span>}</div>)}{addresses.map(item=>{const url=locationEvidence(item.address,item.maps_link).mapsUrl;return <div key={item.id} id={'customer-destination-'+item.id} className={'flex items-start gap-3 rounded-xl border bg-zinc-950/50 p-3 '+(addressId===item.id?'border-sky-400/70':'border-zinc-800')}><MapPin size={15} className="mt-0.5 shrink-0 text-sky-400"/><div className="min-w-0 flex-1"><p className="break-words text-xs font-bold text-zinc-200">{item.address}</p><p className="mt-0.5 text-[11px] text-zinc-500">{contactEntryLabel(item,'Endereço')}{item.reference?` · ${item.reference}`:''}</p>{rawPlaceAddresses(customer).some(a=>a.id===item.id&&a.address===item.address)&&<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/clientes/local?customer='+encodeURIComponent(customer.id)+'&addressId='+encodeURIComponent(item.id),true))} className="mt-1 min-h-10 text-left text-[11px] font-bold text-sky-300">Vincular local físico</button>}</div>{url&&<a className="shrink-0 rounded-lg border border-sky-500/20 bg-sky-500/10 px-2.5 py-2 text-[11px] font-black text-sky-300" target="_blank" rel="noopener noreferrer" href={url}>Mapa</a>}</div>})}</div></section>
    <CustomerRelationshipHistory key={customer.id+'|'+(addressId??'')} customer={customer} addressId={addressId}/>
    <CustomerRelationshipPanel deliveries={stats.deliveries} internal={isOperationalCustomer(customer) || customer.exclude_from_analytics===true} onOpenLastOrder={openLastOrder} totals={{total:money(stats.totalValue),average:money(stats.averageTicket),onOpen:openMetric}} onOpenHistory={()=>document.getElementById('historico-operacional')?.scrollIntoView({behavior:'smooth',block:'start'})}/>
    {!isOperationalCustomer(customer)&&<CustomerReviewPanel customer={customer} deliveries={stats.deliveries}/>}
    <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(`/clientes/inteligencia?cliente=${encodeURIComponent(customer.id)}`,true))} className="flex min-h-11 items-center justify-center rounded-xl border border-sky-500/25 bg-sky-500/[.07] px-3 text-xs font-black text-sky-200">Abrir Inteligência deste cliente</button>
    <CustomerOperationalMemory customerId={customer.id}/>
    <div id="historico-operacional" className="scroll-mt-24 empty:hidden"><CustomerHistory360Panel deliveries={stats.deliveries} routes={routes} motoboys={motoboys}/></div>
    <section id="historico-de-pedidos"><div className="mb-3 flex items-end justify-between px-1"><div><h2 className="font-heading text-lg font-bold text-zinc-100">Histórico de pedidos</h2><p className="mt-1 text-[11px] text-zinc-500">Exibição progressiva do cadastro, sem consultar o servidor a cada toque.</p><p className="text-xs text-zinc-500">{stats.orderCount} {stats.orderCount===1?'pedido':'pedidos'} · {stats.completedCount} {stats.completedCount===1?'concluído':'concluídos'} · {stats.pendingCount} {stats.pendingCount===1?'pendente':'pendentes'}</p></div><button type="button" onClick={openAllOrders} className="min-h-10 shrink-0 rounded-xl border border-indigo-500/25 bg-indigo-500/[.08] px-3 text-[11px] font-black text-indigo-300" aria-label={`Ver todos os pedidos de ${customer.name}`}>Ver todos</button></div><div className="flex flex-col gap-2">{stats.deliveries.slice(0,historyLimit).map(delivery=>{const route=routesById.get(delivery.route_id);const mode=getFulfillmentMode(delivery);const logistics=isDeliveryFulfillment(delivery);const ModeIcon=mode==='pickup'||mode==='external_delivery'?ShoppingBag:mode==='counter'?Store:Bike;const operationalContext=logistics?(route?`${route.name} • ${route.motoboy_name}`:'Entrega sem rota vinculada'):fulfillmentOperationalLabel(delivery);return <button key={delivery.id} onClick={() => {
  const createdAt = firstValidTimestamp(getDeliveryCreatedAt(delivery));
  const dateSuffix = createdAt
    ? `&date=${encodeURIComponent(saoPauloDateKey(createdAt))}`
    : '';
  router.push(withCurrentOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(delivery.id)}${dateSuffix}`,true));
}} className="rounded-[20px] border border-zinc-800 bg-zinc-900/45 p-4 text-left"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex min-w-0 items-center gap-2"><p className="truncate font-bold text-zinc-200">{delivery.order_id?`Pedido #${delivery.order_id}`:'Pedido da loja'}</p><span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800/70 px-1.5 py-0.5 text-[11px] font-bold text-zinc-400"><ModeIcon size={9}/>{fulfillmentLabel(delivery)}</span></div><p className={`mt-1 truncate text-xs ${logistics&&!route?'font-bold text-amber-400':'text-zinc-500'}`}>{operationalContext}</p><p className="mt-1 flex items-center gap-1 text-[11px] text-zinc-600"><Clock3 size={11}/>{(() => {
  const createdAt = firstValidTimestamp(getDeliveryCreatedAt(delivery));
  return createdAt
    ? createdAt.toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'America/Sao_Paulo',
      })
    : 'Data não registrada';
})()}</p></div><div className="text-right"><p className="text-sm font-black text-emerald-400">{money(deliveryCustomerCharge(delivery))}</p><span className={`mt-2 inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${delivery.completed?'bg-emerald-500/10 text-emerald-400':'bg-amber-500/10 text-amber-400'}`}>{delivery.completed?'Concluído':'Pendente'}</span><ChevronRight size={15} className="ml-auto mt-2 text-zinc-600"/></div></div></button>})}{stats.deliveries.length>historyLimit&&<button type="button" onClick={()=>{const next=historyLimit+24;setHistoryLimit(next);writeVisualLimit(historyKey,next);}} className="flex min-h-12 w-full items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-black text-zinc-200">Mostrar mais 24 pedidos · {historyLimit} de {stats.deliveries.length}</button>}{stats.deliveries.length===0&&<div className="rounded-3xl border border-dashed border-zinc-800 py-12 text-center"><PackageOpen className="mx-auto text-zinc-700"/><p className="mt-3 text-sm text-zinc-500">Nenhum pedido vinculado.</p></div>}</div></section>
  </div>;
}

function Stat({value,label,onClick}:{value:string;label:string;onClick:()=>void}){return <button type="button" onClick={onClick} className="rounded-xl p-2 text-center hover:bg-zinc-800/60 active:scale-[0.98]"><p className="whitespace-nowrap text-sm font-black tabular-nums text-zinc-100">{value}</p><p className="flex items-center justify-center gap-1 text-[11px] text-sky-300">{label}<ChevronRight size={10}/></p></button>;}
function Info({icon:Icon,label,value}:{icon:typeof MapPin;label:string;value:string}){return <div className="flex gap-3 border-b border-zinc-800/80 p-4 last:border-0"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-800 text-zinc-400"><Icon size={16}/></div><div><p className="text-[11px] font-bold uppercase text-zinc-500">{label}</p><p className="mt-1 text-sm font-semibold text-zinc-200">{value}</p></div></div>;}
export default function CustomerDetailsPage(){return <Suspense fallback={<p className="py-20 text-center text-zinc-500">Carregando cliente...</p>}><CustomerDetailsContent/></Suspense>;}
