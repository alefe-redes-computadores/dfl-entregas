'use client';

import { Clock3 } from 'lucide-react';
import type { Heatmap } from '@/lib/reports/analytics';
import { ChartInsight } from './ChartParts';

const LEVELS = ['bg-zinc-800/70', 'bg-emerald-400/20', 'bg-emerald-400/40', 'bg-emerald-400/70', 'bg-emerald-300'];

/** GOLD 163: quando a loja recebe mais pedidos. Dia e faixa abrem os pedidos que formam a leitura. */
export function DayHourHeatmap({ data, onDay, onHour }: { data: Heatmap; onDay: (key: string, label: string) => void; onHour: (hour: number) => void }) {
  return <section aria-label="Quando sua loja recebe mais pedidos" className="rounded-[24px] bg-zinc-900/60 p-4">
    <h2 className="flex items-center gap-2 text-sm font-black text-zinc-100"><Clock3 size={18} className="text-emerald-300" aria-hidden="true" />Quando sua loja recebe mais pedidos</h2>
    {!data.total ? <p className="py-6 text-center text-xs text-zinc-500">Nenhum pedido com horário confiável neste período.</p> : <>
      <table className="mt-3 w-full table-fixed border-separate border-spacing-1">
        <caption className="sr-only">Pedidos por dia da semana e faixa de horário</caption>
        <tbody>
          {data.rows.map(row => <tr key={row.key}>
            <th scope="row" className="w-10 text-left"><button type="button" onClick={() => onDay(row.key, row.label)} className="min-h-7 text-[11px] font-medium text-zinc-400">{row.label}</button></th>
            {row.cells.map((count, index) => <td key={data.columns[index].start} className={`h-7 rounded-md ${LEVELS[count ? Math.max(1, Math.ceil((count / data.max) * 4)) : 0]}`}>
              <span className="sr-only">{count} {count === 1 ? 'pedido' : 'pedidos'} às {data.columns[index].label}</span>
            </td>)}
          </tr>)}
          <tr><td />{data.columns.map(column => <th key={column.start} scope="col"><button type="button" aria-label={`Abrir pedidos das ${column.label}`} onClick={() => onHour(column.start)} className="min-h-9 w-full text-[10px] font-medium text-zinc-500">{column.label}</button></th>)}</tr>
        </tbody>
      </table>
      <p className="mb-3 flex items-center justify-between text-[10px] text-zinc-500">Menor movimento<span className="flex gap-1" aria-hidden="true">{LEVELS.map(level => <span key={level} className={`h-3 w-3 rounded ${level}`} />)}</span>Maior</p>
      {data.peak
        ? <ChartInsight title="Prepare sua equipe para o pico.">O maior movimento está {data.peak.label} ({data.peak.count} dos {data.total} registrados).</ChartInsight>
        : <ChartInsight>Ainda são poucos pedidos ({data.total}) para indicar um horário de pico.</ChartInsight>}
    </>}
  </section>;
}
