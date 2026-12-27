'use client';
import { useState } from 'react';
import { Bike, Check, ChevronRight, MapPin, Package } from 'lucide-react';
import { temporalTouch } from '@/components/ui/TemporalSelectionSheet';
import type { RouteChoice } from '@/lib/operation/routeChoice';

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Pedido que está sendo vinculado. */
export function RouteOrderCard({ title, detail, value }: { title: string; detail?: string; value?: number }) {
  return <div data-route-order className="flex items-center gap-3 rounded-2xl bg-white/[.05] px-3 py-3">
    <Package size={22} strokeWidth={1.75} className="shrink-0 text-sky-300" aria-hidden="true" />
    <span className="min-w-0 flex-1"><span className="block break-words text-sm font-bold text-zinc-50">{title}</span>
      {detail && <span className="block break-words text-xs text-zinc-400">{detail}</span>}</span>
    {value !== undefined && value > 0 && <span className="shrink-0 text-sm font-bold tabular-nums text-zinc-50">{money(value)}</span>}
  </div>;
}

/** E12: rotas como registros escolhíveis; a mesma lista no cadastro, na edição, no Site e no envio em lote. */
export function RouteChoiceList({ routes, selectedId, onPick, disabled, destinationsToggle = true }: {
  routes: readonly RouteChoice[]; selectedId: string; onPick: (id: string) => void; disabled?: boolean; destinationsToggle?: boolean;
}) {
  const [shown, setShown] = useState('');
  return <div role="radiogroup" aria-label="Rota de destino" className="space-y-2">
    {routes.map(route => {
      const active = route.id === selectedId, count = route.destinations.length;
      return <div key={route.id} data-route-choice={route.id} className={`rounded-2xl border ${active ? 'border-sky-400/70 bg-sky-500/10' : 'border-white/10 bg-white/[.03]'}`}>
        <button type="button" role="radio" aria-checked={active} disabled={disabled} onClick={() => { temporalTouch(); setShown(''); onPick(route.id); }} className="block w-full px-3 py-3 text-left">
          <span className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-500/10 text-sky-300"><Bike size={22} strokeWidth={1.75} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1"><span className="block break-words text-base font-bold text-zinc-50">{route.name}</span>
              <span className="block break-words text-xs text-zinc-400">{route.motoboy} · <span className={route.started ? 'text-amber-300' : 'text-zinc-400'}>{route.started ? 'Na rua' : 'Em montagem'}</span></span></span>
            <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border ${active ? 'border-sky-300 text-sky-300' : 'border-zinc-600'}`}>{active && <Check size={14} />}</span>
          </span>
          <span className="mt-2 flex items-start gap-2 text-xs">
            {route.area ? <><MapPin size={14} className="mt-px shrink-0 text-zinc-500" aria-hidden="true" /><span className="min-w-0 flex-1 break-words text-zinc-300">{route.area}</span></> : <span className="flex-1" />}
            <span className="shrink-0 tabular-nums text-zinc-400">{count} {count === 1 ? 'entrega' : 'entregas'}</span>
          </span>
          {route.note && <span className="mt-1 block break-words text-xs text-zinc-300">{route.note}</span>}
          {route.insertion && <span className="mt-1 block break-words text-xs text-zinc-300">{route.insertion.best && <b className="text-sky-300">Menor desvio · </b>}{route.insertion.line}</span>}
        </button>
        {destinationsToggle && active && count > 0 && <div className="px-3 pb-2">
          <button type="button" aria-expanded={shown === route.id} onClick={() => setShown(value => value === route.id ? '' : route.id)} className="flex min-h-11 items-center gap-1 text-xs font-bold text-sky-300">Ver destinos<ChevronRight size={14} className={shown === route.id ? 'rotate-90' : ''} aria-hidden="true" /></button>
          {shown === route.id && <ol className="space-y-1 text-xs text-zinc-300">{route.destinations.map((destination, index) => <li key={index} className="break-words">{index + 1}. {destination}</li>)}</ol>}
        </div>}
      </div>;
    })}
  </div>;
}
