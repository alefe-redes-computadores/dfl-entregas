'use client';

import { Edit3, Bike, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, ClipboardCopy, MapPin, Send, Wallet } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { useRouter } from 'next/navigation';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { pickupRouteProjection, pickupDispatchMessage } from '@/lib/operation/stock-freight';
import { money } from '@/lib/stock-supply';
import { locationEvidence } from '@/lib/location-evidence';
import { useAppStore } from '@/store/useAppStore';
import { toast } from '@/lib/operational-toast';

type Pickup=NonNullable<ReturnType<typeof pickupRouteProjection>>;
export function StockPickupRoutes({rows}:{rows:Pickup[]}){
  const router=useRouter();
  const suppliers=useAppStore(s=>s.stockSuppliers);
  const drivers=useAppStore(s=>s.motoboys);
  const storeAddress=useAppStore(s=>s.storeSettings.storeAddress);
  const [shareOptions,setShareOptions]=useState<{row:Pickup;copyOnly:boolean}|null>(null);
  const [includeFee,setIncludeFee]=useState(false);
  const supplierById=useMemo(()=>new Map(suppliers.map(s=>[s.id,s])),[suppliers]);
  const locks=useRef(new Set<string>());
  const [busy,setBusy]=useState<string|null>(null);
  const open=rows.filter(row=>!row.received);
  const completed=rows.filter(row=>row.received);

  const detail=(row:Pickup)=>router.push(withCurrentOperationalReturnTo(`/abastecimentos/detalhes?id=${encodeURIComponent(row.supplyId)}`,true));
  const share=async(row:Pickup,copyOnly=false,include=true)=>{
    if(row.received||row.posted||locks.current.size) return;
    locks.current.add(row.id);setBusy(row.id);
    try{
      const supplier=row.supplierId?supplierById.get(row.supplierId):undefined;
      const address=supplier?.address?.trim()||'';
      if(!address)throw Error('Preencha o endereço do fornecedor.');
      const driver=drivers.find(d=>d.id===row.motoboyId);
      if(driver?.type==='avulso'&&!storeAddress?.trim())throw Error('Preencha o endereço da loja.');
      const message=pickupDispatchMessage(row,{address,mapsUrl:locationEvidence(address,supplier?.maps_link).mapsUrl,includeFee:include,driverType:driver?.type,storeAddress});
      setShareOptions(null);
      if(!copyOnly&&Capacitor.isNativePlatform()){
        await Share.share({title:'Ordem de coleta · '+row.supplier,text:message,dialogTitle:'Compartilhar ordem de coleta'});
        return; // The operating system chooser is not proof of WhatsApp delivery.
      }
      if(!copyOnly&&navigator.share){
        await navigator.share({title:'Ordem de coleta · '+row.supplier,text:message});
        return;
      }
      if(!navigator.clipboard?.writeText) throw Error('Área de transferência indisponível.');
      await navigator.clipboard.writeText(message);
      toast.success('Ordem de coleta copiada.',{description:'Escolha o motoboy e cole no WhatsApp.'});
    }catch(error){
      if(error instanceof Error&&error.name==='AbortError')return;
      toast.error('Não foi possível compartilhar a coleta.',{description:'Use Copiar ou tente novamente.'});
    }finally{locks.current.delete(row.id);setBusy(null);}
  };

  const chooseShare=(row:Pickup,copyOnly=false)=>{setIncludeFee(drivers.find(d=>d.id===row.motoboyId)?.type!=='fixo');setShareOptions({row,copyOnly});};
  const card=(row:Pickup)=>{
    const supplier=row.supplierId?supplierById.get(row.supplierId):undefined;
    const address=supplier?.address?.trim();
    const finished=row.received;
    const date=row.date.split('-').reverse().join('/');
    return <article key={row.id} className={`relative overflow-hidden rounded-[20px] border bg-zinc-900/60 ${finished?'border-zinc-800':'border-sky-500/25'}`}>
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${finished?'bg-emerald-500/70':'bg-sky-400'}`}/>
      <div className="space-y-3 p-3.5 pl-4">
        <button type="button" onClick={()=>detail(row)} aria-label={`Abrir coleta ${row.supplier}`} className="flex min-h-12 w-full items-center gap-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${finished?'bg-emerald-500/10 text-emerald-400':'bg-sky-500/10 text-sky-300'}`}>{finished?<CheckCircle2 size={21}/>:<Bike size={21}/>}</span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5"><span className="rounded-md border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 text-[9px] font-black tracking-wide text-sky-300">COLETA · ROTA 0</span><span className={`text-[10px] font-bold ${finished?'text-emerald-300':'text-sky-300'}`}>{finished?'Recebida':row.status==='em_compra'?'Compra em andamento':'Aguardando coleta'}</span></span>
            <span className="mt-1 block break-words font-heading text-base font-black leading-tight text-zinc-100">{row.supplier}</span>
            <span className="mt-0.5 block text-xs text-zinc-400">{row.motoboyName}</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-zinc-500"/>
        </button>
        <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/80 pt-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950/50 px-2 py-1.5 text-xs font-black text-emerald-300"><Wallet size={14}/>Taxa {money(row.amount)}</span>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400"><CalendarDays size={13}/>{date}</span>
          {finished&&<span className="text-[10px] font-bold text-zinc-400">{row.posted?'Taxa registrada no acerto':'Conferir lançamento da taxa'}</span>}
        </div>
        <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/abastecimentos/coleta?id='+encodeURIComponent(row.supplyId),true))} className="flex min-h-10 w-full items-center gap-2 rounded-xl border border-zinc-800 px-3 text-xs font-bold text-sky-300"><Edit3 size={15}/> {finished?'Consultar ou corrigir coleta':'Editar coleta'}</button>
        {!address&&row.supplierId&&<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/estoque/fornecedores?id='+encodeURIComponent(row.supplierId!),true))} className="min-h-10 w-full rounded-xl bg-amber-500/10 text-xs font-bold text-amber-200">Completar endereço do fornecedor</button>}
        {!finished&&<><p className="flex items-start gap-1.5 break-words text-[11px] leading-relaxed text-zinc-400"><MapPin size={14} className="mt-0.5 shrink-0 text-sky-400"/>{address||'Endereço a conferir no cadastro do fornecedor'}</p>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button type="button" disabled={Boolean(busy)||row.posted||!address} onClick={()=>chooseShare(row)} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-black text-emerald-300 transition active:scale-[.98] disabled:opacity-50"><Send size={16}/>{busy===row.id?'Preparando…':'Enviar ao motoboy'}</button>
            <button type="button" disabled={Boolean(busy)||row.posted||!address} aria-label={`Copiar ordem de coleta ${row.supplier}`} onClick={()=>chooseShare(row,true)} className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-zinc-800 text-zinc-300 active:bg-zinc-800 disabled:opacity-50"><ClipboardCopy size={17}/></button>
          </div></>}
      </div>
    </article>;
  };

  if(!rows.length)return null;
  return <section aria-label="Rotas de coleta" className="space-y-3">
    <div className="flex items-center justify-between gap-2 px-1"><div><p className="text-[9px] font-black uppercase tracking-[.18em] text-sky-400">Abastecimento · Rota 0</p><h2 className="font-heading text-base font-black text-zinc-100">Coletas</h2></div>{open.length>0&&<span className="rounded-full bg-sky-500/10 px-2.5 py-1 text-[10px] font-black text-sky-300">{open.length} {open.length===1?'pendente':'pendentes'}</span>}</div>
    {open.map(card)}
    {completed.length>0&&<details className="group rounded-2xl border border-zinc-800/80 bg-zinc-900/30 p-2"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-2 text-xs font-black text-zinc-300"><CheckCircle2 size={17} className="text-emerald-400"/><span className="flex-1">Coletas concluídas · {completed.length}</span><ChevronDown size={16} className="text-zinc-500 transition-transform group-open:rotate-180"/></summary><div className="space-y-2 pt-2">{completed.map(card)}</div></details>}
    {shareOptions&&<div role="dialog" aria-modal="true" aria-label="Compartilhar coleta" className="fixed inset-0 z-[170] flex items-end justify-center bg-black/75 p-3" onClick={()=>{if(!busy)setShareOptions(null)}}><section className="w-full max-w-md space-y-3 rounded-3xl border border-zinc-800 bg-zinc-950 p-4" onClick={e=>e.stopPropagation()}><h2 className="text-lg font-black">Compartilhar coleta</h2><p className="text-sm text-zinc-400">{shareOptions.row.supplier} · {shareOptions.row.motoboyName}</p><label className="flex items-center gap-2 rounded-xl border border-zinc-800 p-3 text-sm"><input type="checkbox" checked={includeFee} disabled={drivers.find(d=>d.id===shareOptions.row.motoboyId)?.type==='avulso'} onChange={e=>setIncludeFee(e.target.checked)}/> Incluir valor da taxa</label><button type="button" disabled={Boolean(busy)} onClick={()=>void share(shareOptions.row,shareOptions.copyOnly,includeFee)} className="min-h-12 w-full rounded-2xl bg-emerald-500 font-black text-zinc-950">{shareOptions.copyOnly?'Copiar coleta':'Compartilhar'}</button><button type="button" onClick={()=>setShareOptions(null)} className="min-h-10 w-full text-xs text-zinc-400">Cancelar</button></section></div>}
    <p className="px-1 text-[10px] leading-relaxed text-zinc-500">Taxa no acerto do motoboy · sem compor pedidos, faturamento ou diária de entregas.</p>
  </section>;
}
