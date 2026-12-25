'use client';
import { useState } from 'react';
import { Route as RouteIcon } from 'lucide-react';
import type { Delivery, Route } from '@/types';
import { FilterSheet } from '@/components/ui/FilterSheet';
import { batchTargets } from '@/lib/operation/batch-route';
import { useAppStore } from '@/store/useAppStore';
import { toast } from '@/lib/operational-toast';

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Envia vários pedidos sem rota para a mesma rota, um a um, com as proteções da troca individual. */
export function BatchRouteBar({ eligible, routes, day, privacy }: { eligible: Delivery[]; routes: Route[]; day: string; privacy: boolean }) {
  const updateDelivery = useAppStore(state => state.updateDelivery);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [routeId, setRouteId] = useState('');
  const [busy, setBusy] = useState(false);
  const targets = batchTargets(routes, day);
  const selected = eligible.filter(item => picked.includes(item.id));
  const target = targets.find(item => item.id === routeId) || (targets.length === 1 ? targets[0] : undefined);
  if (!open && (eligible.length < 2 || !targets.length)) return null;

  const close = () => { if (!busy) { setOpen(false); setPicked([]); } };
  const send = async () => {
    if (busy || !target || !selected.length) return;
    setBusy(true);
    let done = 0; const failed: string[] = []; let reason = '';
    for (const delivery of selected) {
      try { await updateDelivery(delivery.id, { route_id: target.id }, undefined, delivery.updated_at ?? null); done += 1; }
      catch (error) { failed.push(delivery.id); reason ||= error instanceof Error ? error.message : 'Não foi possível mover o pedido.'; }
    }
    setBusy(false);
    // Quem falhou continua marcado para nova tentativa; quem entrou na rota sai da lista sozinho.
    setPicked(failed);
    if (done) toast.success(`${done} ${done === 1 ? 'pedido adicionado' : 'pedidos adicionados'} à ${target.name}.`);
    if (failed.length) toast.error(`${failed.length} ${failed.length === 1 ? 'pedido não entrou' : 'pedidos não entraram'}: ${reason}`);
    else setOpen(false);
  };

  return <>
    <button type="button" onClick={() => setOpen(true)} className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-sky-500/[.08] px-4 text-left text-sm font-bold text-sky-200">
      <RouteIcon size={18} aria-hidden="true" />
      <span className="flex-1">{eligible.length} sem rota · selecionar vários</span>
    </button>
    {open && <FilterSheet title="Adicionar à rota" closeLabel="Fechar seleção" headerIcon={<RouteIcon size={18} />} onClose={close}>
      <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
        <span aria-live="polite">{selected.length} de {eligible.length} {eligible.length === 1 ? 'pedido' : 'pedidos'}{selected.length ? ` · ${money(selected.reduce((sum, item) => sum + Number(item.value || 0), 0))}` : ''}</span>
        <button type="button" disabled={busy} onClick={() => setPicked(selected.length === eligible.length ? [] : eligible.map(item => item.id))} className="min-h-11 px-2 font-bold text-sky-300">{selected.length === eligible.length ? 'Limpar' : 'Marcar todos'}</button>
      </div>
      <ul className="max-h-[36vh] divide-y divide-white/[.07] overflow-y-auto">
        {eligible.map(item => <li key={item.id}><label className="flex min-h-14 items-center gap-3 py-2">
          <input type="checkbox" disabled={busy} checked={picked.includes(item.id)} onChange={event => setPicked(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))} className="h-5 w-5 shrink-0 accent-sky-400" />
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-zinc-100">{privacy ? 'Cliente' : item.customer_name || 'Cliente não informado'}</span><span className="block truncate text-[11px] text-zinc-500">{privacy ? 'Endereço oculto' : item.address_string || 'Sem endereço'}</span></span>
          <span className="shrink-0 text-xs font-bold tabular-nums text-zinc-300">{money(Number(item.value || 0))}</span>
        </label></li>)}
      </ul>
      {targets.length > 1 && <div role="radiogroup" aria-label="Rota de destino" className="flex flex-wrap gap-2">
        {targets.map(route => <button key={route.id} type="button" role="radio" aria-checked={target?.id === route.id} disabled={busy} onClick={() => setRouteId(route.id)} className={'min-h-11 rounded-xl border px-3 text-xs font-bold ' + (target?.id === route.id ? 'border-sky-400/40 bg-sky-500/15 text-sky-100' : 'border-zinc-800 text-zinc-300')}>{route.name}</button>)}
      </div>}
      <button type="button" disabled={busy || !selected.length || !target} aria-busy={busy} onClick={() => void send()} className="min-h-12 w-full rounded-xl bg-sky-400 px-3 text-sm font-black text-zinc-950 disabled:opacity-40">
        {busy ? 'Adicionando…' : target ? `Adicionar ${selected.length || ''} à ${target.name}`.replace('  ', ' ') : 'Escolha a rota'}
      </button>
    </FilterSheet>}
  </>;
}
