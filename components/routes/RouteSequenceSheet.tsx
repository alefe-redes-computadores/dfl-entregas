'use client';

import { useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Circle, Clock, Info, ListOrdered, Lock, MapPin, MapPinned, Route as RouteIcon, X, Zap } from 'lucide-react';
import { sequenceMetrics, type RoutePlan } from '@/lib/operation/route-strategies';
import { distanceMeters, formatDistance, type LatLngPoint } from '@/lib/maps';
import type { RoadMatrix } from '@/lib/route-intelligence';
import { RouteSequenceLine } from '@/components/routes/RouteSequenceLine';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';

export type SequenceRow = { id: string; title: string; neighborhood: string; address: string; orders: number; locked: boolean; urgent: boolean; point: LatLngPoint | null; deliveryId?: string; approximatePoint?: boolean };
export type SequenceMode = 'manual' | 'ligeiro';

const minutes = (seconds: number) => `${Math.max(1, Math.round(seconds / 60))} min`;
const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** RT02/RT03 (GOLD 177): Manual e Com Ligeiro são modos da mesma sequência; nada muda antes de aplicar. */
export function RouteSequenceSheet({ mode, onMode, routeName, origin, originLabel, rows, previousIds, matrix, isRoad, plan, costPerKm, stale, busy, edited, acceptLonger, onAcceptLonger, onMove, onStrategy, onApply, onRestore, onRetry, onClose, notice }: {
  mode: SequenceMode; onMode: (mode: SequenceMode) => void; routeName: string;
  origin: LatLngPoint | null; originLabel: string; rows: SequenceRow[]; previousIds: string[];
  matrix: RoadMatrix | null; isRoad: boolean; plan: RoutePlan | null; costPerKm?: number | null;
  stale: boolean; busy: boolean; edited: boolean; acceptLonger: boolean; onAcceptLonger: (value: boolean) => void;
  onMove: (index: number, direction: -1 | 1) => void; onStrategy: (ids: string[]) => void;
  onApply: () => void; onRestore: () => void; onRetry: () => void; onClose: () => void; notice?: ReactNode;
}) {
  const [explain, setExplain] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useOperationalDialog(dialogRef, () => { if (!busy) onClose(); }, { priority: 310 });
  const smart = mode === 'ligeiro';
  const ids = rows.map(row => row.id);
  const weights = new Map(rows.map(row => [row.id, row.orders] as const));
  const usable = smart && matrix && !stale ? matrix : null;
  const current = usable ? sequenceMetrics(usable, previousIds, weights) : null;
  const review = usable ? sequenceMetrics(usable, ids, weights) : null;
  const changed = ids.join() !== previousIds.join();
  const longer = Boolean(current && review && review.total > current.total + 1);
  const located = rows.filter(row => row.point).length;

  const options = plan && usable ? ([
    { key: 'earliest', label: 'Entregas mais cedo', hint: 'Prioriza o tempo dos clientes', order: plan.earliest, Icon: Clock },
    { key: 'shortest', label: 'Menor percurso', hint: 'Prioriza a distância total', order: plan.shortest, Icon: RouteIcon },
  ] as const).map(option => ({ ...option, metrics: sequenceMetrics(usable, option.order, weights)! })) : [];
  const recommended = options.find(option => option.key === plan?.recommended);
  const other = options.find(option => option.key !== plan?.recommended);
  const rate = typeof costPerKm === 'number' && costPerKm > 0 ? costPerKm : null;

  let headline = '', reason = '';
  if (plan && recommended && other) {
    if (!plan.differ) { headline = 'Uma só ordem se destaca.'; reason = 'A mesma ordem é a de menor percurso e a que entrega mais cedo.'; }
    else if (plan.recommended === 'earliest') {
      headline = 'Entregue primeiro a quem espera menos caminho.';
      const gain = recommended.metrics.meanArrivalSeconds !== null && other.metrics.meanArrivalSeconds !== null
        ? `em média em ~${minutes(recommended.metrics.meanArrivalSeconds)}, contra ~${minutes(other.metrics.meanArrivalSeconds)}`
        : `em média depois de ${formatDistance(recommended.metrics.meanArrival)} rodados, contra ${formatDistance(other.metrics.meanArrival)}`;
      const extra = recommended.metrics.total - other.metrics.total;
      reason = `Os clientes recebem antes: ${gain}. O percurso total fica ${extra < 100 ? 'praticamente igual' : `${formatDistance(extra)} maior`}${rate && extra >= 100 ? ` (cerca de ${money(extra / 1000 * rate)} de deslocamento)` : ''}.`;
    } else {
      headline = 'Siga o menor percurso.';
      reason = `É o caminho mais curto. Entregar mais cedo alongaria o total em ${formatDistance(Math.max(0, other.metrics.total - recommended.metrics.total))}.`;
    }
  }

  return (
    <div className="fixed inset-0 z-[310] flex flex-col justify-end overflow-hidden bg-black/85 backdrop-blur-sm animate-in fade-in">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Sequência da rota" className="flex max-h-[calc(100dvh-env(safe-area-inset-top)-12px)] min-h-0 flex-col overflow-hidden rounded-t-[28px] border-t border-zinc-800 bg-[#141416]">
        <header className="flex items-center gap-3 px-5 pb-3 pt-5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-500/12 text-emerald-300"><RouteIcon size={21} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-zinc-400">Ferramentas da rota</p>
            <h3 className="font-heading text-xl font-black text-zinc-50">Organizar entregas</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar sequência" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-zinc-400"><X size={20} /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-zinc-300">{routeName} · {rows.length} {rows.length === 1 ? 'parada' : 'paradas'}</span>
            <span className={`flex items-center gap-1.5 font-bold ${located === rows.length ? 'text-emerald-300' : 'text-amber-300'}`}><MapPinned size={15} aria-hidden="true" />{located}/{rows.length} localizadas</span>
          </div>
          <div role="group" aria-label="Modo de organização" className="mt-3 flex gap-1">
            {([['manual', 'Manual'], ['ligeiro', 'Com Ligeiro']] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={mode === key} disabled={busy} onClick={() => onMode(key)} className={`min-h-11 rounded-2xl px-5 text-sm font-bold ${mode === key ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400'}`}>{label}</button>)}
          </div>

          {notice}
          {stale && <div role="status" className="mt-3 rounded-2xl bg-amber-500/10 p-3 text-xs text-amber-200">A rota mudou desde a abertura. <button type="button" className="min-h-11 px-1 font-black underline" onClick={onRetry} disabled={busy}>Atualizar prévia</button></div>}

          {!smart && <p className="mt-3 flex gap-3 border-b border-zinc-800 pb-3 text-xs leading-relaxed text-zinc-400"><ListOrdered size={18} className="shrink-0 text-sky-300" aria-hidden="true" /><span><b className="text-zinc-100">Organize na ordem que preferir.</b> Use as setas para mover as paradas. Não é preciso nenhuma análise automática.</span></p>}

          {smart && busy && !plan && <p role="status" className="mt-3 text-xs text-zinc-400">Ligeiro está analisando o percurso…</p>}
          {smart && plan && recommended && <section aria-label="Recomendação do Ligeiro" className="mt-3">
            <div className="rounded-2xl bg-emerald-500/[.08] p-4">
              <p className="flex items-center gap-2 text-xs font-black text-emerald-300"><Zap size={15} aria-hidden="true" />Recomendação do Ligeiro</p>
              <p className="mt-2 text-base font-black text-zinc-50">{headline}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{reason}</p>
            </div>
            <div role="group" aria-label="Estratégia" className="mt-2 flex flex-col gap-2">{(plan.differ ? options : [recommended]).map(({ key, label, hint, order, Icon }) => {
              const active = order.join() === ids.join();
              return <button key={key} type="button" aria-pressed={active} disabled={busy || stale} onClick={() => onStrategy([...order])} className={`flex min-h-14 items-center gap-3 rounded-2xl border px-3 py-2 text-left ${active ? 'border-emerald-500/60 bg-emerald-500/10' : 'border-zinc-800'}`}>
                <Icon size={19} className={`shrink-0 ${key === 'earliest' ? 'text-emerald-300' : 'text-sky-300'}`} aria-hidden="true" />
                <span className="min-w-0 flex-1"><span className="block text-xs font-black text-zinc-100">{label}</span><span className="block text-[11px] text-zinc-400">{hint}</span></span>
                {active ? <CheckCircle2 size={18} className="shrink-0 text-emerald-300" aria-hidden="true" /> : <Circle size={18} className="shrink-0 text-zinc-600" aria-hidden="true" />}
              </button>;
            })}</div>
          </section>}

          {smart && !busy && (current && review ? <section aria-label="Comparação do percurso" className="mt-2">
            <dl className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-zinc-900/70 p-3"><dt className="text-[11px] text-zinc-400">Percurso estimado</dt><dd className={`mt-1 text-2xl font-black tabular-nums ${changed && longer ? 'text-amber-300' : 'text-zinc-100'}`}>{formatDistance(review.total)}</dd><p className="text-[11px] text-zinc-500">{changed ? `Atual: ${formatDistance(current.total)}` : 'Inclui retorno à loja'}</p></div>
              <div className="rounded-2xl bg-zinc-900/70 p-3"><dt className="text-[11px] text-zinc-400">Espera média</dt><dd className="mt-1 text-2xl font-black tabular-nums text-emerald-300">{review.meanArrivalSeconds !== null ? minutes(review.meanArrivalSeconds) : formatDistance(review.meanArrival)}</dd><p className="text-[11px] text-zinc-500">{review.meanArrivalSeconds !== null ? 'Só direção, sem trânsito nem paradas' : 'Caminho rodado até receber'}</p></div>
            </dl>
            <p className="mt-2 text-[11px] text-zinc-500">{isRoad ? 'Distância viária estimada' : 'Estimativa em linha reta'} · ida e retorno</p>
          </section> : <p role="status" className="mt-3 text-xs leading-relaxed text-zinc-400">Sem comparação: {located < rows.length ? 'há parada sem localização confirmada' : 'a origem não foi determinada'}. A ordem atual é mantida até você mudar.</p>)}

          <div className="mt-4 flex items-baseline justify-between gap-2"><h4 className="text-sm font-black text-zinc-100">Sequência de entregas</h4><span className="text-[11px] text-zinc-500">{smart ? 'Prévia inteligente' : 'Edição manual'}</span></div>
          <RouteSequenceLine originLabel={originLabel} stops={rows.map((row, index) => {
            const before = previousIds.indexOf(row.id);
            const fromPrevious = review ? review.arrivals[index] - (index ? review.arrivals[index - 1] : 0) : null;
            const fromStore = origin && row.point ? distanceMeters(origin, row.point) : null;
            const pinned = (offset: number) => { const next = rows[index + offset]; return !next || row.locked || row.urgent || next.locked || next.urgent; };
            const detail = [
              fromPrevious !== null && index ? `${formatDistance(fromPrevious)} do ponto anterior` : '',
              !row.point ? 'localização pendente' : '',
              review?.arrivalSeconds ? `chega em ~${minutes(review.arrivalSeconds[index])}` : '',
              before !== index && before >= 0 ? `era ${before + 1}ª` : '',
              row.orders > 1 ? `${row.orders} pedidos` : '',
            ].filter(Boolean).join(' · ');
            return {
              key: row.id, title: row.title, transitionName: `dfl-stop-${row.id.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
              body: <>
                {row.neighborhood && <p className="text-xs font-medium text-zinc-300 [overflow-wrap:anywhere]">{row.neighborhood}</p>}
                <p className="truncate text-[11px] text-zinc-400">{row.address}</p>
                {fromStore !== null && <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-emerald-300"><MapPin size={11} aria-hidden="true" />{row.approximatePoint ? '≈ ' : ''}{formatDistance(fromStore)} da loja <span className="font-medium text-zinc-500">em linha reta{row.approximatePoint ? ' · local aproximado' : ''}</span></p>}
                {detail && <p className="text-[11px] text-zinc-500">{detail}</p>}
                {(row.urgent || row.locked) && <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-sky-300"><Lock size={11} aria-hidden="true" />{row.urgent ? 'Urgente · posição mantida' : 'Posição fixada por você'}</p>}
              </>,
              action: smart ? undefined : <div className="flex shrink-0 flex-col justify-center gap-1">
                <button type="button" aria-label={`Subir ${row.title}`} disabled={busy || stale || pinned(-1)} onClick={() => onMove(index, -1)} className="grid h-11 w-11 place-items-center rounded-full text-zinc-200 active:bg-zinc-800 disabled:opacity-20"><ChevronUp size={19} /></button>
                <button type="button" aria-label={`Descer ${row.title}`} disabled={busy || stale || pinned(1)} onClick={() => onMove(index, 1)} className="grid h-11 w-11 place-items-center rounded-full text-zinc-200 active:bg-zinc-800 disabled:opacity-20"><ChevronDown size={19} /></button>
              </div>,
            };
          })} />

          {smart && <div className="mt-4 border-t border-zinc-800">
            <button type="button" aria-expanded={explain} onClick={() => setExplain(value => !value)} className="flex min-h-12 w-full items-center gap-2 text-left text-xs font-bold text-zinc-300"><Info size={15} className="text-zinc-500" aria-hidden="true" />Como o percurso é calculado<ChevronDown size={15} className={`ml-auto text-zinc-500 ${explain ? 'rotate-180' : ''}`} /></button>
            {explain && <p className="pb-2 text-[11px] leading-relaxed text-zinc-500">{isRoad ? 'Distâncias e tempos pelas ruas estimados pela Geoapify (modo automóvel). Não é previsão de trânsito nem garantia de trajeto de moto.' : 'Linha reta entre os pontos: a consulta pelas ruas está indisponível ou passou do limite de 10 paradas.'} “Menor percurso” soma ida e volta; “Entregas mais cedo” reduz a espera até cada pedido. Urgências e posições fixadas não se movem.</p>}
          </div>}
        </div>

        <footer className="shrink-0 border-t border-zinc-800 px-5 pb-[calc(10px+max(var(--dfl-safe-bottom),var(--dfl-native-navigation-fallback)))] pt-3">
          {smart && changed && longer && <label className="mb-2 flex min-h-11 items-center gap-2 text-xs font-bold text-amber-300"><input type="checkbox" checked={acceptLonger} onChange={event => onAcceptLonger(event.target.checked)} />Confirmo que o percurso total fica {formatDistance(review!.total - current!.total)} maior.</label>}
          {changed ? <>
            <button type="button" onClick={onApply} disabled={busy || stale || (smart && longer && !acceptLonger)} className="flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 disabled:opacity-40">
              {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" /> : <CheckCircle2 size={17} aria-hidden="true" />}
              {busy ? 'Aguarde…' : edited ? 'Aplicar sequência' : 'Aplicar ordem sugerida'}
            </button>
            <button type="button" onClick={onRestore} disabled={busy} className="mt-1 flex min-h-11 w-full items-center justify-center text-xs font-bold text-zinc-400">Restaurar prévia</button>
          </> : <button type="button" onClick={onClose} disabled={busy} className="flex min-h-12 w-full items-center justify-center rounded-2xl border border-zinc-700 text-sm font-semibold text-zinc-200 disabled:opacity-40">{busy ? 'Aguarde…' : 'Manter ordem atual'}</button>}
        </footer>
      </div>
    </div>
  );
}
