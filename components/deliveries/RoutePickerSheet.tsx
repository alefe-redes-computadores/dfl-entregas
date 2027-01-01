'use client';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Plus, Route, Search, X, Zap } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { temporalTouch } from '@/components/ui/TemporalSelectionSheet';

import { RouteChoiceList, RouteOrderCard } from '@/components/deliveries/RouteChoiceList';
import type { RouteChoice } from '@/lib/operation/routeChoice';

export type RouteOption = RouteChoice;

/** DS22: rotas em montagem separadas das que já saíram; a escolha só vale ao confirmar. */
export function RoutePickerSheet({ routes, selectedId, auto, invalid, describedBy, linked, order, day = 'Hoje', emptyText = 'Nenhuma rota aberta hoje.', onSelect, onCreate }: {
  routes: RouteOption[]; selectedId: string; auto?: boolean; invalid?: boolean; describedBy?: string;
  /** Vínculo atual que não pode mais ser escolhido (rota fechada): aparece na linha, fora da lista. */
  linked?: { name: string; motoboy: string }; emptyText?: string;
  /** Pedido em vinculação, mostrado no topo da escolha. */
  order?: { title: string; detail?: string; value?: number };
  day?: string;
  onSelect: (id: string) => void; onCreate?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const panel = useRef<HTMLElement>(null), close = useRef<HTMLButtonElement>(null);
  const dismiss = () => setOpen(false);
  useOperationalDialog(panel, dismiss, { enabled: open, priority: 340, initialFocus: close });
  const selected = routes.find(route => route.id === selectedId);
  const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
  const query = normalize(search.trim());
  const visible = query ? routes.filter(route => normalize(route.name + ' ' + route.motoboy).includes(query)) : routes;
  const chosen = routes.find(route => route.id === draft);
  const groups = [['Em montagem', visible.filter(route => !route.started)], ['Na rua', visible.filter(route => route.started)]] as const;

  return <>
    <button type="button" aria-label="Selecionar rota" aria-haspopup="dialog" aria-expanded={open} aria-invalid={invalid} aria-describedby={describedBy}
      onClick={() => { temporalTouch(); setDraft(selectedId); setSearch(''); setOpen(true); }}
      className={`flex min-h-14 w-full items-center gap-3 py-1 text-left ${invalid ? 'rounded-2xl border border-red-400 bg-red-500/5 px-3' : ''}`}>
      <Route size={21} className="shrink-0 text-emerald-300" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block break-words text-base font-bold text-zinc-50">{selected?.name || linked?.name || 'Selecionar rota'}</span>
        {!selected && linked && <span className="block text-xs text-zinc-400">{linked.motoboy} · vínculo histórico</span>}
        {!selected && !linked && <span className="block text-xs text-zinc-400">Priorizar rotas em montagem</span>}
        {selected && <span className="block text-xs text-zinc-400">{auto ? 'Selecionada automaticamente · ' : ''}{selected.motoboy} · {selected.started ? 'Na rua' : 'Montando'}</span>}
      </span>
      <ChevronRight size={18} className="shrink-0 text-zinc-400" aria-hidden="true" />
    </button>
    {open && typeof document !== 'undefined' && createPortal(
      <div className="fixed inset-0 z-[340] flex items-end justify-center bg-black/75" onClick={dismiss}>
        <section ref={panel} role="dialog" aria-modal="true" aria-label="Vincular à rota" onClick={event => event.stopPropagation()}
          className="flex max-h-[calc(100dvh-24px)] w-full max-w-md flex-col gap-3 overflow-y-auto overscroll-contain rounded-t-[28px] bg-zinc-900 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-zinc-50">Vincular à rota</h2>
            <button ref={close} type="button" aria-label="Fechar" onClick={dismiss} className="grid h-11 w-11 place-items-center rounded-full text-zinc-300"><X size={20} /></button>
          </div>
          <p className="-mt-2 text-xs text-zinc-400">Selecione uma rota aberta para este pedido.</p>
          {order && <RouteOrderCard {...order} />}
          {routes.length > 0 && <div className="flex items-baseline justify-between gap-2"><h3 className="text-sm font-bold text-zinc-50">Rotas disponíveis</h3><span className="text-xs tabular-nums text-zinc-400">{day} · {routes.length} {routes.length === 1 ? 'aberta' : 'abertas'}</span></div>}
          {routes.length > 3 && <label className="flex min-h-11 items-center gap-2 rounded-2xl bg-zinc-800/70 px-3"><Search size={16} className="text-zinc-500" aria-hidden="true" />
            <input aria-label="Buscar rota" value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar rota ou motoboy" className="min-w-0 flex-1 bg-transparent text-sm text-zinc-100 outline-none" /></label>}
          {groups.map(([title, list]) => list.length > 0 && <div key={title} role="group" aria-label={title} className="space-y-2">
            {groups.every(group => group[1].length > 0) && <h4 className="text-xs font-bold text-zinc-400">{title}</h4>}
            <RouteChoiceList routes={list} selectedId={draft} onPick={setDraft} />
          </div>)}
          {routes.some(route => route.insertion) && <p className="text-[11px] leading-relaxed text-zinc-500">A distância é em linha reta, não o trajeto. Confira carga, horário e urgência; a escolha é sua.</p>}
          {!visible.length && <p className="text-xs text-zinc-500">{routes.length ? 'Nenhuma rota encontrada.' : emptyText}</p>}
          {routes.length > 0 && routes.every(route => route.started) && <p className="flex gap-2 rounded-2xl bg-amber-500/[.08] p-3 text-xs text-zinc-300"><Zap size={16} className="shrink-0 text-amber-300" aria-hidden="true" /><span><b className="text-amber-300">Ligeiro</b> · Todas as rotas abertas já saíram. Confira se o motoboy pode receber mais uma entrega.</span></p>}
          {onCreate && <button type="button" onClick={() => { dismiss(); onCreate(); }} className="flex min-h-11 w-full items-center justify-center gap-2 text-sm font-bold text-sky-300"><Plus size={16} aria-hidden="true" />Criar nova rota</button>}
          <button type="button" disabled={!chosen} onClick={() => { if (!chosen) return; temporalTouch(); onSelect(chosen.id); dismiss(); }} className="min-h-12 w-full shrink-0 rounded-2xl bg-sky-400 text-sm font-black text-zinc-950 disabled:opacity-40">{chosen ? `Vincular à ${chosen.name}` : 'Escolha uma rota'}</button>
        </section>
      </div>, document.body)}
  </>;
}
