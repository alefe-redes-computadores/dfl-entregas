// components/reports/ReportIntelligencePanel.tsx
'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  EyeOff,
  Info,
  type LucideIcon,
} from 'lucide-react';
import { LigeiroMark } from '@/components/assistant/LigeiroNote';
import { selectOperationalHighlights } from '@/lib/delivery-intelligence';
import { useHiddenInsightsToday } from '@/hooks/useHiddenInsightsToday';
import type {
  InsightConfidence,
  InsightSeverity,
  OperationalIntelligenceSnapshot,
} from '@/lib/delivery-intelligence';

interface ReportIntelligencePanelProps {
  snapshot: OperationalIntelligenceSnapshot;
  periodLabel: string;
}

const severityMeta: Record<
  InsightSeverity,
  {
    label: string;
    icon: LucideIcon;
    border: string;
    surface: string;
    text: string;
  }
> = {
  warning: {
    label: 'Alerta',
    icon: AlertTriangle,
    border: 'border-rose-500/25',
    surface: 'bg-rose-500/[0.08]',
    text: 'text-rose-300',
  },
  attention: {
    label: 'Atenção',
    icon: CircleAlert,
    border: 'border-amber-500/25',
    surface: 'bg-amber-500/[0.08]',
    text: 'text-amber-300',
  },
  positive: {
    label: 'Positivo',
    icon: CheckCircle2,
    border: 'border-emerald-500/25',
    surface: 'bg-emerald-500/[0.08]',
    text: 'text-emerald-300',
  },
  info: {
    label: 'Leitura',
    icon: Info,
    border: 'border-sky-500/25',
    surface: 'bg-sky-500/[0.08]',
    text: 'text-sky-300',
  },
};

const confidenceLabel: Record<InsightConfidence, string> = {
  low: 'confiança baixa',
  medium: 'confiança média',
  high: 'confiança alta',
};

export function ReportIntelligencePanel({
  snapshot,
  periodLabel,
}: ReportIntelligencePanelProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { hiddenIds, hideForToday } = useHiddenInsightsToday();

  const highlights = useMemo(
    () =>
      selectOperationalHighlights(
        snapshot.insights.filter((insight) => !hiddenIds.has(insight.id)),
        {
          limit: 3,
          minimumSample: 5,
        },
      ),
    [hiddenIds, snapshot.insights],
  );

  return (
    <section className="overflow-hidden rounded-[28px] border border-violet-500/20 bg-gradient-to-b from-violet-500/[0.08] to-zinc-900/55">
      {/* A descoberta vem primeiro; método e cobertura dos dados ficam sob demanda. */}
      <div className="flex items-center gap-2 px-4 pt-4 text-violet-300">
        <LigeiroMark domain="clientes" size="sm" />
        <h2 className="min-w-0 font-heading text-base font-black text-zinc-100">Destaques · {periodLabel}</h2>
        <span className="ml-auto shrink-0 text-[11px] font-semibold">Ligeiro</span>
      </div>

      <div className="space-y-2 p-3">
        {highlights.length === 0 ? (
          <p className="rounded-2xl border border-zinc-800 bg-zinc-950/45 px-4 py-3 text-xs leading-relaxed text-zinc-400">
            Sem destaque relevante neste período.
          </p>
        ) : (
          highlights.map((insight) => {
            const meta = severityMeta[insight.severity];
            const Icon = meta.icon;
            const expanded = expandedId === insight.id;

            return (
              <article
                key={insight.id}
                className={`overflow-hidden rounded-2xl border ${meta.border} ${meta.surface}`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedId((current) =>
                      current === insight.id ? null : insight.id,
                    )
                  }
                  className="flex w-full items-start gap-3 p-4 text-left active:scale-[0.995]"
                >
                  <div className={`mt-0.5 shrink-0 ${meta.text}`}>
                    <Icon size={17} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[9px] font-black ${meta.text}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-[9px] font-bold text-zinc-600">
                        {confidenceLabel[insight.confidence]}
                      </span>
                      <span className="text-[9px] font-bold text-zinc-600">
                        {insight.sampleSize} {insight.sampleSize===1?'registro':'registros'}
                      </span>
                    </div>

                    <p className="mt-1.5 text-sm font-black leading-snug text-zinc-100">
                      {insight.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                      {insight.summary}
                    </p>
                  </div>

                  <div className="mt-1 shrink-0 text-zinc-600">
                    {expanded ? (
                      <ChevronUp size={16} />
                    ) : (
                      <ChevronDown size={16} />
                    )}
                  </div>
                </button>

                {expanded && (
                  <div className="border-t border-white/[0.05] px-4 pb-4 pt-3">
                    <p className="text-[11px] leading-relaxed text-zinc-500">
                      {insight.explanation}
                    </p>

                    {insight.evidence.length > 0 && (
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {insight.evidence.map((item) => (
                          <div
                            key={`${insight.id}-${item.label}`}
                            className="rounded-xl bg-zinc-950/55 px-3 py-2.5"
                          >
                            <p className="text-[8px] font-black text-zinc-600">
                              {item.label}
                            </p>
                            <p className="mt-1 text-xs font-black text-zinc-200">
                              {item.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        hideForToday(insight.id);
                        setExpandedId(null);
                      }}
                      className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/45 text-[10px] font-black text-zinc-500 active:scale-[0.99]"
                    >
                      <EyeOff size={14} />
                      Ocultar por hoje
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      <details className="border-t border-zinc-800/80 px-4 text-[11px] leading-relaxed text-zinc-500">
        <summary className="flex min-h-11 cursor-pointer items-center font-bold text-zinc-400">Como os destaques são calculados</summary>
        <p>Análise dos pedidos, rotas e compras deste período. Os destaques ajudam a identificar oportunidades, sem classificar pessoas.</p>
        <div className="my-3 grid grid-cols-3 gap-2">
          <CoveragePill label="Pedidos datados" value={snapshot.coverage.datedDeliveries} />
          <CoveragePill label="Com rota" value={snapshot.coverage.routedDeliveries} />
          <CoveragePill label="Compras de estoque" value={snapshot.coverage.stockSupplyRecords} />
        </div>
        {snapshot.coverage.undatedDeliveries > 0 && (
          <p className="pb-3">
            Existem {snapshot.coverage.undatedDeliveries} pedido
            {snapshot.coverage.undatedDeliveries === 1 ? '' : 's'} sem data
            confiável na base. Eles não são inventados dentro de uma janela
            temporal.
          </p>
        )}
      </details>
    </section>
  );
}

function CoveragePill({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-2xl bg-zinc-950/50 px-3 py-2.5">
      <p className="text-[8px] font-black text-zinc-600">
        {label}
      </p>
      <p className="mt-1 text-base font-black text-zinc-100">{value}</p>
    </div>
  );
}
