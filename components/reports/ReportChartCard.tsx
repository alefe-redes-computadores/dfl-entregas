'use client';

import type { ReactNode } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronRight, Maximize2 } from 'lucide-react';
import type { ReportBucket } from '@/lib/reports/types';
import { ShareBars } from '@/components/charts/ShareBars';

interface ReportChartCardProps {
  title: string;
  description: string;
  icon: ReactNode;
  data: ReportBucket[];
  dataKey?: 'count' | 'revenue' | 'average';
  chartType?: 'bar' | 'line';
  valueLabel: string;
  valueFormatter?: (value: number) => string;
  onExplore: () => void;
  onSelectBucket?: (bucket: ReportBucket) => void;
  footer?: string;
  /** Identidade das plataformas; somente o gráfico de origem usa essa paleta. */
  channelColors?: boolean;
}

export function ReportChartCard({
  title,
  description,
  icon,
  data,
  dataKey = 'count',
  chartType = 'bar',
  valueLabel,
  valueFormatter,
  onExplore,
  onSelectBucket,
  footer,
  channelColors = false,
}: ReportChartCardProps) {
  const formatter = valueFormatter ?? ((value: number) => String(value));
  const chartData = data.map((item) => ({
    ...item,
    chartValue: item[dataKey] ?? 0,
  }));

  const originColors: Record<string,string> = { 'iFood':'#ef4444', '99Food':'#ffbf24', Keeta:'#ffd100', Loja:'#10b981', Site:'#0ea5e9', WhatsApp:'#22c55e' };
  const visibleBars = chartData.slice(0, 8);

  // A lista repete o gráfico: linhas zeradas não acrescentam nada.
  const filledBars = visibleBars.filter(bucket => Number(bucket[dataKey] ?? 0) > 0);
  const listedBars = filledBars.length ? filledBars : visibleBars;

  const handleChartClick = (state: unknown) => {
    if (!onSelectBucket || !state || typeof state !== 'object') return;

    const activePayload = (
      state as { activePayload?: Array<{ payload?: ReportBucket }> }
    ).activePayload;
    const bucket = activePayload?.[0]?.payload;

    if (bucket?.key) onSelectBucket(bucket);
  };

  return (
    <section className="overflow-hidden rounded-[24px] border border-zinc-800/80 bg-zinc-900/55 shadow-sm">
      <div className="flex min-w-0 items-start justify-between gap-3 px-3.5 pb-2 pt-4 sm:px-5 sm:pt-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-zinc-100">
            <span className="text-emerald-400">{icon}</span>
            <h2 className="min-w-0 break-words text-sm font-black leading-snug tracking-tight sm:text-base">{title}</h2>
          </div>
          {/* Método e instrução ficam sob demanda; a tela mostra o achado. */}
          <details className="mt-1 text-[11px] leading-relaxed text-zinc-500">
            <summary className="flex min-h-8 w-max cursor-pointer items-center font-bold text-zinc-400">Como ler</summary>
            <p>{description}</p>
            {onSelectBucket && chartData.length > 0 && <p className="mt-1 text-emerald-400/80">Toque em uma linha ou ponto para abrir os registros daquele recorte.</p>}
          </details>
        </div>

        <button
          type="button"
          onClick={onExplore}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-800 bg-zinc-950 text-zinc-400 transition active:scale-95"
          aria-label={`Explorar ${title}`}
        >
          <Maximize2 size={15} />
        </button>
      </div>

      {chartData.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-zinc-500 sm:px-5">
          Nenhum dado confiável para esta análise.
        </div>
      ) : chartType === 'line' ? (
        <div className="h-[210px] min-w-0 w-full overflow-hidden px-1 pb-1 sm:h-[250px] sm:px-2">
          <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 16, right: 14, left: -20, bottom: 0 }}
                onClick={handleChartClick}
                style={{ cursor: onSelectBucket ? 'pointer' : 'default' }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#71717a', fontSize: 10 }}
                  tickFormatter={(value:string)=>/^\d{2}\/\d{2}\/\d{4}$/.test(value)?value.slice(0,5):value}
                  interval="preserveStartEnd"
                  minTickGap={20}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#52525b', fontSize: 10 }}
                  allowDecimals={dataKey === 'average'}
                />
                <Tooltip
                  cursor={{ stroke: '#3f3f46' }}
                  contentStyle={{
                    background: '#09090b',
                    border: '1px solid #27272a',
                    borderRadius: 14,
                  }}
                  labelStyle={{ color: '#e4e4e7', fontWeight: 700 }}
                  formatter={(value) => [formatter(Number(value ?? 0)), valueLabel]}
                />
                <Line
                  type="monotone"
                  dataKey="chartValue"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 2.5, fill: '#10b981' }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="min-w-0 px-3 pb-3 sm:px-5">
          <ShareBars
            label={`Valores legíveis: ${title}`}
            rows={listedBars.map(bucket => ({ key: bucket.key, label: bucket.label, value: Number(bucket[dataKey] ?? 0), color: channelColors ? originColors[bucket.label] || '#71717a' : undefined }))}
            population={chartData.map(bucket => ({ key: bucket.key, value: Number(bucket[dataKey] ?? 0) }))}
            format={formatter}
            share={dataKey !== 'average'}
            onSelect={onSelectBucket ? key => { const bucket = chartData.find(item => item.key === key); if (bucket) onSelectBucket(bucket); } : undefined}
          />
          {listedBars.length < chartData.length && <p className="mt-1 text-[11px] text-zinc-500">{chartData.length > 8 ? (dataKey === 'average' ? 'Mais categorias disponíveis ao abrir o histórico.' : 'Percentuais sobre todas as categorias; abra o histórico para ver as demais.') : 'Os demais não têm registro no período.'}</p>}
        </div>
      )}

      <button
        type="button"
        onClick={onExplore}
        className="flex w-full items-center justify-between border-t border-zinc-800/70 px-5 py-3 text-left text-xs font-bold text-zinc-400 transition hover:bg-zinc-900 active:bg-zinc-800/70"
      >
        <span className="min-w-0 flex-1 break-words">{footer ?? 'Abrir histórico e registros que formam esta análise'}</span>
        <ChevronRight size={15} className="shrink-0" />
      </button>
    </section>
  );
}
