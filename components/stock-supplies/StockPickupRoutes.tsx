'use client';

import { Bike, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, ClipboardCopy, MapPin, Send, Wallet } from 'lucide-react';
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
  const supplierById=useMemo(()=>new Map(suppliers.map(s=>[s.id,s])),[suppliers]);
  const locks=useRef(new Set<string>());
  const [busy,setBusy]=useState<string|null>(null);
  const open=rows.filter(row=>!row.received);
  const completed=rows.filter(row=>row.received);

  const detail=(row:Pickup)=>router.push(withCurrentOperationalReturnTo(`/abastecimentos/detalhes?id=${encodeURIComponent(row.supplyId)}`,true));
  const share=async(row:Pickup,copyOnly=false)=>{
    if(row.received||row.posted||locks.current.size) return;
    locks.current.add(row.id);setBusy(row.id);
    try{
      const supplier=row.supplierId?supplierById.get(row.supplierId):undefined;
      const address=supplier?.address?.trim()||'';
      const message=pickupDispatchMessage(row,{address,mapsUrl:locationEvidence(address,supplier?.maps_link).mapsUrl});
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
        {!finished&&<><p className="flex items-start gap-1.5 break-words text-[11px] leading-relaxed text-zinc-400"><MapPin size={14} className="mt-0.5 shrink-0 text-sky-400"/>{address||'Endereço a conferir no cadastro do fornecedor'}</p>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button type="button" disabled={Boolean(busy)||row.posted} onClick={()=>void share(row)} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-black text-emerald-300 transition active:scale-[.98] disabled:opacity-50"><Send size={16}/>{busy===row.id?'Preparando…':'Enviar ao motoboy'}</button>
            <button type="button" disabled={Boolean(busy)||row.posted} aria-label={`Copiar ordem de coleta ${row.supplier}`} onClick={()=>void share(row,true)} className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-zinc-800 text-zinc-300 active:bg-zinc-800 disabled:opacity-50"><ClipboardCopy size={17}/></button>
          </div></>}
      </div>
    </article>;
  };

  if(!rows.length)return null;
  return <section aria-label="Rotas de coleta" className="space-y-3">
    <div className="flex items-center justify-between gap-2 px-1"><div><p className="text-[9px] font-black uppercase tracking-[.18em] text-sky-400">Abastecimento · Rota 0</p><h2 className="font-heading text-base font-black text-zinc-100">Coletas</h2></div>{open.length>0&&<span className="rounded-full bg-sky-500/10 px-2.5 py-1 text-[10px] font-black text-sky-300">{open.length} {open.length===1?'pendente':'pendentes'}</span>}</div>
    {open.map(card)}
    {completed.length>0&&<details className="group rounded-2xl border border-zinc-800/80 bg-zinc-900/30 p-2"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-2 text-xs font-black text-zinc-300"><CheckCircle2 size={17} className="text-emerald-400"/><span className="flex-1">Coletas concluídas · {completed.length}</span><ChevronDown size={16} className="text-zinc-500 transition-transform group-open:rotate-180"/></summary><div className="space-y-2 pt-2">{completed.map(card)}</div></details>}
    <p className="px-1 text-[10px] leading-relaxed text-zinc-500">Taxa no acerto do motoboy · sem compor pedidos, faturamento ou diária de entregas.</p>
  </section>;
}
