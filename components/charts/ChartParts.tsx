'use client';

import type { ReactNode } from 'react';
import { Zap } from 'lucide-react';

export const SERIES_TONES = ['bg-emerald-400', 'bg-sky-400', 'bg-violet-400', 'bg-amber-400', 'bg-rose-400', 'bg-zinc-400'] as const;

/** GOLD 162: barra fina e proporcional; a quantidade de registros não muda a espessura. */
export function Meter({ ratio, tone, color }: { ratio: number; tone: string; color?: string }) {
  const width = Number.isFinite(ratio) && ratio > 0 ? Math.max(2, Math.min(100, ratio * 100)) : 0;
  return <span aria-hidden="true" className="block h-2 overflow-hidden rounded-full bg-zinc-800">
    <span className={`block h-full rounded-full ${color ? '' : tone}`} style={{ width: `${width}%`, ...(color ? { background: color } : {}) }} />
  </span>;
}

/** A conclusão do Ligeiro fica junto do gráfico que a sustenta. */
export function ChartInsight({ title, children }: { title?: string; children: ReactNode }) {
  return <p className="flex items-start gap-2.5 border-t border-white/[.07] pt-3 text-xs leading-relaxed text-zinc-400">
    <Zap size={16} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden="true" />
    <span><span className="sr-only">Ligeiro: </span>{title && <strong className="font-bold text-zinc-100">{title} </strong>}{children}</span>
  </p>;
}
