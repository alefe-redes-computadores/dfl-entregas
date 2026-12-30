'use client';

import { useState } from 'react';
import { Bike } from 'lucide-react';
import type { TeamRow } from '@/lib/reports/analytics';
import { ChartInsight, Meter, SERIES_TONES } from './ChartParts';

const TABS = [['deliveries', 'Entregas'], ['time', 'Tempo'], ['recovered', 'Recuperadas']] as const;
type Tab = (typeof TABS)[number][0];

/** GOLD 163: desempenho da equipe em barras compactas, sem transformar volume em ranking. */
export function TeamPerformance({ rows, periodLabel, onSelect }: { rows: TeamRow[]; periodLabel: string; onSelect: (name: string) => void }) {
  const [tab, setTab] = useState<Tab>('deliveries');
  const value = (row: TeamRow) => (tab === 'deliveries' ? row.deliveries : tab === 'recovered' ? row.recovered : row.averageRouteMinutes);
  const shown = rows.filter(row => value(row) !== null);
  const top = Math.max(0, ...shown.map(row => value(row) as number));
  return <section aria-label="Desempenho da equipe" className="rounded-[24px] bg-zinc-900/60 p-4">
    <h2 className="flex flex-wrap items-baseline gap-2 text-sm font-black text-zinc-100"><Bike size={18} className="self-center text-sky-300" aria-hidden="true" />Desempenho da equipe<span className="text-[11px] font-medium text-zinc-500">{periodLabel}</span></h2>
    <div role="group" aria-label="Medida do desempenho" className="mt-3 flex gap-1">
      {TABS.map(([key, label]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={`min-h-10 flex-1 rounded-xl text-xs font-bold ${tab === key ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-500'}`}>{label}</button>)}
    </div>
    {!shown.length ? <p className="py-6 text-center text-xs text-zinc-500">{tab === 'time' ? 'Nenhuma rota com duração confiável neste período.' : 'Nenhuma entrega concluída por motoboy neste período.'}</p>
      : <ul className="mt-2 space-y-1">{shown.map((row, index) => <li key={`${row.name}-${index}`}>
        <button type="button" onClick={() => onSelect(row.name)} className="block min-h-12 w-full py-1.5 text-left">
          <span className="flex items-baseline justify-between gap-3"><span className="min-w-0 break-words text-xs font-bold text-zinc-200">{row.name}</span><strong className="shrink-0 text-sm font-black tabular-nums text-zinc-50">{tab === 'time' ? `${value(row)} min` : value(row)}</strong></span>
          <span className="mt-1.5 block"><Meter ratio={top ? (value(row) as number) / top : 0} tone={SERIES_TONES[index % SERIES_TONES.length]} /></span>
        </button>
      </li>)}</ul>}
    <div className="mt-2"><ChartInsight title="Análise contextual.">{tab === 'time' ? 'Tempo médio por rota fechada. ' : tab === 'recovered' ? 'Pedidos concluídos depois de uma tentativa sem sucesso. ' : ''}Considere distância, paradas e condições da rota antes de comparar a produtividade.</ChartInsight></div>
  </section>;
}
