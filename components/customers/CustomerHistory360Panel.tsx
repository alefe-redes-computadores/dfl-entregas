'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { readAccordionFlag, writeAccordionFlag } from '@/lib/operation/visual-session';
import { Bike, CalendarClock, ChevronDown, Clock3, History, Package, Route as RouteIcon, UserRound } from 'lucide-react';
import type { Delivery, Motoboy, Route } from '@/types';
import { customerOrderTimeline360 } from '@/lib/customer-order-timeline-360';

const dateLabel = (iso:string) => new Intl.DateTimeFormat('pt-BR', {
  timeZone:'America/Sao_Paulo', dateStyle:'short', timeStyle:'short',
}).format(new Date(iso));

/**
 * R85 — painel de BI relacional sobre os registros existentes.
 * Nenhum request, banco, autorizações novas, mutação ou disparo WhatsApp.
 */
export function CustomerHistory360Panel({deliveries,routes,motoboys}:{
  deliveries: readonly Delivery[];
  routes: readonly Route[];
  motoboys: readonly Motoboy[];
}) {
  const router=useRouter();
  const panel=useRef<HTMLElement>(null);
  useEffect(()=>{panel.current?.querySelectorAll<HTMLDetailsElement>('details[data-history-key]').forEach(el=>{const key=el.dataset.historyKey;if(key)el.open=readAccordionFlag(key)??false;});},[deliveries]);
  if (!deliveries.length) return null;
  const routeById = new Map(routes.map(row=>[row.id,row]));
  const motoboyById = new Map(motoboys.map(row=>[row.id,row]));
  return <section ref={panel} aria-label="Histórico operacional 360" className="rounded-[24px] border border-sky-500/20 bg-zinc-900/45 p-3.5">
    <header className="mb-3 flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-500/10 text-sky-300"><History size={19}/></span>
      <div>
        <h2 className="text-sm font-black text-zinc-100">Histórico operacional 360</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">Preparo, saída e entrega com registros verificáveis, rota e responsável físico.</p>
      </div>
    </header>
    <div className="space-y-2">
      {deliveries.slice(0,5).map((delivery)=>{
        const route=routeById.get(delivery.route_id);
        const motoboy=route?.motoboy_id ? motoboyById.get(route.motoboy_id) : undefined;
        const events=customerOrderTimeline360(delivery,route);
        const code=delivery.order_id || delivery.external_order_id || delivery.ifood_id || delivery.id.slice(0,8);
        return <details key={delivery.id} data-history-key={`client-timeline:${delivery.id}`} onToggle={e=>writeAccordionFlag(`client-timeline:${delivery.id}`,e.currentTarget.open)} className="group rounded-2xl border border-zinc-800 bg-zinc-950/50 p-3" >
          <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 text-left">
            <Package size={16} className="shrink-0 text-amber-300"/>
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-zinc-100">Pedido {code}</p>
              <p className="text-[10px] text-zinc-500">{delivery.completed?'Concluído':'Em andamento'} · {events.length} {events.length===1?'registro':'registros'}</p></div>
            <ChevronDown size={16} className="shrink-0 text-zinc-500 transition-transform group-open:rotate-180"/>
          </summary>
          <div className="mt-3 space-y-3 border-t border-zinc-800 pt-3">
            {route ? <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
              <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(`/rotas/details?id=${encodeURIComponent(route.id)}`,true))} className="flex min-h-9 items-center gap-2 text-xs font-bold text-sky-300">
                <RouteIcon size={16}/> {route.name || 'Rota vinculada'} <span className="ml-auto text-[10px]">Abrir rota</span>
              </button>
              {motoboy ? <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(`/motoboys/details?id=${encodeURIComponent(motoboy.id)}`,true))} className="mt-1 flex min-h-9 items-center gap-2 text-xs font-bold text-emerald-300">
                <Bike size={16}/><span className="min-w-0 flex-1 truncate">{motoboy.name}</span><span className="text-[10px]">Ver entregador</span>
              </button> :
              <p className="mt-1 flex items-center gap-2 text-[11px] text-zinc-400"><UserRound size={14}/> {route.motoboy_name || 'Motoboy não identificado'} · vínculo por ID indisponível</p>}
              {route.started_by_name&&<p className="mt-2 text-[10px] text-zinc-500">Saída da rota confirmada por {route.started_by_name} (quando registrado)</p>}
            </div>:<p className="text-[11px] text-zinc-500">Sem rota operacional vinculada.</p>}
            {events.length ? <ol className="space-y-2" aria-label="Etapas confirmadas">
              {events.map(item=><li key={item.id} className="flex items-center gap-2.5 text-[11px]"><Clock3 size={13} className="shrink-0 text-emerald-400"/><span className="min-w-0 flex-1 text-zinc-200">{item.label}</span><time className="shrink-0 text-[10px] tabular-nums text-zinc-500" dateTime={item.at}>{dateLabel(item.at)}</time></li>)}
            </ol>:<p className="flex items-center gap-2 text-xs text-zinc-500"><CalendarClock size={15}/> Sem horários operacionais confiáveis.</p>}
            {delivery.completed && !delivery.completed_at && <p className="text-[10px] text-amber-200">Concluído, mas o horário da baixa não consta no registro atual.</p>}
            <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(delivery.id)}`,true))} className="flex min-h-10 items-center justify-center rounded-xl border border-sky-500/25 bg-sky-500/[.06] text-[11px] font-black text-sky-300">Abrir ficha detalhada do pedido</button>
            <p className="text-[10px] leading-relaxed text-zinc-500">A saída de uma rota não prova, isoladamente, a saída individual do pedido. Etapas sem evidência não são inferidas.</p>
          </div>
        </details>;
      })}
    </div>
  </section>;
}
