'use client';
import { ProfileAvatar } from '@/components/customers/ProfileAvatar';

import { useEffect, useMemo, useState } from 'react';
import { Bike, CheckCircle2, ChevronDown, UserRound, Users } from 'lucide-react';
import type { Delivery, Motoboy, Route } from '@/types';
import { LazyClosedRouteCard } from '@/components/home/LazyClosedRouteCard';
import { firstValidTimestamp } from '@/lib/reports/time';
import { deliveryEconomicValue } from '@/lib/delivery-finance';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { readVisualLimit, writeVisualLimit } from '@/lib/operation/visual-session';

/**
 * Histórico fechado é secundário à execução. Renderizar dezenas de accordions
 * completos (e seus seletores Zustand) sem intenção de consulta custa caro.
 */
export function ClosedRoutesSection({
  routes,
  motoboys,
  deliveries,
  motoboyFilter,
  hideMotoboyActions=false,
  visualScope='closed-routes',
  privacy=false,
}: {
  routes: Route[];
  motoboys: Motoboy[];
  deliveries?:Delivery[];
  motoboyFilter: string | null;
  hideMotoboyActions?: boolean;
  visualScope?: string;
  privacy?: boolean;
}) {
  const [visibleLimit, setVisibleLimit] = useState(2);
  const limitKey=`${visualScope}:closed-limit`;
  useEffect(()=>setVisibleLimit(readVisualLimit(limitKey,2)),[limitKey]);
  const changeLimit=(next:number)=>{setVisibleLimit(next);writeVisualLimit(limitKey,next);};
  const expanded = visibleLimit > 2;
  const recentFirst = useMemo(() => [...routes].sort((a, b) => {
    const aTime = firstValidTimestamp(a.end_time, a.departure_time, a.created_at)?.getTime() || 0;
    const bTime = firstValidTimestamp(b.end_time, b.departure_time, b.created_at)?.getTime() || 0;
    return bTime - aTime;
  }), [routes]);
  // Renderização progressiva: histórico grande não monta todos os accordions de uma vez.
  const visibleRoutes = useMemo(() => recentFirst.slice(0, visibleLimit), [visibleLimit, recentFirst]);
  const moreCount = Math.min(10, Math.max(0, routes.length - visibleRoutes.length));
  const groups = useMemo(() => {
    const result = new Map<string, Route[]>();
    for (const route of visibleRoutes) {
      const personId=route.motoboy_id||'';
      const groupKey=personId?'id:'+personId:'legacy:'+route.id;
      const current = result.get(groupKey) || [];
      current.push(route);
      result.set(groupKey, current);
    }
    return Array.from(result.entries()).sort(([,a],[,b]) => a[0].motoboy_name.localeCompare(b[0].motoboy_name,'pt-BR'));
  }, [visibleRoutes,motoboys]);
  const motoboyById = useMemo(() => new Map(motoboys.map(item => [item.id, item])), [motoboys]);
  const showGroups = !motoboyFilter;
  const counts=useMemo(()=>{const map=new Map<string,number>();for(const d of deliveries||[]){if(d.route_id&&!isAwaitingRedelivery(d))map.set(d.route_id,(map.get(d.route_id)||0)+1);}return map;},[deliveries]);

  // DE12: valor comercial dos pedidos; rota finalizada não significa quitada.
  const values=useMemo(()=>{const map=new Map<string,number>();for(const d of deliveries||[]){if(d.route_id&&!isCancelledSiteDelivery(d)&&!isAwaitingRedelivery(d))map.set(d.route_id,(map.get(d.route_id)||0)+deliveryEconomicValue(d));}return map;},[deliveries]);
  const valueFor=(id:string)=>!deliveries||privacy?undefined:values.get(id);

  return (
    <section className="mt-2 space-y-2" aria-label="Histórico de rotas finalizadas">
      <header className="flex items-center justify-between gap-2 px-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-400"><CheckCircle2 size={16} /></span>
          <div className="min-w-0">
            <h2 className="text-xs font-black text-zinc-200">Rotas finalizadas</h2>
            <p className="text-[10px] text-zinc-500">{routes.length} concluída{routes.length === 1 ? '' : 's'}{motoboyFilter ? ` · ${motoboyFilter}` : ''}</p>
          </div>
        </div>
        {routes.length > 2 && expanded && (
          <button type="button" aria-expanded={expanded} onClick={() => changeLimit(2)} className="flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 text-[11px] font-bold text-zinc-300 active:bg-zinc-800">
            Recolher <ChevronDown size={14} className="rotate-180" />
          </button>
        )}
      </header>
      {showGroups ? groups.map(([groupKey, groupedRoutes]) => {
        const motoboy = groupKey.startsWith('id:')?motoboyById.get(groupKey.slice(3)):undefined;
        const name=motoboy?.name||groupedRoutes[0].motoboy_name;
        return (
          <div key={groupKey} className="space-y-1.5">
            <div className="flex items-center gap-1.5 px-1.5 text-zinc-500"><ProfileAvatar value={motoboy?.avatar} fallbackIcon="bike" fallbackTone="sky" size={13} className="grid h-5 w-5 shrink-0 place-items-center rounded-md"/><span className="text-[10px] font-bold">{name}</span><span className="ml-auto text-[10px] tabular-nums">{groupedRoutes.length}{expanded ? '' : groupedRoutes.length===1 ? ' recente' : ' recentes'}</span></div>
            <div className="divide-y divide-zinc-800/80 overflow-hidden rounded-[18px] bg-zinc-900/40">{groupedRoutes.map(route => <LazyClosedRouteCard grouped key={route.id} route={route} orderCount={deliveries?counts.get(route.id)||0:undefined} orderValue={valueFor(route.id)} hideMotoboyActions={hideMotoboyActions} />)}</div>
          </div>
        );
      }) : visibleRoutes.map(route => <LazyClosedRouteCard key={route.id} route={route} orderCount={deliveries?counts.get(route.id)||0:undefined} orderValue={valueFor(route.id)} hideMotoboyActions={hideMotoboyActions} />)}
      {moreCount > 0 && (
        <button type="button" onClick={() => changeLimit(visibleLimit + 10)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 text-xs font-bold text-zinc-300 active:bg-zinc-800">
          Ver mais {moreCount} rota{moreCount === 1 ? '' : 's'} · {visibleRoutes.length} de {routes.length}
          <ChevronDown size={15} />
        </button>
      )}
    </section>
  );
}
