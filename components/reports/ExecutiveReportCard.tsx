'use client';

import { useState } from 'react';
import { ChevronDown, FileText, Zap } from 'lucide-react';
import type { ExecutiveReport } from '@/lib/reports/executive';
import { Meter, SERIES_TONES } from '@/components/charts/ChartParts';

/** RI02: a leitura vem primeiro; os números que a sustentam e os limites ficam a um toque. */
export function ExecutiveReportCard({ report, onExport }: { report: ExecutiveReport; onExport: () => void }) {
  const [open, setOpen] = useState(false);
  return <section aria-label="Relatório executivo do Ligeiro" className="rounded-[24px] bg-emerald-500/[.07] p-4">
    <p className="flex items-center gap-2 text-xs font-bold text-emerald-300"><Zap size={16} aria-hidden="true" />Ligeiro<span className="ml-auto font-medium text-zinc-500">Relatório executivo · {report.periodLabel}</span></p>
    <p className="mt-3 text-[15px] font-black leading-snug text-zinc-50">{report.headline}</p>
    {report.findings.slice(0, open ? undefined : 2).map(item => <p key={item.fact} className="mt-2.5 border-t border-white/[.07] pt-2.5 text-xs leading-relaxed text-zinc-300">{item.fact}{item.action && <strong className="block font-bold text-emerald-300">{item.action}</strong>}</p>)}
    {open && <div className="mt-3 space-y-4 border-t border-white/[.07] pt-3">
      {report.sections.map(section => <div key={section.title}>
        <h3 className="text-xs font-black text-zinc-100">{section.title}</h3>
        <ul className="mt-1.5 space-y-2">{section.rows.map((row, index) => <li key={row.label}>
          <span className="flex items-baseline justify-between gap-3 text-xs"><span className="min-w-0 break-words text-zinc-400">{row.label}</span><strong className="shrink-0 font-black tabular-nums text-zinc-100">{row.value}</strong></span>
          {row.ratio !== undefined && <span className="mt-1 block"><Meter ratio={row.ratio} tone={SERIES_TONES[index % SERIES_TONES.length]} /></span>}
        </li>)}</ul>
      </div>)}
      <div><h3 className="text-xs font-black text-zinc-100">Limites desta leitura</h3><ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-zinc-500">{report.limitations.map(text => <li key={text}>{text}</li>)}</ul></div>
    </div>}
    <div className="mt-3 flex gap-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/[.05] text-xs font-bold text-zinc-200">{open ? 'Recolher' : 'Ver análise completa'}<ChevronDown size={15} aria-hidden="true" className={open ? 'rotate-180' : ''} /></button>
      <button type="button" onClick={onExport} disabled={!report.sections.length} className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 text-xs font-bold text-emerald-200 disabled:opacity-40"><FileText size={15} aria-hidden="true" />Gerar PDF</button>
    </div>
  </section>;
}
