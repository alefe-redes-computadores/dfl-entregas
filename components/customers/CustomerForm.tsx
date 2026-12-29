'use client';
import {FieldRequirement} from '@/components/ui/FieldRequirement';
import { useEntityFormSession } from '@/components/navigation/useEntityFormSession';
import { ProfileAvatarPicker } from '@/components/customers/ProfileAvatar';

import { useState } from 'react';
import { MapPin, MessageSquare, Plus, ShoppingBag, Smartphone, Store, Trash2, UserRound, ShieldCheck } from 'lucide-react';
import { formatBrazilPhone, explicitBrazilPhone } from '@/lib/phone';
import { AddressAutocomplete } from '@/components/deliveries/AddressAutocomplete';
import { AddressParts } from '@/components/deliveries/AddressParts';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { customerPhones, customerAddresses, customerContactPayload } from '@/lib/customer-contact-book';
import { verifiedInternalCustomer } from '@/lib/internal-owner-identity';
import type { Customer, CustomerPhone, CustomerAddress, OrderOrigin } from '@/types';

export interface CustomerFormValue {
  name: string; origin: OrderOrigin; phone?: string; phones?: CustomerPhone[]; avatar?: string;
  address?: string; addresses?: CustomerAddress[]; neighborhood?: string; maps_link?: string;
  observation?: string; last_confirmation_code?: string; internal_owner_verified?: boolean;
  exclude_from_rankings?: boolean; exclude_from_analytics?: boolean;
}
interface Props {initial?:Customer;submitLabel:string;busy?:boolean;onSubmit:(value:CustomerFormValue)=>Promise<void>}
const token=()=>Math.random().toString(36).slice(2,10);
export function CustomerForm({initial,submitLabel,busy,onSubmit}:Props){
  const [name,setName]=useState(initial?.name||'');
  const [avatar,setAvatar]=useState(initial?.avatar);
  const [origin,setOrigin]=useState<OrderOrigin>(initial?.origin||'loja');
  const [phones,setPhones]=useState<CustomerPhone[]>(()=>initial?customerPhones(initial):[]);
  const [addresses,setAddresses]=useState<CustomerAddress[]>(()=>initial?customerAddresses(initial):[]);
  const [observation,setObservation]=useState(initial?.observation||'');
  const [code,setCode]=useState(initial?.last_confirmation_code||'');
  const [isInternal,setIsInternal]=useState(verifiedInternalCustomer(initial));
  const [excludeRankings,setExcludeRankings]=useState(initial?.exclude_from_rankings===true);
  const [excludeAnalytics,setExcludeAnalytics]=useState(initial?.exclude_from_analytics===true);
  const [invalid,setInvalid]=useState('');
  // R79 FIX3: <details> possui atributo React `open`, nao `defaultOpen`.
  // A abertura inicial acompanha opcoes ja configuradas, mas o usuario pode recolher.
  const [advancedOpen,setAdvancedOpen]=useState(()=>Boolean(initial?.internal_owner_verified||initial?.exclude_from_rankings||initial?.exclude_from_analytics));
  const session=useEntityFormSession({fallback:initial?`/clientes/details?id=${encodeURIComponent(initial.id)}`:'/clientes',busy,label:'Cadastro de cliente não salvo',record:initial,values:[name,avatar,origin,phones,addresses,observation,code,isInternal,excludeRankings,excludeAnalytics]});
  const updatePhone=(id:string,patch:Partial<CustomerPhone>)=>setPhones(list=>list.map(item=>item.id===id?{...item,...patch}:item));
  const updateAddress=(id:string,patch:Partial<CustomerAddress>)=>setAddresses(list=>list.map(item=>item.id===id?{...item,...patch}:item));
  const setPrimaryPhone=(id:string)=>setPhones(list=>list.map(item=>({...item,primary:item.id===id})));
  const setPrimaryAddress=(id:string)=>setAddresses(list=>list.map(item=>({...item,primary:item.id===id})));
  const moveAddressToTop=(id:string)=>setAddresses(list=>{
    const selected=list.find(item=>item.id===id);
    if(!selected) return list;
    return [selected,...list.filter(item=>item.id!==id)];
  });
  const removePhone=(id:string)=>setPhones(list=>{const next=list.filter(item=>item.id!==id);if(next.length&&!next.some(item=>item.primary))next[0]={...next[0],primary:true};return next;});
  const removeAddress=(id:string)=>setAddresses(list=>{const next=list.filter(item=>item.id!==id);if(next.length&&!next.some(item=>item.primary))next[0]={...next[0],primary:true};return next;});
  const save=async(event:React.FormEvent)=>{event.preventDefault();setInvalid('');
    const nonblankPhones=phones.filter(item=>item.number.trim().length>0);
    if(nonblankPhones.some(item=>!explicitBrazilPhone(item.number))){setInvalid('Confira o DDD e o número de cada telefone.');return;}
    const normalizedAddresses=addresses.map(item=>{const parsed=canonicalizeOperationalAddress(item.address,item.neighborhood);return {...item,address:parsed.address||item.address,neighborhood:parsed.neighborhood||item.neighborhood};});
    const fields=customerContactPayload(phones,normalizedAddresses);
    if(nonblankPhones.length!==(fields.phones||[]).length){setInvalid('Há telefones duplicados ou incompletos.');return;}
    if(addresses.filter(item=>item.address.trim()).length!==(fields.addresses||[]).length){setInvalid('Há endereços duplicados.');return;}
    if(!session.tryBegin())return;
    // Edição: contatos não tocados não são regravados (a visão consolidada nunca substitui entradas e IDs
    // brutos usados por locais vinculados e notas de endereço). Campo apagado grava vazio, nunca "volta".
    const untouchedPhones=Boolean(initial)&&JSON.stringify(phones)===JSON.stringify(customerPhones(initial!));
    const untouchedAddresses=Boolean(initial)&&JSON.stringify(addresses)===JSON.stringify(customerAddresses(initial!));
    const contactFields={
      ...(untouchedPhones?{}:{phone:fields.phone,phones:fields.phones}),
      ...(untouchedAddresses?{}:{address:fields.address,addresses:fields.addresses,neighborhood:fields.neighborhood,maps_link:fields.maps_link}),
    };
    const cleared=(value:string,previous?:string)=>value||(initial&&previous?'':undefined);
    try{await onSubmit({name:name.trim(),origin,...contactFields,...(avatar?{avatar}:initial?.avatar?{avatar:''}:{}),observation:cleared(observation.trim(),initial?.observation),last_confirmation_code:origin==='ifood'&&code?code:cleared('',initial?.last_confirmation_code),internal_owner_verified:isInternal,exclude_from_rankings:excludeRankings,exclude_from_analytics:excludeAnalytics});}finally{session.end();}
  };
  return <form data-dfl-unsaved-form={session.guard.dirty?'true':undefined} onSubmit={save} className="flex flex-col gap-4 pb-28">{session.guard.dialog}{session.conflict&&<p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">Cadastro alterado durante a edição. Seus dados digitados estão preservados; reabra a ficha antes de salvar.</p>}
    <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-1">{([['ifood','iFood',Smartphone],['food99','99Food',ShoppingBag],['keeta','Keeta',ShoppingBag],['loja','Loja',Store]] as const).map(([value,label,Icon])=><button key={value} type="button" onClick={()=>setOrigin(value)} className={`flex h-12 items-center justify-center gap-1.5 rounded-xl text-xs font-bold ${origin===value?value==='ifood'?'bg-red-500 text-white':value==='food99'?'bg-yellow-400 text-zinc-950':value==='keeta'?'bg-keeta text-zinc-950':'bg-emerald-500 text-zinc-950':'text-zinc-400'}`}><Icon size={15}/>{label}</button>)}</div>
    <label className="flex flex-col gap-2"><span className="flex items-center gap-2 text-xs font-bold text-zinc-400"><UserRound size={14}/>Nome do cliente</span><input aria-describedby="customer-required" value={name} onChange={event=>setName(event.target.value)} placeholder="Nome completo" required className="field-input"/></label>
    <FieldRequirement id="customer-required" length={name.trim().length} min={1} label="Informe o nome do cliente para salvar."/>
    <ProfileAvatarPicker value={avatar} onChange={setAvatar} fallbackTone={origin==='ifood'?'red':origin==='food99'?'amber':origin==='keeta'?'yellow':'emerald'}/>
    <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/35 p-3.5"><div className="flex items-center justify-between gap-2"><div><p className="text-sm font-black text-zinc-100">Telefones</p><p className="text-[11px] text-zinc-500">Escolha o principal; os demais continuam pesquisáveis.</p></div><button type="button" onClick={()=>setPhones(list=>[...list,{id:`phone-${token()}`,number:'',label:'Outro',primary:list.length===0}])} className="flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-emerald-500/25 bg-emerald-500/[.08] px-3 text-[11px] font-bold text-emerald-300"><Plus size={13}/>Adicionar</button></div>
      <div className="mt-3 space-y-2">{phones.map((item,index)=><div key={item.id} className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-2.5"><div className="flex items-center gap-2"><input value={formatBrazilPhone(item.number)} onChange={e=>updatePhone(item.id,{number:e.target.value})} inputMode="tel" aria-label={`Telefone ${index+1}`} placeholder="(34) 99999-9999" className="field-input min-w-0 flex-1"/><button type="button" aria-label="Excluir telefone" onClick={()=>removePhone(item.id)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-red-500/20 text-red-300"><Trash2 size={15}/></button></div><div className="mt-2 flex flex-wrap items-center justify-between gap-2"><input value={item.label||''} onChange={e=>updatePhone(item.id,{label:e.target.value})} placeholder="Ex: WhatsApp, trabalho" className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-[11px] text-zinc-200"/><button type="button" onClick={()=>setPrimaryPhone(item.id)} className={`min-h-9 rounded-lg border px-2 text-[11px] font-bold ${item.primary?'border-emerald-500/40 bg-emerald-500/10 text-emerald-300':'border-zinc-700 text-zinc-400'}`}>{item.primary?'✓ Principal':'Definir principal'}</button></div></div>)}</div>
      {!phones.length&&<p className="mt-3 text-xs text-zinc-500">Nenhum telefone cadastrado. Opcional para pedidos de plataforma.</p>}
    </section>
    <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/35 p-3.5"><div className="flex items-center justify-between gap-2"><div><p className="text-sm font-black text-zinc-100">Endereços</p><p className="text-[11px] text-zinc-500">Salve Casa, trabalho e outros destinos. O principal será sugerido nas próximas entregas; o histórico não muda.</p></div><button type="button" onClick={()=>setAddresses(list=>[...list,{id:`addr-${token()}`,address:'',label:'Outro endereço',primary:list.length===0}])} className="flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-sky-500/25 bg-sky-500/[.08] px-3 text-[11px] font-bold text-sky-300"><Plus size={13}/>Adicionar</button></div>
      <div className="mt-3 space-y-3">{addresses.map((item,index)=><div key={item.id} className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3"><div className="mb-2 flex items-center justify-between gap-2"><span className="flex items-center gap-1 text-xs font-bold text-zinc-300"><MapPin size={13}/>{item.primary ? 'Endereço padrão' : `Endereço ${index+1}`}</span><div className="flex items-center gap-1"><button type="button" aria-pressed={Boolean(item.primary)} onClick={()=>setPrimaryAddress(item.id)} className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold ${item.primary?'border-sky-400/40 bg-sky-400/10 text-sky-300':'border-zinc-700 text-zinc-400'}`}>{item.primary?'✓ Principal':'Tornar principal'}</button><button type="button" onClick={()=>removeAddress(item.id)} aria-label="Excluir endereço" className="grid h-9 w-9 place-items-center rounded-lg border border-red-500/20 text-red-300"><Trash2 size={14}/></button></div></div><div className="space-y-2"><AddressAutocomplete value={item.address} onChange={value=>updateAddress(item.id,{address:value})} label={`Endereço ${index+1}`} placeholder="Rua, número - Bairro" /><div className="mt-2"><AddressParts value={item.address} onChange={address=>updateAddress(item.id,{address})} onNeighborhood={neighborhood=>updateAddress(item.id,{neighborhood})}/></div><div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><input value={item.label||''} onChange={e=>updateAddress(item.id,{label:e.target.value})} placeholder="Casa, trabalho..." className="field-input"/><input value={item.neighborhood||''} onChange={e=>updateAddress(item.id,{neighborhood:e.target.value})} placeholder="Bairro" className="field-input"/></div><input value={item.maps_link||''} onChange={e=>updateAddress(item.id,{maps_link:e.target.value})} placeholder="Link do Google Maps (opcional)" className="field-input"/><input value={item.reference||''} onChange={e=>updateAddress(item.id,{reference:e.target.value})} placeholder="Referência, portão, instruções" className="field-input"/><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-[11px] text-zinc-500">{item.primary ? 'Usado como endereço sugerido.' : 'Permanece disponível para outras entregas.'}</p>{index>0&&<button type="button" onClick={()=>moveAddressToTop(item.id)} className="min-h-9 rounded-lg border border-zinc-700 px-3 text-[11px] font-bold text-zinc-300">Mover para cima</button>}</div></div></div>)}</div>
      {!addresses.length&&<p className="mt-3 text-xs text-zinc-500">Nenhum endereço salvo. Para 99Food com entrega pela plataforma, é opcional.</p>}
    </section>
    <label className="flex flex-col gap-2"><span className="flex items-center gap-2 text-xs font-bold text-zinc-400"><MessageSquare size={14}/>Observações gerais</span><textarea value={observation} onChange={e=>setObservation(e.target.value)} rows={2} className="field-input min-h-20 resize-y py-3" placeholder="Preferências e detalhes do cliente"/></label>
    {origin==='ifood'&&<label className="flex flex-col gap-2 text-xs font-bold text-zinc-500">Último código (apenas referência)<input value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,4))} inputMode="numeric" className="field-input"/></label>}
    <details open={advancedOpen} onToggle={event=>setAdvancedOpen(event.currentTarget.open)} className="rounded-[20px] border border-zinc-800 bg-zinc-950/40 p-3">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-xs font-bold text-zinc-300"><span>Preferências avançadas do cadastro</span><span className="text-[11px] font-normal text-zinc-500">Indicadores e conta interna</span></summary>
      <div className="mt-3 space-y-3 border-t border-zinc-800 pt-3">
    <label className="flex items-start gap-3 rounded-xl border border-violet-500/20 bg-violet-500/[.04] p-3 text-xs text-zinc-300"><input type="checkbox" checked={isInternal} onChange={e=>setIsInternal(e.target.checked)} className="mt-0.5"/><span><span className="flex items-center gap-1 font-black text-violet-300"><ShieldCheck size={13}/>Cadastro interno DEV verificado</span><span className="mt-1 block text-[11px] leading-relaxed text-zinc-400">Somente para seu cadastro operacional. Não aparece no ranking de clientes; vendas reais continuam nos valores gerais. Não marque homônimos.</span></span></label>
    <section className="rounded-2xl border border-violet-500/25 bg-violet-500/[.035] p-3.5 space-y-3" aria-label="Preferências dos indicadores do cliente">
      <p className="text-xs font-black text-violet-200">Indicadores e relatórios</p>
      <label className="flex items-start gap-3 text-xs text-zinc-200"><input type="checkbox" checked={excludeRankings} onChange={event=>setExcludeRankings(event.target.checked)} className="mt-0.5"/><span><b className="block">Não participar de rankings de clientes</b><small className="mt-1 block text-[11px] leading-relaxed text-zinc-500">Oculta este cadastro do Top clientes, recorrência e hábitos. Não remove vendas do financeiro.</small></span></label>
      <label className="flex items-start gap-3 text-xs text-zinc-200"><input type="checkbox" checked={excludeAnalytics} onChange={event=>setExcludeAnalytics(event.target.checked)} className="mt-0.5"/><span><b className="block">Não contar pedidos nos indicadores</b><small className="mt-1 block text-[11px] leading-relaxed text-zinc-500">Use apenas para cadastros de testes. Exclui seus pedidos dos gráficos e análises, sem apagar os registros ou alterar o caixa.</small></span></label>
    </section>
      </div>
    </details>
    {invalid&&<p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">{invalid}</p>}
    <button disabled={busy||!name.trim()} className="h-14 rounded-2xl bg-amber-400 text-sm font-black text-zinc-950 shadow-lg shadow-amber-500/10 disabled:opacity-50">{busy?'Salvando...':submitLabel}</button>
    <style jsx>{`.field-input{min-height:3rem;width:100%;min-width:0;border-radius:1rem;border:1px solid rgb(39 39 42);background:rgb(24 24 27 / .6);padding:.65rem .8rem;color:rgb(244 244 245);font-size:.875rem;outline:none}.field-input:focus{border-color:rgb(16 185 129)}`}</style>
  </form>;
}
