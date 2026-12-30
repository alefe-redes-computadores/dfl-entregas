'use client';
/** R299 P4 — Recortes clicáveis, sem consultas, sem inferir dinheiro recebido. */
import { useState } from 'react';
import { ChevronDown, PackageCheck, Layers3 } from 'lucide-react';
import type { ReportBucket } from '@/lib/reports/types';

type Props = {
  statuses: ReportBucket[];
  origins: ReportBucket[];
  onStatus: (label: string) => void;
  onOrigin: (label: string) => void;
  hideOrigins?: boolean;
};
const tint: Record<string, string> = {
  Concluído: 'border-emerald-500/20 bg-emerald-500/[.07] text-emerald-300',
  Pendente: 'border-amber-500/20 bg-amber-500/[.07] text-amber-300',
  Cancelado: 'border-red-500/20 bg-red-500/[.07] text-red-300',
  Encerrado: 'border-zinc-700 bg-zinc-800/40 text-zinc-300',
  iFood: 'border-red-500/20 bg-red-500/[.07] text-red-300',
  '99Food': 'border-amber-500/20 bg-amber-500/[.07] text-amber-300',
  Keeta: 'border-keeta/20 bg-keeta/[.07] text-keeta-soft',
  Site: 'border-sky-500/20 bg-sky-500/[.07] text-sky-300',
  Loja: 'border-emerald-500/20 bg-emerald-500/[.07] text-emerald-300',
  WhatsApp: 'border-green-500/20 bg-green-500/[.07] text-green-300',
};

export function ReportOrderPulse({statuses, origins, onStatus, onOrigin, hideOrigins}: Props) {
  const [showOrigins, setShowOrigins] = useState(false);
  const order = ['Pendente','Concluído','Cancelado', ...(statuses.some(item => item.key === 'Encerrado') ? ['Encerrado'] : [])];
  const byStatus = new Map(statuses.map((item): [string, ReportBucket] => [item.key, item]));
  const total = statuses.reduce((sum, b) => sum + b.count, 0);
  const cancelled = byStatus.get("Cancelado")?.count ?? 0;
  return <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/45 p-3.5" aria-label="Resumo navegável dos pedidos">
    <div className="flex items-center justify-between gap-3">
      <div><h2 className="flex items-center gap-2 text-sm font-black text-zinc-100"><PackageCheck size={16} className="text-amber-300"/>Situação dos pedidos</h2>
        <p className="mt-0.5 text-[11px] text-zinc-500">{total - cancelled} {total - cancelled === 1 ? 'pedido comercial' : 'pedidos comerciais'}{cancelled ? ` · ${cancelled} ${cancelled === 1 ? 'cancelado à parte' : 'cancelados à parte'}` : ''} · toque para ver quais são</p></div>
    </div>
    <div className={`mt-3 grid gap-1.5 ${order.length===4?'grid-cols-4':'grid-cols-3'}`}>
      {order.map(key => {
        const value = byStatus.get(key)?.count || 0;
        return <button key={key} type="button" disabled={!value} onClick={()=>onStatus(key)} aria-label={`Ver ${value} ${value===1?'pedido':'pedidos'} ${key.toLowerCase()}`} className={`min-w-0 rounded-xl border px-2 py-3 text-center disabled:opacity-35 ${tint[key]}`}>
          <b className="block text-lg font-black tabular-nums">{value}</b><span className="mt-1 block break-words text-[11px] font-semibold">{key}</span>
        </button>;
      })}
    </div>
    {!hideOrigins && <button type="button" aria-expanded={showOrigins} onClick={()=>setShowOrigins(value=>!value)} className="mt-3 flex min-h-10 w-full items-center justify-between border-t border-zinc-800/70 pt-2 text-left text-xs font-bold text-zinc-300">
      <span className="flex items-center gap-2"><Layers3 size={15} className="text-sky-400"/>Filtrar por canal de venda</span><ChevronDown size={15} className={showOrigins?'rotate-180':''}/>
    </button>}
    {!hideOrigins && showOrigins && <div className="grid grid-cols-2 gap-1.5 pt-2 sm:grid-cols-3">
      {origins.map(item => <button key={item.key} type="button" onClick={()=>onOrigin(item.key)} className={`min-h-11 rounded-xl border px-3 text-left text-[11px] font-black ${tint[item.key] || 'border-zinc-700 bg-zinc-900 text-zinc-300'}`}>
        <span className="block break-words">{item.label}</span><span className="block text-[11px] font-medium opacity-75">{item.count} pedido{item.count===1?'':'s'}</span>
      </button>)}
    </div>}
  </section>;
}
