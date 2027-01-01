'use client';

import {type ReactNode} from 'react';
import {Bike,CircleHelp,Globe,Lock,MessageCircle,ShoppingBag,Store,Truck} from 'lucide-react';
import {temporalTouch} from '@/components/ui/TemporalSelectionSheet';
import type {DeliveryChannel} from '@/lib/delivery-presentation';
import type {FulfillmentMode,OrderOrigin} from '@/types';

/** Commercial identity, keyed only by the canonical channel ID. */
type VisualChannel=DeliveryChannel|'dfl';
export const deliveryShortChannel=(channel:VisualChannel)=>({ifood:'iFood',food99:'99Food',keeta:'Keeta',site:'Site',store:'Loja',whatsapp:'WhatsApp',unknown:'Origem não informada',dfl:'DFL'})[channel];
const brand={
  ifood:{word:'iFood',background:'#ea1535',foreground:'#ffffff',font:[11,14,17],italic:true},
  food99:{word:'99',background:'#ffbf24',foreground:'#151515',font:[16,20,23],italic:false},
  keeta:{word:'Keeta',background:'#ffd100',foreground:'#151515',font:[10,13,15],italic:false},
  site:{word:'SITE',background:'#1565b8',foreground:'#ffffff',font:[11,14,16],italic:false},
  store:{word:'LOJA',background:'#087b58',foreground:'#ffffff',font:[11,14,16],italic:false},
  whatsapp:{word:'WPP',background:'#15803d',foreground:'#ffffff',font:[10,13,15],italic:false},
  dfl:{word:'DFL',background:'#087b58',foreground:'#ffffff',font:[12,15,17],italic:false},
  unknown:{word:'—',background:'#3f3f46',foreground:'#e4e4e7',font:[14,18,20],italic:false},
} as const;
const scales={
  compact:{px:32,index:0,shape:'rounded-[9px]'},
  card:{px:40,index:1,shape:'rounded-[10px]'},
  selection:{px:48,index:2,shape:'rounded-xl'},
} as const;
export type DeliveryOriginSize=keyof typeof scales;

/** Same local commercial identity across surfaces. DFL is selection-only. */
const muted:Record<VisualChannel,string>={ifood:'#fb7185',food99:'#fcd34d',keeta:'#ffe566',site:'#7dd3fc',store:'#6ee7b7',whatsapp:'#86efac',unknown:'#d4d4d8',dfl:'#6ee7b7'};
/** Cor semântica do canal, para detalhes (filete, contorno) fora do selo. */
export const originAccent=(channel:VisualChannel)=>brand[channel].background;
export function DeliveryOriginBadge({channel,size='card',selected=false}:{channel:VisualChannel;size?:DeliveryOriginSize;square?:boolean;selected?:boolean}){
  const token=brand[channel],scale=scales[size],strong=size==='selection';
  const OwnIcon=channel==='store'||channel==='dfl'?Store:channel==='whatsapp'?MessageCircle:channel==='site'?Globe:channel==='unknown'?CircleHelp:null;
  return <span aria-label={deliveryShortChannel(channel)} data-origin-id={channel} data-origin-size={size}
    className={'inline-flex shrink-0 items-center justify-center overflow-hidden font-black leading-none tracking-tight '+scale.shape+(selected?' ring-2 ring-white ring-offset-2 ring-offset-zinc-950':'')}
    style={{width:scale.px,height:scale.px,backgroundColor:strong?token.background:token.background+'20',color:strong?token.foreground:muted[channel],fontSize:token.font[scale.index]}}>
    {OwnIcon?<span className="flex flex-col items-center justify-center gap-0.5"><OwnIcon size={size==='compact'?13:size==='card'?17:21} strokeWidth={2.5} aria-hidden="true"/>{channel!=='unknown'&&<span className="text-[11px] font-black leading-none">{token.word}</span>}</span>:channel==='food99'?<svg viewBox="0 0 80 80" width={scale.px} height={scale.px} aria-hidden="true"><text x="40" y="41" dominantBaseline="central" textAnchor="middle" fill="currentColor" fontFamily="system-ui, sans-serif" fontWeight="900" fontSize="48" letterSpacing="-4">99</text></svg>:<span className={token.italic?'italic':''}>{token.word}</span>}
  </span>;
}
export function DeliveryOriginChoice({channel,selected,onClick,disabled=false}:{channel:VisualChannel;selected:boolean;onClick:()=>void;disabled?:boolean}){
  return <button type="button" aria-label={deliveryShortChannel(channel)} aria-pressed={selected} disabled={disabled} data-origin-choice={channel}
    onClick={()=>{if(selected||disabled)return;temporalTouch();onClick();}}
    className="flex min-w-0 min-h-[68px] flex-col items-center justify-center gap-2 rounded-xl px-1 py-1 transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-300">
    <DeliveryOriginBadge channel={channel} size="selection" selected={selected}/>
    <span aria-hidden="true" className="h-[3px] w-[26px] shrink-0 rounded-full transition-colors" style={{backgroundColor:selected?brand[channel].background:'transparent'}}/>
  </button>;
}
export function DeliveryOriginChoices({origin,children,manualChannel,onDirectChannel,siteOwned=false,onSite}:{origin:OrderOrigin;children:ReactNode;manualChannel?:'whatsapp'|null;onDirectChannel:(channel:'store'|'whatsapp')=>void;siteOwned?:boolean;onSite?:()=>void}){
  const channel:DeliveryChannel=siteOwned?'site':origin==='loja'?(manualChannel==='whatsapp'?'whatsapp':'store'):origin;
  return <div data-origin-selector="true">
    <div role="group" aria-label="Origem do pedido" className={'grid gap-1 '+(onSite?'grid-cols-5':'grid-cols-4')}>{children}
      {onSite&&<button type="button" data-origin-site="true" aria-label="Pedidos do Site" onClick={()=>{temporalTouch();onSite();}} className="flex min-h-[68px] min-w-0 flex-col items-center justify-center gap-2 rounded-xl px-1 py-1 active:scale-95">
        <span className="relative"><DeliveryOriginBadge channel="site" size="selection"/><Lock size={14} aria-hidden="true" className="absolute -bottom-1 -right-1 rounded-full bg-zinc-950 p-0.5 text-zinc-300"/></span>
        <span aria-hidden="true" className="h-[3px] w-[26px]"/>
      </button>}
    </div>
    {(origin==='loja'||siteOwned)&&<div role="group" aria-label="Canal de venda direta" className="mt-2 flex flex-wrap gap-2">
      {(siteOwned?(['store','whatsapp','site'] as const):(['store','whatsapp'] as const)).map(id=>{const Icon=id==='store'?Store:id==='whatsapp'?MessageCircle:Globe;const active=channel===id;return <button key={id} type="button" data-direct-channel={id} aria-pressed={active} disabled={siteOwned} onClick={()=>{if(id!=='site'&&!active){temporalTouch();onDirectChannel(id);}}} className={'flex min-h-11 items-center gap-2 rounded-full px-4 text-xs font-bold '+(active?'bg-zinc-800 text-zinc-50':'text-zinc-400')}><Icon size={16} aria-hidden="true"/>{deliveryShortChannel(id)}</button>;})}
    </div>}
    {siteOwned&&<p className="mt-1 text-[11px] text-zinc-500">Origem confirmada pelo Site. Identidade comercial protegida.</p>}
  </div>;
}

/** Logistics is independent of sales channel. Equal stroke, dimensions and alignment. */
const modality={
  delivery:{label:'Entrega DFL',Icon:Bike,tone:'text-emerald-300'},
  pickup:{label:'Retirada',Icon:ShoppingBag,tone:'text-violet-300'},
  counter:{label:'Balcão',Icon:Store,tone:'text-violet-300'},
  external_delivery:{label:'Entrega da plataforma',Icon:Truck,tone:'text-sky-300'},
} as const;
export function DeliveryModalitySelector({origin,mode,onChange}:{origin:OrderOrigin;mode:FulfillmentMode;onChange:(mode:FulfillmentMode)=>void}){
  const own=origin==='loja';
  const options:{id:FulfillmentMode}[]=[{id:'delivery'},{id:'pickup'},own?{id:'counter'}:{id:'external_delivery'}];
  return <section data-modality-selector="true">
    <p className="text-[11px] font-semibold text-zinc-500">Modalidade</p>
    <div role="group" aria-label="Modalidade do pedido" className="mt-1 grid grid-cols-3 gap-2">
      {options.map(({id})=>{const {label,Icon,tone}=modality[id];const active=mode===id;return <button key={id} type="button" aria-label={label} aria-pressed={mode===id} data-modality-choice={id}
        onClick={()=>{if(active)return;temporalTouch();onChange(id);}}
        className={`flex min-h-12 min-w-0 flex-col items-center justify-start gap-1 rounded-2xl px-1 py-2 text-center transition active:scale-[.97] ${active?'bg-zinc-800 text-zinc-50':'text-zinc-400'}`}>
        <Icon size={22} strokeWidth={2} aria-hidden="true" data-modality-icon="true" className={active?tone:''}/>
        <span className="text-[11px] font-bold leading-tight">{label}</span>
      </button>;})}
    </div>
  </section>;
}

export type ReceiptChoice='platform'|'store'|'';
/** Só aparece quando a plataforma faz a entrega: quem recebe é decisão própria. */
export function ReceiptAuthorityChoice({platformName,value,onChange}:{platformName:string;value:ReceiptChoice;onChange:(value:'platform'|'store')=>void}){
  const options=[{id:'platform' as const,label:'A plataforma',hint:platformName+' recebeu do cliente'},{id:'store' as const,label:'A loja',hint:'Pix, dinheiro ou cartão no caixa'}];
  return <fieldset data-receipt-authority="true" className="space-y-2">
    <legend className="text-[11px] font-semibold text-zinc-500">Quem recebe o pagamento?</legend>
    <div role="radiogroup" aria-label="Quem recebe o pagamento" className="grid grid-cols-2 gap-2">
      {options.map(option=>{const active=value===option.id;return <button key={option.id} type="button" role="radio" aria-checked={active} onClick={()=>{temporalTouch();onChange(option.id);}}
        className={`min-h-14 min-w-0 rounded-2xl px-3 py-2 text-left active:scale-[.98] ${active?'bg-sky-500/15 ring-1 ring-sky-400/60':'bg-zinc-900/70'}`}>
        <span className={`block text-xs font-bold ${active?'text-sky-200':'text-zinc-200'}`}>{option.label}</span>
        <span className="mt-0.5 block text-[11px] leading-snug text-zinc-400">{option.hint}</span>
      </button>;})}
    </div>
  </fieldset>;
}
