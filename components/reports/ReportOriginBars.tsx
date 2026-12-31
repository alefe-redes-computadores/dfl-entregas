'use client';
// Caderno V67: pedidos por origem em barras; cada linha abre os registros que a formam.
import { BarChart3, ChevronDown } from 'lucide-react';
import type { ReportBucket } from '@/lib/reports/types';

const TONE: Record<string, { text: string; bar: string }> = {
  iFood: { text: 'text-red-300', bar: 'bg-red-400' },
  '99Food': { text: 'text-amber-300', bar: 'bg-amber-400' },
  Keeta: { text: 'text-keeta-soft', bar: 'bg-keeta' },
  Site: { text: 'text-sky-300', bar: 'bg-sky-400' },
};
const DIRECT = { text: 'text-emerald-300', bar: 'bg-emerald-400' };

export function ReportOriginBars({ origins, onOrigin }: { origins: ReportBucket[]; onOrigin: (key: string) => void }) {
  const rows = origins.filter(item => item.count > 0).sort((a, b) => b.count - a.count);
  const max = rows[0]?.count || 0;
  const total = rows.reduce((sum, item) => sum + item.count, 0);
  return <details open className="group rounded-[24px] bg-zinc-900/60 px-4">
    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 text-sm font-black text-zinc-100">
      <BarChart3 size={17} className="text-emerald-400" aria-hidden="true" />Pedidos por origem
      <ChevronDown size={18} className="ml-auto text-zinc-500 transition group-open:rotate-180" aria-hidden="true" />
    </summary>
    {rows.length === 0 ? <p className="pb-4 text-xs text-zinc-500">Nenhum pedido neste período.</p> : <div className="pb-3">
      {rows.map(item => {
        const tone = TONE[item.key] || DIRECT;
        return <button key={item.key} type="button" onClick={() => onOrigin(item.key)} aria-label={`Ver ${item.count} ${item.count === 1 ? 'pedido' : 'pedidos'} de ${item.label}`} className="block min-h-12 w-full py-1 text-left">
          <span className="flex items-baseline justify-between gap-3 text-xs font-bold"><span className={`min-w-0 break-words ${tone.text}`}>{item.label}</span><span className="tabular-nums text-zinc-100">{item.count}</span></span>
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-zinc-800"><span className={`block h-full rounded-full ${tone.bar}`} style={{ width: `${Math.round((item.count / max) * 100)}%` }} /></span>
        </button>;
      })}
      <p className="mt-2 flex justify-between border-t border-zinc-800 pt-3 text-xs text-zinc-400">Total comercial (sem cancelados)<strong className="text-sm tabular-nums text-zinc-100">{total}</strong></p>
    </div>}
  </details>;
}
