'use client';

import type { ReactNode } from 'react';
import { Bike, Check, ChevronRight, Plus, User } from 'lucide-react';
import { PremiumEmptyState } from '@/components/ui/premium';
import { MoneyDraftInput } from '@/components/routes/MoneyDraftInput';
import { TeamMemberPicker } from '@/components/team/TeamMemberPicker';
import { openRoutesLabel, splitOpenRoutes } from '@/lib/operation/open-routes';
import { useAppStore } from '@/store/useAppStore';
import type { Motoboy, TeamMember } from '@/types';

export const ROUTE_SUBMIT_CLASS = 'flex h-14 w-full items-center justify-center rounded-2xl bg-amber-400 font-black text-zinc-950 active:scale-[0.98] disabled:opacity-50';

/** Campos únicos da rota: criar e editar compartilham ordem, componentes e carga de cada motoboy. */
export function RouteFields({ todayKey, currentRouteId, name, onName, nameExtra, motoboys, motoboyId, onMotoboy, onAddDriver, emptyAction, riderExtra, assemblyId, assemblyName, onAssembly, onClearAssembly, change, onChange }: {
  todayKey: string; currentRouteId?: string; name: string; onName: (value: string) => void; nameExtra?: ReactNode;
  motoboys: Motoboy[]; motoboyId: string; onMotoboy: (id: string) => void; onAddDriver: () => void; emptyAction?: ReactNode; riderExtra?: ReactNode;
  assemblyId?: string; assemblyName?: string; onAssembly: (member: TeamMember) => void; onClearAssembly: () => void;
  change: string; onChange: (value: string) => void;
}) {
  const allRoutes = useAppStore((state) => state.routes);
  const allDeliveries = useAppStore((state) => state.deliveries);
  const riders = motoboys.map((mb) => {
    const { all, onDate } = splitOpenRoutes(allRoutes.filter((r) => r.motoboy_id === mb.id && r.id !== currentRouteId), todayKey);
    const ids = new Set(all.map((r) => r.id));
    const stops = allDeliveries.filter((d) => ids.has(d.route_id) && !d.completed && !d.operational_dismissed_at).length;
    return { mb, all, load: all.length ? `${openRoutesLabel(onDate.length, all.length - onDate.length)} · ${stops} ${stops === 1 ? 'pedido' : 'pedidos'}` : currentRouteId ? 'Sem outra rota aberta' : 'Sem rota aberta' };
  });
  const field = 'h-14 w-full rounded-full border border-zinc-700 bg-transparent px-5 text-zinc-100 placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none';
  const label = 'mb-2 block text-xs font-semibold text-zinc-400';
  return <>
    <div>
      <label htmlFor="dfl-route-name" className={label}>Nome da rota*</label>
      <input id="dfl-route-name" type="text" placeholder="Nome ou identificação" value={name} onChange={(event) => onName(event.target.value)} className={field} required />
      {nameExtra}
    </div>
    <div role="group" aria-label="Motoboy">
      <p className={label}>Motoboy*</p>
      {riders.length > 0 ? (
        <div className="space-y-2">
          {riders.map(({ mb, all, load }) => { const active = motoboyId === mb.id; return (
            <button key={mb.id} type="button" onClick={() => onMotoboy(mb.id)} aria-pressed={active}
              className={`flex min-h-16 w-full items-center gap-3 rounded-2xl px-4 py-2 text-left active:scale-[.99] ${active ? 'bg-sky-500/10 ring-1 ring-sky-400/50' : 'bg-zinc-900/70'}`}>
              <Bike size={22} className={'shrink-0 ' + (all.length ? 'text-amber-300' : 'text-emerald-300')} aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words text-sm font-bold text-zinc-100">{mb.name}<span data-ligeiro-load className="block text-xs font-semibold text-zinc-500">{load}</span></span>
              {active ? <Check size={20} className="shrink-0 text-sky-300" aria-hidden="true" /> : <ChevronRight size={18} className="shrink-0 text-zinc-500" aria-hidden="true" />}
            </button>); })}
        </div>
      ) : (
        <PremiumEmptyState compact icon={<User size={21}/>} title="Nenhum motoboy ativo" action={emptyAction}/>
      )}
      <button type="button" onClick={onAddDriver} className="mt-1 flex min-h-11 items-center gap-2 text-xs font-bold text-sky-300 active:scale-95"><Plus size={15} />Cadastrar motoboy</button>
    </div>
    {riderExtra}
    <div>
      <p className={label}>Responsável pela montagem (opcional)</p>
      <TeamMemberPicker title="Quem montou esta rota?" explicitOnly value={assemblyId} historicalName={assemblyName} onChange={onAssembly} onClear={onClearAssembly}/>
    </div>
    <div>
      <p className={label}>Troco inicial (opcional)</p>
      <MoneyDraftInput value={change} onChange={onChange} ariaLabel="Dinheiro físico entregue ao motoboy na saída" />
      <p className="mt-1.5 text-[11px] text-zinc-500">Somente o dinheiro entregue ao motoboy na saída.</p>
    </div>
  </>;
}
