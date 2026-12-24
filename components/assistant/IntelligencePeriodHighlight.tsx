'use client';

import { useMemo, useState } from 'react';
import { Zap } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { buildReportModel } from '@/lib/reports/buildReportModel';
import type { ReportPeriodKey } from '@/lib/reports/types';

const PERIODS: Array<{ value: ReportPeriodKey; label: string }> = [{ value: 'today', label: 'Hoje' }, { value: '7d', label: '7 dias' }, { value: '30d', label: '30 dias' }];
const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** V65: período e destaque com os mesmos números dos Relatórios; sem base anterior, não compara. */
export function IntelligencePeriodHighlight() {
  const { deliveries, routes, customers, motoboys, stockSupplies } = useAppStore();
  const ownerUid = useAppStore(s => s.user?.uid);
  const [periodKey, setPeriodKey] = useState<ReportPeriodKey>('7d');
  const { current, previous } = useMemo(
    () => buildReportModel({ deliveries, routes, customers, motoboys, ownerUid, stockSupplies, periodKey }).metrics.sales!,
    [customers, deliveries, motoboys, ownerUid, periodKey, routes, stockSupplies],
  );
  const difference = current.count - previous.count;

  return (
    <section aria-label="Destaque do período" className="rounded-2xl bg-sky-500/[.07] p-3">
      <div role="group" aria-label="Período do destaque" className="grid grid-cols-3 gap-1">
        {PERIODS.map(period => <button key={period.value} type="button" aria-pressed={periodKey === period.value} onClick={() => setPeriodKey(period.value)} className={`min-h-10 rounded-xl text-[11px] font-bold ${periodKey === period.value ? 'bg-sky-500/20 text-sky-200' : 'text-zinc-400'}`}>{period.label}</button>)}
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs font-bold text-sky-300"><Zap size={15} aria-hidden="true" />Ligeiro</p>
      <p className="mt-1 text-xl font-semibold text-zinc-50">{current.count} {current.count === 1 ? 'pedido' : 'pedidos'} · {money(current.revenue)}</p>
      {previous.count > 0 && <p className="mt-0.5 text-[11px] text-zinc-400">{difference === 0 ? 'Mesma quantidade do período anterior.' : `${Math.abs(difference)} ${difference > 0 ? 'a mais' : 'a menos'} que no período anterior.`}</p>}
    </section>
  );
}
