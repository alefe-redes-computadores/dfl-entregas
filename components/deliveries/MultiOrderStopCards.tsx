'use client';
import { CheckCircle2, CircleDashed, MapPin, Pencil, Trash2, Zap } from 'lucide-react';

export type StopOrder = { id: string; orderId: string; ifoodId: string };

/** DS47: uma parada física, cada pedido com a própria identidade. */
export function MultiOrderStopCards({ orders, activeId, onEdit, onRemove, separateStops = false }: {
  /** Algum pedido do lançamento tem outro endereço: vira parada própria. */
  separateStops?: boolean;
  orders: StopOrder[]; activeId: string; onEdit: (id: string) => void; onRemove: (id: string) => void;
}) {
  return <section aria-label="Pedidos na mesma parada" className="space-y-2">
    <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-50"><MapPin size={18} className="text-orange-300" aria-hidden="true" />{separateStops ? 'Pedidos deste lançamento' : 'Pedidos no mesmo destino'}</h2>
    <p className="text-[11px] text-zinc-400">{orders.length} {orders.length === 1 ? 'pedido' : 'pedidos'} · {separateStops ? 'endereços diferentes viram paradas separadas' : 'uma entrega física, identidades distintas'}. Salve todos no final.</p>
    <div role="tablist" aria-label="Alternar pedido da parada" className="space-y-2">
      {orders.map((order, index) => {
        const complete = order.orderId.length >= 4 && order.ifoodId.length === 8;
        const active = order.id === activeId;
        const name = '#' + (order.orderId || `Pedido ${index + 1}`);
        return <div key={order.id} className={`rounded-2xl p-3 ${active ? 'bg-violet-500/10 ring-1 ring-violet-400/50' : 'bg-zinc-900/70'}`}>
          <button type="button" role="tab" aria-selected={active} aria-label={name} onClick={() => onEdit(order.id)} className="block w-full text-left">
            <span className="flex justify-between gap-2 text-xs"><b className="text-red-400">iFood</b><span className="text-zinc-400">{index === 0 ? 'Pedido principal' : 'Pedido adicional'}</span></span>
            <span className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-zinc-500">
              <span>Número<strong className="block text-base font-black tabular-nums text-zinc-50">{order.orderId || '—'}</strong></span>
              <span>ID do pedido<strong className="block text-base font-black tabular-nums text-zinc-50">{order.ifoodId || '—'}</strong></span>
            </span>
          </button>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className={`flex items-center gap-1.5 text-xs ${complete ? 'text-emerald-300' : 'text-zinc-400'}`}>{complete ? <CheckCircle2 size={14} aria-hidden="true" /> : <CircleDashed size={14} aria-hidden="true" />}{complete ? 'Formato completo' : 'Identificação incompleta'}</span>
            <span className="flex">
              <button type="button" aria-label={'Editar ' + name} onClick={() => onEdit(order.id)} className="grid h-11 w-11 place-items-center rounded-full text-zinc-200"><Pencil size={16} /></button>
              {index > 0 && <button type="button" aria-label={'Excluir ' + name} onClick={() => onRemove(order.id)} className="grid h-11 w-11 place-items-center rounded-full text-zinc-400"><Trash2 size={16} /></button>}
            </span>
          </div>
        </div>;
      })}
    </div>
    <p className="flex gap-2 rounded-2xl bg-amber-500/[.07] p-3 text-xs text-zinc-300"><Zap size={15} className="shrink-0 text-amber-300" aria-hidden="true" /><span><b className="text-amber-300">Ligeiro</b> · Valores, pagamentos, identificadores e histórico ficam separados em cada pedido.</span></p>
  </section>;
}
