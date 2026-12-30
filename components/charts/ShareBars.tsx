'use client';

import { allocateWholePercentages } from '@/lib/reports/percentage-allocation';
import { Meter, SERIES_TONES } from './ChartParts';

export type ShareRow = { key: string; label: string; value: number; color?: string };

/**
 * Comparação entre categorias. `share` mostra a participação no total;
 * sem ela a barra é relativa ao maior valor (médias não somam).
 */
export function ShareBars({ rows, format, share = true, onSelect, label, population = rows }: {
  rows: ShareRow[]; population?: readonly { key: string; value: number }[]; format: (value: number) => string; share?: boolean; onSelect?: (key: string) => void; label: string;
}) {
  const total = population.reduce((sum, row) => sum + (Number.isFinite(row.value) ? Math.max(0, row.value) : 0), 0);
  const percentages = share ? allocateWholePercentages(population) : null;
  const top = Math.max(0, ...rows.map(row => row.value));
  return <ul aria-label={label} className="space-y-1">
    {rows.map((row, index) => {
      const content = <>
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 break-words text-xs font-medium leading-snug text-zinc-200">{row.label}</span>
          <strong className="shrink-0 text-xs font-black tabular-nums text-zinc-50">{format(row.value)}</strong>
          {share && total > 0 && <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-zinc-500">{percentages?.get(row.key) ?? 0}%</span>}
        </span>
        <span className="mt-1.5 block"><Meter ratio={(share ? total : top) > 0 ? row.value / (share ? total : top) : 0} tone={SERIES_TONES[index % SERIES_TONES.length]} color={row.color} /></span>
      </>;
      return <li key={row.key}>{onSelect
        ? <button type="button" onClick={() => onSelect(row.key)} className="block min-h-11 w-full rounded-xl px-1 py-1.5 text-left active:bg-white/[.04]">{content}</button>
        : <div className="px-1 py-1.5">{content}</div>}</li>;
    })}
  </ul>;
}
