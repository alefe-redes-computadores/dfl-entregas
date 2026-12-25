'use client';

import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, CornerDownLeft, Info, Lock, MapPinned, Navigation, Store, X, Zap } from 'lucide-react';
import { sequenceMetrics, type RoutePlan } from '@/lib/operation/route-strategies';
import { distanceMeters, formatDistance, type LatLngPoint } from '@/lib/maps';
import type { RoadMatrix } from '@/lib/route-intelligence';

export type SequenceRow = { id: string; title: string; neighborhood: string; address: string; orders: number; locked: boolean; urgent: boolean; point: LatLngPoint | null };

const minutes = (seconds: number) => `${Math.max(1, Math.round(seconds / 60))} min`;
const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** RT03 (GOLD ROTA 02): comparar, reordenar e só então aplicar. Os números saem da mesma matriz da ordem mostrada. */
export function RouteSequenceSheet({ origin, originLabel, rows, previousIds, matrix, isRoad, plan, costPerKm, stale, busy, edited, acceptLonger, onAcceptLonger, onMove, onStrategy, onApply, onRetry, onClose, notice }: {
  origin: LatLngPoint | null; originLabel: string; rows: SequenceRow[]; previousIds: string[];
  matrix: RoadMatrix | null; isRoad: boolean; plan: RoutePlan | null; costPerKm?: number | null;
  stale: boolean; busy: boolean; edited: boolean; acceptLonger: boolean; onAcceptLonger: (value: boolean) => void;
  onMove: (index: number, direction: -1 | 1) => void; onStrategy: (ids: string[]) => void;
  onApply: () => void; onRetry: () => void; onClose: () => void; notice?: ReactNode;
}) {
  const [explain, setExplain] = useState(false);
  const ids = rows.map(row => row.id);
  const weights = new Map(rows.map(row => [row.id, row.orders] as const));
  const usable = matrix && !stale ? matrix : null;
  const current = usable ? sequenceMetrics(usable, previousIds, weights) : null;
  const review = usable ? sequenceMetrics(usable, ids, weights) : null;
  const changed = ids.join() !== previousIds.join();
  const longer = Boolean(current && review && review.total > current.total + 1);
  const located = rows.filter(row => row.point).length;
  const arrivalOf = (id: string) => review ? review.arrivals[ids.indexOf(id)] : null;

  const options = plan && usable ? ([
    { key: 'earliest', label: 'Entregas mais cedo', order: plan.earliest },
    { key: 'shortest', label: 'Menor percurso', order: plan.shortest },
  ] as const).map(option => ({ ...option, metrics: sequenceMetrics(usable, option.order, weights)! })) : [];
  const recommended = options.find(option => option.key === plan?.recommended);
  const other = options.find(option => option.key !== plan?.recommended);
  const rate = typeof costPerKm === 'number' && costPerKm > 0 ? costPerKm : null;

  let reason = '';
  if (plan && recommended && other) {
    if (!plan.differ) reason = 'A mesma ordem é a de menor percurso e a que entrega mais cedo.';
    else if (plan.recommended === 'earliest') reason = `Os clientes recebem antes: em média depois de ${formatDistance(recommended.metrics.meanArrival)} rodados, contra ${formatDistance(other.metrics.meanArrival)}. O percurso total fica ${recommended.metrics.total - other.metrics.total < 100 ? 'praticamente igual' : `${formatDistance(recommended.metrics.total - other.metrics.total)} maior`}${rate ? ` (cerca de ${money((recommended.metrics.total - other.metrics.total) / 1000 * rate)} de deslocamento)` : ''}.`;
    else reason = `É o percurso mais curto. Entregar mais cedo adiantaria a espera média em ${formatDistance(Math.max(0, recommended.metrics.meanArrival - other.metrics.meanArrival))}, mas alongaria o total em ${formatDistance(Math.max(0, other.metrics.total - recommended.metrics.total))}.`;
  }

  return (
    <div className="fixed inset-0 z-[310] flex flex-col justify-end overflow-hidden bg-black/85 backdrop-blur-sm animate-in fade-in">
      <div role="dialog" aria-modal="true" aria-label="Sequência da rota" className="flex max-h-[calc(100dvh-env(safe-area-inset-top)-12px)] min-h-0 flex-col overflow-hidden rounded-t-[28px] border-t border-zinc-800 bg-[#141416]">
        <header className="flex items-center gap-3 px-5 pb-3 pt-5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-500/12 text-emerald-300"><Zap size={21} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-400">Ligeiro · organização</p>
            <h3 className="font-heading text-xl font-black text-zinc-50">Sequência da rota</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar sequência" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-zinc-400"><X size={20} /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2 font-bold text-zinc-200"><Store size={15} className="text-zinc-400" aria-hidden="true" />{originLabel}</span>
            <span className={`flex items-center gap-1.5 font-bold ${located === rows.length ? 'text-emerald-300' : 'text-amber-300'}`}><MapPinned size={15} aria-hidden="true" />{located}/{rows.length} localizadas</span>
          </div>

          {notice}
          {stale && <div role="status" className="mt-3 rounded-2xl bg-amber-500/10 p-3 text-xs text-amber-200">A rota mudou desde a consulta. <button type="button" className="min-h-11 px-1 font-black underline" onClick={onRetry} disabled={busy}>Refazer prévia</button></div>}

          <section aria-label="Comparação do percurso" className="mt-3 rounded-2xl bg-zinc-900/70 p-4">
            {current && review ? <>
              <dl className="grid grid-cols-2 gap-3">
                <div><dt className="text-[11px] text-zinc-400">Ordem atual</dt><dd className="mt-1 text-2xl font-black tabular-nums text-zinc-100">{formatDistance(current.total)}</dd></div>
                <div><dt className="text-[11px] text-zinc-400">{changed ? 'Ordem em revisão' : 'Sem alterações'}</dt><dd className={`mt-1 text-2xl font-black tabular-nums ${changed ? longer ? 'text-amber-300' : 'text-emerald-300' : 'text-zinc-400'}`}>{formatDistance(review.total)}</dd></div>
              </dl>
              {changed && <p className="mt-2 text-[11px] text-zinc-300">Espera média até receber: {formatDistance(current.meanArrival)} → <b>{formatDistance(review.meanArrival)}</b> rodados</p>}
              <p className="mt-2 border-t border-zinc-800 pt-2 text-[11px] text-zinc-500">{isRoad ? 'Distância viária estimada' : 'Estimativa em linha reta'} · ida e retorno{review.totalSeconds !== null ? ` · cerca de ${minutes(review.totalSeconds)} de direção, sem trânsito nem paradas` : ''}</p>
            </> : <p role="status" className="text-xs leading-relaxed text-zinc-400">Sem comparação: {located < rows.length ? 'há parada sem localização confirmada' : 'a origem não foi determinada'}. A ordem atual é mantida até você mudar.</p>}
          </section>

          {plan && recommended && <section aria-label="Recomendação do Ligeiro" className="mt-4 border-b border-zinc-800 pb-4">
            <p className="flex items-center gap-2 text-sm font-black text-zinc-50"><Zap size={16} className="text-emerald-300" aria-hidden="true" />{plan.differ ? plan.recommended === 'earliest' ? 'Priorizar as entregas próximas?' : 'Seguir o menor percurso?' : 'Uma só ordem se destaca'}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{reason}</p>
            {plan.differ && <div role="group" aria-label="Estratégia" className="mt-3 grid grid-cols-2 gap-2">{options.map(option => {
              const active = option.order.join() === ids.join();
              return <button key={option.key} type="button" aria-pressed={active} disabled={busy || stale} onClick={() => onStrategy([...option.order])} className={`min-h-14 rounded-2xl border px-3 py-2 text-left ${active ? 'border-emerald-500/60 bg-emerald-500/10' : 'border-zinc-800'}`}>
                <span className="block text-xs font-black text-zinc-100">{option.label}</span>
                <span className="mt-0.5 block text-[11px] tabular-nums text-zinc-400">{formatDistance(option.metrics.total)} no total</span>
              </button>;
            })}</div>}
            {!plan.differ && recommended.order.join() !== ids.join() && <button type="button" disabled={busy || stale} onClick={() => onStrategy([...recommended.order])} className="mt-2 min-h-11 text-xs font-black text-emerald-300">Ver a ordem sugerida</button>}
          </section>}

          <div className="mt-4 flex items-baseline justify-between gap-2"><h4 className="text-sm font-black text-zinc-100">Ordem das entregas</h4><span className="text-[11px] text-zinc-500">Reorganize se necessário</span></div>
          <p className="mt-3 flex items-center gap-3 text-xs text-zinc-400"><span className="grid w-9 place-items-center"><Store size={17} aria-hidden="true" /></span>Saída<span className="ml-auto text-[11px]">Origem</span></p>
          <ol className="mt-1">
            {rows.map((row, index) => {
              const before = previousIds.indexOf(row.id);
              const fromPrevious = usable && review ? review.arrivals[index] - (index ? review.arrivals[index - 1] : 0) : null;
              const fromStore = origin && row.point ? distanceMeters(origin, row.point) : null;
              const pinned = (offset: number) => { const next = rows[index + offset]; return !next || row.locked || row.urgent || next.locked || next.urgent; };
              return <li key={row.id} style={{ viewTransitionName: `dfl-stop-${row.id.replace(/[^a-zA-Z0-9_-]/g, '-')}` }} className="flex gap-3 py-2.5">
                <span className="flex w-9 shrink-0 flex-col items-center">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-500/12 text-xs font-black text-emerald-200">{index + 1}</span>
                  {index < rows.length - 1 && <span aria-hidden="true" className="mt-1 w-px flex-1 bg-zinc-800" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black text-zinc-100">{row.neighborhood || row.title}</p>
                  <p className="truncate text-[11px] text-zinc-400">{row.neighborhood ? `${row.title} · ` : ''}{row.address}</p>
                  {fromStore !== null && <p className="mt-1 text-[11px] font-bold text-emerald-300">{formatDistance(fromStore)} da loja <span className="font-medium text-zinc-500">em linha reta</span></p>}
                  <p className="text-[11px] text-zinc-500">{[
                    fromPrevious !== null ? `${formatDistance(fromPrevious)} do ponto anterior` : row.point ? '' : 'sem localização confirmada',
                    review?.arrivalSeconds ? `chega em ~${minutes(review.arrivalSeconds[index])}` : arrivalOf(row.id) !== null && index ? `após ${formatDistance(arrivalOf(row.id)!)} rodados` : '',
                    before !== index && before >= 0 ? `era ${before + 1}ª` : '',
                    row.orders > 1 ? `${row.orders} pedidos` : '',
                  ].filter(Boolean).join(' · ')}</p>
                  {(row.urgent || row.locked) && <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-sky-300"><Lock size={11} aria-hidden="true" />{row.urgent ? 'Urgente · posição mantida' : 'Posição fixada por você'}</p>}
                </div>
                <div className="flex shrink-0 flex-col gap-1">
                  <button type="button" aria-label={`Subir ${row.title}`} disabled={busy || stale || pinned(-1)} onClick={() => onMove(index, -1)} className="grid h-11 w-11 place-items-center rounded-full text-zinc-200 active:bg-zinc-800 disabled:opacity-20"><ChevronUp size={19} /></button>
                  <button type="button" aria-label={`Descer ${row.title}`} disabled={busy || stale || pinned(1)} onClick={() => onMove(index, 1)} className="grid h-11 w-11 place-items-center rounded-full text-zinc-200 active:bg-zinc-800 disabled:opacity-20"><ChevronDown size={19} /></button>
                </div>
              </li>;
            })}
          </ol>
          <p className="flex items-center gap-3 text-xs text-zinc-400"><span className="grid w-9 place-items-center"><CornerDownLeft size={16} aria-hidden="true" /></span>Retorno à loja</p>

          <div className="mt-4 border-t border-zinc-800">
            <button type="button" aria-expanded={explain} onClick={() => setExplain(value => !value)} className="flex min-h-12 w-full items-center gap-2 text-left text-xs font-bold text-zinc-300"><Info size={15} className="text-zinc-500" aria-hidden="true" />Como o percurso é calculado<ChevronDown size={15} className={`ml-auto text-zinc-500 ${explain ? 'rotate-180' : ''}`} /></button>
            {explain && <p className="pb-2 text-[11px] leading-relaxed text-zinc-500">{isRoad ? 'Distâncias pelas ruas estimadas pela Geoapify (modo automóvel). Não é previsão de trânsito nem garantia de trajeto de moto.' : 'Linha reta entre os pontos: a consulta pelas ruas está indisponível ou passou do limite de 10 paradas.'} “Menor percurso” soma ida e volta; “Entregas mais cedo” reduz o caminho rodado até cada pedido. Urgências e posições fixadas não se movem.</p>}
          </div>
        </div>

        <footer className="shrink-0 border-t border-zinc-800 px-5 pb-[calc(10px+env(safe-area-inset-bottom))] pt-3">
          {changed && longer && <label className="mb-2 flex min-h-11 items-center gap-2 text-xs font-bold text-amber-300"><input type="checkbox" checked={acceptLonger} onChange={event => onAcceptLonger(event.target.checked)} />Confirmo que o percurso total fica {formatDistance(review!.total - current!.total)} maior.</label>}
          <button type="button" onClick={onApply} disabled={busy || stale || !changed || (longer && !acceptLonger)} className="flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 disabled:opacity-40">
            {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" /> : <Navigation size={17} />}
            {busy ? 'Salvando ordem…' : !changed ? 'Ordem sem alterações' : edited ? 'Aplicar ordem corrigida' : 'Aplicar ordem sugerida'}
          </button>
          <button type="button" onClick={onClose} className="mt-1 flex min-h-11 w-full items-center justify-center text-xs font-bold text-zinc-400">Manter ordem atual</button>
        </footer>
      </div>
    </div>
  );
}
