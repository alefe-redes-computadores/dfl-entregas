'use client';
import {FieldRequirement} from '@/components/ui/FieldRequirement';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MapPin, Phone, X, Check, ArrowRight, Plus } from 'lucide-react';
import type { Customer, CustomerPhone, CustomerAddress } from '@/types';
import { customerPhones, customerAddresses } from '@/lib/customer-contact-book';
import { formatBrazilPhone } from '@/lib/phone';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';

import type {CustomerDestinationChoice} from '@/components/deliveries/CustomerAutocomplete';
import {confirmedPlaceAddress} from '@/lib/customer-places';
import {initialDeliveryAddressId} from '@/lib/operation/delivery-form-draft';
interface Props { customer:Customer; initialDestination?:CustomerDestinationChoice; onClose:()=>void; onConfirm:(phone:CustomerPhone|undefined,address:CustomerAddress|undefined)=>void; onAddAddress?:(address:string,makePrimary:boolean)=>Promise<CustomerAddress|undefined>; onUseTemporary?:(phone:CustomerPhone|undefined,address:string)=>void; addressRequired?:boolean; }
export function CustomerDestinationSheet({customer,initialDestination,onClose,onConfirm,onAddAddress,onUseTemporary,addressRequired=true}:Props){
  const panelRef = useRef<HTMLElement>(null);
  const phones=customerPhones(customer),catalogAddresses=customerAddresses(customer);
  let selectedPlaceAddress:CustomerAddress|undefined;
  if(initialDestination){try{selectedPlaceAddress=confirmedPlaceAddress(customer,initialDestination.address.id,initialDestination.address.address);}catch{/* stale binding cannot be applied */}}
  const addresses=selectedPlaceAddress?[selectedPlaceAddress,...catalogAddresses.filter(item=>item.id!==selectedPlaceAddress!.id)]:catalogAddresses;
  const [phoneId,setPhoneId]=useState(phones.length>1?'':phones[0]?.id||'');
  const [addressId,setAddressId]=useState(initialDeliveryAddressId(addresses,selectedPlaceAddress?.id));
  const [newAddress,setNewAddress]=useState('');
  const [temporaryAddress,setTemporaryAddress]=useState('');
  const [adding,setAdding]=useState(false);
  const [showAdd,setShowAdd]=useState(false);
  const [query,setQuery]=useState('');
  const fold=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  // O endereço já escolhido nunca some do filtro: a seleção precisa continuar visível.
  const shownAddresses=query.trim()?addresses.filter(item=>item.id===addressId||fold(`${item.label||''} ${item.address} ${item.reference||''}`).includes(fold(query.trim()))):addresses;
  const [makePrimary,setMakePrimary]=useState(false);
  const [addError,setAddError]=useState('');
  const [addedAddress,setAddedAddress]=useState<CustomerAddress>();
  const selectAddress=addedAddress && addressId===addedAddress.id ? addedAddress : addresses.find(item=>item.id===addressId);
  const phoneChoiceRequired=phones.length>1&&!phones.some(item=>item.id===phoneId);
  const addressChoiceRequired=addressRequired&&addresses.length>1&&!((addedAddress&&addedAddress.id===addressId)||addresses.some(item=>item.id===addressId));
  const saveAddress=async()=>{
    if(!onAddAddress||adding||newAddress.trim().length<8)return;
    setAdding(true);setAddError('');
    try{
      const saved=await onAddAddress(newAddress.trim(),makePrimary);
      if(saved){setAddedAddress(saved);setAddressId(saved.id);setShowAdd(false);setNewAddress('');setMakePrimary(false);}
      else setAddError('Endereço não foi salvo. Revise os dados e tente novamente.');
    }catch{setAddError('Não foi possível salvar o endereço. Tente novamente.');}
    finally{setAdding(false);}
  };
  useEffect(() => {
    setPhoneId(phones.length>1?'':phones[0]?.id||'');
    setAddressId(initialDeliveryAddressId(addresses,selectedPlaceAddress?.id));
    setAddedAddress(undefined);setShowAdd(false);setQuery('');
  }, [customer.id,initialDestination?.bindingId]);
  useOperationalDialog(panelRef, () => { if (!adding) onClose(); }, { priority: 310 });
  // Portal: um modal aberto dentro de um card transformado nao pode ficar preso a ele.
  if (typeof document === 'undefined') return null;
  return createPortal(<div className="fixed inset-0 z-[310] flex items-end justify-center overflow-hidden bg-black/75 backdrop-blur-sm" onClick={() => { if (!adding) onClose(); }}>
    <section ref={panelRef} role="dialog" aria-modal="true" aria-label={`Contatos e endereços de ${customer.name}`} onClick={e=>e.stopPropagation()} className="dfl-bottom-sheet safe-bottom max-h-[calc(100dvh-12px)] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[28px] border border-zinc-700 bg-zinc-950 p-4 pb-[max(34px,env(safe-area-inset-bottom))] shadow-2xl">
      <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-zinc-700"/>
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[11px] font-black text-emerald-400">Dados do pedido</p><h2 className="mt-1 truncate text-lg font-black text-zinc-100">{customer.name}</h2><p className="mt-1 text-xs leading-relaxed text-zinc-400">Cliente existente identificado. Escolha os dados deste pedido; o cadastro padrão só muda mediante ação explícita.</p></div><button onClick={onClose} aria-label="Fechar" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-zinc-800 text-zinc-400"><X size={19}/></button></div>
      {initialDestination&&<p role="status" className="mt-3 rounded-xl border border-sky-500/25 bg-sky-500/[.06] p-3 text-xs text-sky-200">{selectedPlaceAddress?(addressId===selectedPlaceAddress.id?'Destino selecionado: '+initialDestination.unitLabel:'Outro endereço selecionado; a unidade anterior não será vinculada.'):'O vínculo deste destino mudou. Feche e consulte o local novamente.'}</p>}
      {(phoneChoiceRequired||addressChoiceRequired)&&<p role="status" className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/[.07] px-3 py-2 text-xs font-bold text-amber-200">{phoneChoiceRequired&&addressChoiceRequired?'Escolha um telefone e um endereço para continuar.':phoneChoiceRequired?'Escolha explicitamente um telefone.':'Escolha explicitamente o endereço desta entrega.'}</p>}
      {phones.length>0&&<div className="mt-5"><h3 className="mb-2 flex items-center gap-2 text-xs font-black text-zinc-300"><Phone size={15} className="text-emerald-400"/>Qual telefone?</h3><div className="space-y-2">{phones.map(item=><button key={item.id} type="button" onClick={()=>setPhoneId(item.id)} aria-pressed={phoneId===item.id} className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3 text-left text-xs ${item.id===phoneId?'border-emerald-400/50 bg-emerald-500/10 text-zinc-100':'border-zinc-800 bg-zinc-900/50 text-zinc-400'}`}><span className="min-w-0 break-all">{formatBrazilPhone(item.number)} <small className="text-zinc-500">{item.primary ? (item.label?.trim().toLowerCase() === 'principal' ? 'Principal' : `${item.label || 'Telefone'} · principal`) : (item.label || '')}</small></span>{phoneId===item.id&&<Check size={15} className="shrink-0 text-emerald-400"/>}</button>)}</div></div>}
      {addressRequired&&addresses.length>0&&<div className="mt-5"><h3 className="mb-2 flex items-center gap-2 text-xs font-black text-zinc-300"><MapPin size={15} className="text-amber-300"/>Qual endereço?</h3>{addresses.length>4&&<input type="search" aria-label="Buscar endereço" placeholder="Buscar endereço" value={query} onChange={e=>setQuery(e.target.value)} className="mb-2 min-h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-100"/>}<div className="space-y-2">{shownAddresses.map(item=><button key={item.id} type="button" onClick={()=>setAddressId(item.id)} aria-pressed={addressId===item.id} className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-xs ${item.id===addressId?'border-amber-400/60 bg-amber-500/10 text-zinc-100':'border-zinc-800 bg-zinc-900/50 text-zinc-400'}`}><span className="min-w-0 flex-1"><strong className="block font-bold">{item.primary ? (item.label?.trim().toLowerCase() === 'principal' ? 'Principal' : `${item.label || 'Endereço'} · principal`) : (item.label?.trim().toLowerCase() === 'principal' ? 'Outro endereço' : (item.label || 'Outro endereço'))}</strong><span className="mt-1 block break-words text-zinc-400">{item.address}</span>{item.reference&&<span className="mt-1 block text-zinc-500">{item.reference}</span>}{item.maps_link&&<span className="mt-1 block text-[11px] text-sky-300">Localização do Maps vinculada</span>}</span><span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${addressId===item.id?'border-amber-400 bg-amber-400 text-zinc-950':'border-zinc-600'}`}>{addressId===item.id&&<Check size={13} strokeWidth={3}/>}</span></button>)}</div></div>}
      {addedAddress&&<p className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">Novo endereço salvo no cadastro: {addedAddress.address}</p>}
      {addressRequired&&onAddAddress && <div className="mt-4 rounded-2xl border border-sky-500/20 bg-sky-500/[.04] p-3">
        <button type="button" onClick={()=>setShowAdd(v=>!v)} aria-expanded={showAdd} className="flex min-h-10 w-full items-center gap-2 text-left text-xs font-black text-sky-300"><Plus size={16}/> Cadastrar novo endereço</button>
        {showAdd&&<div className="mt-2 space-y-2"><label className="block text-[11px] font-semibold text-zinc-300" htmlFor="dfl-extra-address">Novo destino (rua, número, bairro)</label><textarea id="dfl-extra-address" aria-describedby="extra-hint" value={newAddress} onChange={e=>setNewAddress(e.target.value)} rows={2} className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-100" placeholder="Rua, número, bairro, Patos de Minas"/><label className="flex min-h-11 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 text-[11px] text-zinc-300"><input type="checkbox" checked={makePrimary} onChange={e=>setMakePrimary(e.target.checked)} className="h-4 w-4 accent-sky-400"/>Definir este novo endereço como padrão</label><p className="text-[11px] text-zinc-500">{makePrimary ? "O novo endereço será sugerido nos próximos pedidos. Entregas antigas não mudam." : "O endereço padrão atual será preservado. O novo ficará disponível nos próximos pedidos."} Salvar o destino é diferente de concluir a entrega.</p>{addError&&<p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-200">{addError}</p>}<FieldRequirement id="extra-hint" min={8} length={newAddress.trim().length} label="Informe o endereço."/><button type="button" disabled={adding||newAddress.trim().length<8} onClick={()=>void saveAddress()} className="min-h-11 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">{adding?'Salvando...':'Salvar endereço no cliente'}</button></div>}
      </div>}
      <button type="button" aria-label="Usar nesta entrega" disabled={adding || showAdd || phoneChoiceRequired || addressChoiceRequired || Boolean(initialDestination&&!selectedPlaceAddress)} onClick={()=>{if(phoneChoiceRequired||addressChoiceRequired||initialDestination&&!selectedPlaceAddress)return;onConfirm(phones.find(item=>item.id===phoneId),selectAddress);}} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-black text-zinc-950">{addressRequired?'Confirmar endereço':'Utilizar cliente'} <ArrowRight size={17}/></button>
      {addressRequired&&onUseTemporary&&<details className="mt-3 rounded-2xl border border-zinc-800 px-3">
        <summary className="flex min-h-11 cursor-pointer items-center text-xs font-bold text-violet-300">Outro destino, só neste pedido</summary>
        <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">Use quando o cliente pedir entrega em outro local sem cadastrá-lo como endereço permanente. O pedido manterá seu destino próprio.</p>
        <label className="mt-3 block text-[11px] font-semibold text-zinc-300" htmlFor="dfl-temporary-destination">Rua, número e bairro do destino temporário</label>
        <textarea id="dfl-temporary-destination" aria-describedby="temporary-hint" rows={2} value={temporaryAddress} onChange={event=>setTemporaryAddress(event.target.value)} placeholder="Rua, número, bairro" className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-100"/>
        <FieldRequirement id="temporary-hint" min={8} length={temporaryAddress.trim().length} label="Informe o destino."/><button type="button" disabled={adding||temporaryAddress.trim().length<8||phoneChoiceRequired} onClick={()=>onUseTemporary?.(phones.find(item=>item.id===phoneId),temporaryAddress.trim())} className="mt-2 min-h-12 w-full rounded-xl border border-violet-400/40 bg-violet-500/15 px-3 text-xs font-black text-violet-100 disabled:opacity-40">Usar só nesta entrega · não salvar no cliente</button><span className="block h-3"/>
      </details>}
    </section>
  </div>, document.body);
}
