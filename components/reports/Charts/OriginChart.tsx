'use client';

import { useState } from 'react';
import { ChevronDown, TrendingUp, Store } from 'lucide-react';
import { groupCommercialOriginRows } from '@/lib/reports/commercial-origin-chart';

type ChannelRow = { origin: string; count: number; total: number };
interface OriginChartProps { data: ChannelRow[] }
const currencyFormatter = new Intl.NumberFormat('pt-BR', { style:'currency', currency:'BRL', maximumFractionDigits:2 });
const currency = (value:number)=>currencyFormatter.format(value);
const channels = {
  ifood: { name:'iFood', color:'bg-red-500', text:'text-red-300' },
  food99: { name:'99Food', color:'bg-amber-400', text:'text-amber-300' },
  keeta: { name:'Keeta', color:'bg-violet-500', text:'text-violet-300' },
  site: { name:'Site', color:'bg-sky-500', text:'text-sky-300' },
  loja: { name:'Loja', color:'bg-emerald-500', text:'text-emerald-300' },
  whatsapp: { name:'WhatsApp', color:'bg-green-500', text:'text-green-300' },
  unknown: { name:'Não informada', color:'bg-zinc-500', text:'text-zinc-300' },
} as const;

/** Compact commercial channel breakdown — no extra chart resize listeners. */
export function OriginChart({ data }: OriginChartProps) {
  const [showValues, setShowValues] = useState(false);
  const [directOpen,setDirectOpen]=useState(true);
  if (!data.length) return null;
  const {direct,others,directCount,directTotal,totalOrders}=groupCommercialOriginRows(data);
  const directPct=totalOrders?Math.round(directCount/totalOrders*100):0;
  const leading = [...data].sort((a,b)=>b.count-a.count)[0];
  const leadingPercent = totalOrders ? Math.round(Math.max(0,leading.count) / totalOrders * 100) : 0;
  return <section className="min-w-0 rounded-[24px] border border-zinc-800/80 bg-zinc-900/45 p-3.5 sm:p-4" aria-label="Participação dos canais de vendas">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><p className="text-sm font-black text-zinc-100">Participação por canal</p><p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500">Pedidos comerciais, independentemente de quem entregou</p></div>
      <button type="button" aria-expanded={showValues} onClick={()=>setShowValues(value=>!value)} className="flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 text-[10px] font-bold text-zinc-300">{showValues?'Ocultar R$':'Ver R$'}<ChevronDown size={13} className={showValues?'rotate-180':''}/></button>
    </div>
    <div className="mt-3 space-y-3">
    {direct.length>0&&<div className="rounded-xl border border-emerald-500/15 bg-emerald-500/[.045] p-3">
      <button type="button" aria-expanded={directOpen} onClick={()=>setDirectOpen(v=>!v)} className="flex min-h-10 w-full items-center gap-2 text-left text-xs font-black text-emerald-200"><Store size={18} className="shrink-0"/><span className="min-w-0 flex-1">Vendas diretas DFL</span><span className="shrink-0 tabular-nums">{directCount} · {directPct}%</span><ChevronDown size={15} className={directOpen?'rotate-180':''}/></button>
      <div className="h-2 overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label="Participação vendas diretas DFL" aria-valuenow={directPct} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-emerald-500" style={{width:Math.min(100,Math.max(0,directPct))+'%'}}/></div>
      {showValues&&<p className="mt-1 text-right text-[11px] font-bold text-emerald-200">{currency(directTotal)} · Ticket médio {currency(directCount?directTotal/directCount:0)}</p>}
      {directOpen&&<div className="mt-2 divide-y divide-zinc-800/60">{direct.map(row=>{
        const style=channels[row.origin as keyof typeof channels];
        const pct=totalOrders?Math.round(Math.max(0,row.count)/totalOrders*100):0;
        return <div key={row.origin} data-direct-report-channel={row.origin} className="min-w-0 py-2">
          <div className="flex min-w-0 items-center gap-2 text-xs"><span className={'min-w-0 flex-1 font-bold '+style.text}>{style.name}</span><span className="shrink-0 font-black tabular-nums text-zinc-200">{row.count} · {pct}%</span></div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label={'Participação '+style.name} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className={'h-full rounded-full '+style.color} style={{width:Math.min(100,Math.max(0,pct))+'%'}}/></div>
          {showValues&&<p className="mt-1 break-words text-right text-[10px] font-bold text-zinc-300">{currency(Math.max(0,row.total))} <span className="font-medium text-zinc-500">· Ticket médio {currency(row.count?Math.max(0,row.total)/row.count:0)}</span></p>}
        </div>;
      })}</div>}
    </div>}
    {others.map(row=>{
      const style=channels[row.origin as keyof typeof channels] || {name:'Canal',color:'bg-zinc-500',text:'text-zinc-300'};
      const pct=totalOrders?Math.round(Math.max(0,row.count)/totalOrders*100):0;
      return <div key={row.origin} className="min-w-0" aria-label={`${style.name}: ${row.count} ${row.count===1?'pedido':'pedidos'}, ${pct}%`}>
        <div className="flex min-w-0 items-center gap-2 text-[11px]"><span className={`w-[88px] shrink-0 break-words font-black ${style.text}`}>{style.name}</span><span className="min-w-0 flex-1 truncate text-zinc-500">{row.count} pedido{row.count===1?'':'s'}</span><span className="shrink-0 font-black tabular-nums text-zinc-200">{pct}%</span></div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Participação ${style.name}`}><div className={`h-full rounded-full ${style.color}`} style={{width:`${Math.min(100,Math.max(0,pct))}%`}}/></div>
        {showValues && <p className={`mt-1 break-words text-right text-[11px] font-bold tabular-nums ${style.text}`}>{currency(Math.max(0,row.total))} <span className="font-medium text-zinc-500">· Ticket médio {currency(row.count ? Math.max(0,row.total)/row.count : 0)}</span></p>}
      </div>;
    })}</div>
    {leadingPercent>0&&<p className="mt-3 flex items-start gap-2 border-t border-zinc-800/70 pt-3 text-[11px] leading-relaxed text-zinc-400"><TrendingUp size={14} className="mt-0.5 shrink-0 text-sky-400"/>Maior canal: <strong className="text-zinc-200">{channels[leading.origin as keyof typeof channels]?.name||'Canal'}</strong> · {leadingPercent}% dos pedidos</p>}
  </section>;
}
