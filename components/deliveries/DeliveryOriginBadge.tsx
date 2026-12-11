'use client';

import {useState,type ReactNode} from 'react';
import {Bike,CheckCircle2,ChevronDown,Circle,ShoppingBag,Store,Truck} from 'lucide-react';
import {temporalTouch} from '@/components/ui/TemporalSelectionSheet';
import type {DeliveryChannel} from '@/lib/delivery-presentation';
import type {FulfillmentMode,OrderOrigin} from '@/types';

/** Commercial identity, keyed only by the canonical channel ID. */
export const deliveryShortChannel=(channel:DeliveryChannel)=>({ifood:'iFood',food99:'99Food',keeta:'Keeta',site:'Site',store:'Loja',whatsapp:'WhatsApp',unknown:'Origem não informada'})[channel];
const brand={
  ifood:{word:'iFood',background:'#ea1535',foreground:'#ffffff',font:[11,14,17],italic:true},
  food99:{word:'99',background:'#ffbf24',foreground:'#151515',font:[16,20,23],italic:false},
  keeta:{word:'Keeta',background:'#7938e8',foreground:'#ffffff',font:[10,13,15],italic:false},
  site:{word:'SITE',background:'#1565b8',foreground:'#ffffff',font:[11,14,16],italic:false},
  store:{word:'LOJA',background:'#087b58',foreground:'#ffffff',font:[11,14,16],italic:false},
  whatsapp:{word:'WPP',background:'#15803d',foreground:'#ffffff',font:[10,13,15],italic:false},
  unknown:{word:'—',background:'#3f3f46',foreground:'#e4e4e7',font:[14,18,20],italic:false},
} as const;
const scales={
  compact:{px:32,index:0,shape:'rounded-[9px]'},
  card:{px:40,index:1,shape:'rounded-[10px]'},
  selection:{px:48,index:2,shape:'rounded-xl'},
} as const;
export type DeliveryOriginSize=keyof typeof scales;

/** Same wordmark on all surfaces. square remains compatible with existing consumers. */
export function DeliveryOriginBadge({channel,size='card',selected=false}:{channel:DeliveryChannel;size?:DeliveryOriginSize;square?:boolean;selected?:boolean}){
  const token=brand[channel],scale=scales[size];
  return <span aria-label={deliveryShortChannel(channel)} data-origin-id={channel} data-origin-size={size}
    className={`inline-flex shrink-0 items-center justify-center overflow-hidden font-black leading-none tracking-tight ${scale.shape} ${selected?'ring-2 ring-white ring-offset-2 ring-offset-zinc-950':''}`}
    style={{width:scale.px,height:scale.px,backgroundColor:token.background,color:token.foreground,fontSize:token.font[scale.index]}}>
    <span className={token.italic?'italic':''}>{token.word}</span>
  </span>;
}
export function DeliveryOriginChoice({channel,selected,onClick}:{channel:DeliveryChannel;selected:boolean;onClick:()=>void}){
  return <button type="button" aria-label={deliveryShortChannel(channel)} aria-pressed={selected} data-origin-choice={channel}
    onClick={()=>{if(selected)return;temporalTouch();onClick();}}
    className="flex min-w-0 min-h-[68px] flex-col items-center justify-center gap-2 rounded-xl px-1 py-1 transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-300">
    <DeliveryOriginBadge channel={channel} size="selection" selected={selected}/>
    <span aria-hidden="true" className="h-[3px] w-[26px] shrink-0 rounded-full transition-colors" style={{backgroundColor:selected?brand[channel].background:'transparent'}}/>
  </button>;
}
export function DeliveryOriginChoices({origin,children,manualChannel}:{origin:OrderOrigin;children:ReactNode;manualChannel?:'whatsapp'|null}){
  const channel:DeliveryChannel=origin==='loja'?(manualChannel==='whatsapp'?'whatsapp':'store'):origin;
  return <div data-origin-selector="true">
    <div role="group" aria-label="Origem do pedido" className="grid grid-cols-5 gap-1">{children}</div>
    <p aria-live="polite" className="mt-1 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-zinc-400"><CheckCircle2 size={13} style={{color:brand[channel].background}} aria-hidden="true"/>{deliveryShortChannel(channel)} selecionado</p>
  </div>;
}

/** Logistics is independent of sales channel. Equal stroke, dimensions and alignment. */
const modality={
  delivery:{label:'Entrega DFL',Icon:Bike,tone:'text-emerald-300',surface:'bg-emerald-500/10',selection:'border-emerald-400/60 bg-emerald-500/[.07] text-emerald-300'},
  pickup:{label:'Retirada',Icon:ShoppingBag,tone:'text-violet-300',surface:'bg-violet-500/10',selection:'border-violet-400/60 bg-violet-500/[.07] text-violet-300'},
  counter:{label:'Balcão',Icon:Store,tone:'text-violet-300',surface:'bg-violet-500/10',selection:'border-violet-400/60 bg-violet-500/[.07] text-violet-300'},
  external_delivery:{label:'Entrega parceira',Icon:Truck,tone:'text-sky-300',surface:'bg-sky-500/10',selection:'border-sky-400/60 bg-sky-500/[.07] text-sky-300'},
} as const;
export function DeliveryModalitySelector({origin,mode,onChange}:{origin:OrderOrigin;mode:FulfillmentMode;onChange:(mode:FulfillmentMode)=>void}){
  const [open,setOpen]=useState(false);
  const own=origin==='loja';
  const options:{id:FulfillmentMode}[]=[{id:'delivery'},{id:'pickup'},own?{id:'counter'}:{id:'external_delivery'}];
  const active=options.some(o=>o.id===mode)?modality[mode]:undefined;
  return <section data-modality-selector="true" className="rounded-[22px] border border-zinc-800 bg-zinc-900/40 p-3">
    <div className="flex items-center gap-3">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${active?active.surface+' '+active.tone:'bg-zinc-800 text-zinc-400'}`}>
        {active&&<active.Icon size={20} strokeWidth={2} aria-hidden="true"/>}
      </span>
      <div className="min-w-0 flex-1"><p className="text-[10px] font-black uppercase tracking-wider text-zinc-500">02 · Modalidade</p><p className="mt-1 text-sm font-black text-zinc-100">{active?.label||'Selecionar modalidade'}</p></div>
      <button type="button" aria-expanded={open} onClick={()=>{temporalTouch();setOpen(v=>!v);}} className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-zinc-700 px-3 text-xs font-bold text-zinc-300">Alterar <ChevronDown size={14} className={open?'rotate-180':''}/></button>
    </div>
    {open&&<div role="group" aria-label="Modalidade do pedido" className="mt-3 grid grid-cols-3 gap-2">
      {options.map(({id})=>{const {label,Icon,selection}=modality[id];return <button key={id} type="button" aria-label={label} aria-pressed={mode===id} data-modality-choice={id}
        onClick={()=>{temporalTouch();onChange(id);setOpen(false);}}
        className={`flex min-h-[88px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border px-1.5 py-2 text-center transition active:scale-[.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-zinc-300 ${mode===id?selection:'border-zinc-800 bg-zinc-950/25 text-zinc-400'}`}>
        <Icon size={22} strokeWidth={2} aria-hidden="true" data-modality-icon="true"/>
        <span className="flex h-[28px] items-center justify-center text-[11px] font-bold leading-tight">{label}</span>
        {mode===id?<CheckCircle2 size={14} strokeWidth={2} aria-hidden="true"/>:<Circle size={14} strokeWidth={2} className="text-zinc-600" aria-hidden="true"/>}
      </button>;})}
    </div>}
  </section>;
}
