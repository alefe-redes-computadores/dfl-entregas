'use client';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck, X } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { temporalTouch } from '@/components/ui/TemporalSelectionSheet';
import { RouteChoiceList } from '@/components/deliveries/RouteChoiceList';
import { DeliveryOriginBadge, deliveryShortChannel } from '@/components/deliveries/DeliveryOriginBadge';
import type { RouteChoice } from '@/lib/operation/routeChoice';
import type { DeliveryChannel } from '@/lib/delivery-presentation';
import type { FulfillmentMode } from '@/types';

export type InboxBatchItem = { id: string; label: string; channel: DeliveryChannel; mode: FulfillmentMode; value: number; destination: string; dayKey?: string };

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const modeLabel: Record<FulfillmentMode, string> = { delivery: 'Entrega DFL', pickup: 'Retirada', counter: 'Balcão', external_delivery: 'Entrega da plataforma' };

/** CI-R15-05: conferência do conjunto; uma rota para todos, ou outra por pedido quando precisar. */
export function InboxBatchSheet({ items, routes, progress, today, onClose, onConfirm, onCreateRoute }: {
  items: InboxBatchItem[]; routes: RouteChoice[]; progress: { done: number; total: number } | null; today?: string;
  onClose: () => void; onConfirm: (orders: { id: string; routeId: string }[]) => void; onCreateRoute: () => void;
}) {
  const [common, setCommon] = useState(() => routes.length === 1 ? routes[0].id : '');
  const [own, setOwn] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState('');
  const [crossDayAccepted, setCrossDayAccepted] = useState(false);
  const panel = useRef<HTMLElement>(null), close = useRef<HTMLButtonElement>(null);
  const busy = Boolean(progress);
  const dismiss = () => { if (!busy) onClose(); };
  useOperationalDialog(panel, dismiss, { priority: 320, initialFocus: close });

  const known = (id: string) => routes.some(route => route.id === id);
  const routeOf = (item: InboxBatchItem) => item.mode !== 'delivery' ? '' : known(own[item.id]) ? own[item.id] : known(common) ? common : '';
  const delivering = items.filter(item => item.mode === 'delivery');
  const missing = delivering.filter(item => !routeOf(item)).length;
  const previousDayItems = today ? items.filter(item => item.dayKey && item.dayKey !== today) : [];
  const needsCrossDayAck = previousDayItems.length > 0 && !crossDayAccepted;
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const channels = [...new Set(items.map(item => item.channel))];
  const count = `${items.length} ${items.length === 1 ? 'entrega' : 'entregas'}`;

  if (typeof document === 'undefined') return null;
  return createPortal(<div className="fixed inset-0 z-[320] flex items-end justify-center bg-black/75" onClick={dismiss}>
    <section ref={panel} role="dialog" aria-modal="true" aria-label={`Lançar ${count}`} onClick={event => event.stopPropagation()}
      className="flex max-h-[calc(100dvh-24px)] w-full max-w-md flex-col rounded-t-[28px] bg-zinc-900">
      <div className="flex items-center justify-between gap-2 px-4 pt-3">
        <h2 className="text-lg font-bold text-zinc-50">Lançar {count}</h2>
        <button ref={close} type="button" aria-label="Fechar" disabled={busy} onClick={dismiss} className="grid h-11 w-11 place-items-center rounded-full text-zinc-300 disabled:opacity-40"><X size={20} /></button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pb-3">
        <p className="text-xs text-zinc-400">{channels.map(channel => `${deliveryShortChannel(channel)} ${items.filter(item => item.channel === channel).length}`).join(' · ')} · <span className="font-bold tabular-nums text-zinc-100">{money(total)}</span></p>

        {previousDayItems.length > 0 && (
          <div role="alert" data-cross-day-warning className="space-y-2 rounded-2xl border border-amber-500/30 bg-amber-500/[.08] p-3 text-xs text-amber-100">
            <p className="font-bold text-amber-200">
              {previousDayItems.length === 1
                ? '1 pedido é de data anterior.'
                : `${previousDayItems.length} pedidos são de datas anteriores.`}
            </p>
            <p className="text-amber-100/85">
              O identificador comercial original é preservado, mas o lançamento entra na operação de hoje ({today}). Confira antes de confirmar.
            </p>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-amber-200">
              <input
                type="checkbox"
                checked={crossDayAccepted}
                disabled={busy}
                onChange={event => setCrossDayAccepted(event.target.checked)}
                className="h-4 w-4 accent-amber-400"
              />
              Confirmo lançar na operação de hoje
            </label>
          </div>
        )}

        {delivering.length > 0 && <div className="space-y-2">
          <h3 className="text-sm font-bold text-zinc-50">Vincular à rota</h3>
          {routes.length > 0
            ? <RouteChoiceList routes={routes} selectedId={common} disabled={busy} destinationsToggle={false} onPick={id => { setCommon(id); setOwn({}); setEditing(''); }} />
            : <p className="text-xs text-zinc-400">Nenhuma rota aberta hoje.</p>}
          <button type="button" disabled={busy} onClick={onCreateRoute} className="min-h-11 text-xs font-bold text-sky-300 disabled:opacity-40">Criar nova rota</button>
        </div>}

        <ul className="divide-y divide-white/[.07]">
          {items.map(item => {
            const routeId = routeOf(item), route = routes.find(entry => entry.id === routeId);
            const isOld = Boolean(today && item.dayKey && item.dayKey !== today);
            return <li key={item.id} data-batch-item={item.id} className="py-2">
              <div className="flex items-center gap-3">
                <DeliveryOriginBadge channel={item.channel} size="compact" />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-zinc-100">{item.label}</span>
                  <span className="block truncate text-xs text-zinc-400">
                    {item.mode === 'delivery' ? item.destination : modeLabel[item.mode]}
                    {isOld ? ` · Origem ${item.dayKey}` : ''}
                  </span></span>
                <span className="shrink-0 text-sm font-bold tabular-nums text-zinc-100">{money(item.value)}</span>
              </div>
              {item.mode === 'delivery' && routes.length > 1 && <button type="button" disabled={busy} aria-expanded={editing === item.id}
                onClick={() => { temporalTouch(); setEditing(value => value === item.id ? '' : item.id); }}
                className="flex min-h-11 w-full items-center justify-between gap-2 pl-11 text-xs">
                <span className={route ? 'truncate text-zinc-300' : 'text-amber-300'}>{route ? route.name : 'Sem rota'}</span><span className="shrink-0 font-bold text-sky-300">Outra rota</span>
              </button>}
              {editing === item.id && <RouteChoiceList routes={routes} selectedId={routeId} disabled={busy} destinationsToggle={false}
                onPick={id => { setOwn(value => ({ ...value, [item.id]: id })); setEditing(''); }} />}
            </li>;
          })}
        </ul>
        <p className="flex gap-2 text-xs text-zinc-400"><ShieldCheck size={16} className="shrink-0 text-emerald-300" aria-hidden="true" />Cada pedido só sai da Caixa depois de confirmado. O lote não envia mensagem ao cliente.</p>
      </div>
      <div className="space-y-1 border-t border-white/[.07] px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        {missing > 0 && <p role="status" className="text-xs text-amber-300">{missing === 1 ? 'Escolha a rota de 1 pedido.' : `Escolha a rota de ${missing} pedidos.`}</p>}
        <button type="button" data-batch-confirm disabled={busy || missing > 0 || needsCrossDayAck || !items.length} onClick={() => { temporalTouch(); onConfirm(items.map(item => ({ id: item.id, routeId: routeOf(item) }))); }}
          className="min-h-12 w-full rounded-2xl bg-emerald-500 text-sm font-black text-zinc-950 disabled:bg-zinc-800 disabled:text-zinc-500">
          {progress ? `Confirmando ${Math.min(progress.done + 1, progress.total)} de ${progress.total}…` : `Confirmar lançamento de ${count}`}
        </button>
        <button type="button" disabled={busy} onClick={dismiss} className="min-h-11 w-full text-xs font-bold text-zinc-300 disabled:opacity-40">Voltar à seleção</button>
      </div>
    </section>
  </div>, document.body);
}
