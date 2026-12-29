'use client';

import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BadgeCheck, CalendarClock, Check, TriangleAlert } from 'lucide-react';
import type { Delivery } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { isSuperadminUid } from '@/lib/access/roles';
import { completionReceiptPatch } from '@/lib/delivery-finance';
import { brl, canReceiveLater, limitCheck, type LimitCheck } from '@/lib/operation/receivables';

export type ReceiveChoice = 'now' | 'later' | 'later-exception';

/** Marcador enviado na conclusão; autor, horário e conferência do limite são preenchidos pela loja de dados. */
export function receiveLaterPatch(delivery: Delivery, choice: ReceiveChoice): Partial<Delivery> {
  if (choice === 'now') return {};
  return { deferred_payment: { at: '', actor_uid: '', customer_id: delivery.customer_id, receipts: [],
    ...(choice === 'later-exception' ? { limit_override: { at: '', actor_uid: '', limit_cents: 0, balance_before_cents: 0, order_cents: 0 } } : {}) } };
}

/** Antes de concluir, diz que a baixa registra o recebimento (em qualquer tela que conclua). */
export function CompletionReceiptNote({ deliveries }: { deliveries: ReadonlyArray<Delivery | null | undefined> }) {
  if (!deliveries.some(item => item && !item.completed && completionReceiptPatch(item, ''))) return null;
  return <p data-completion-receipt className="flex items-center gap-2 px-1 py-1 text-xs text-zinc-500 dark:text-zinc-400">
    <BadgeCheck size={15} aria-hidden="true" className="shrink-0 text-emerald-600 dark:text-emerald-300" />Concluir registra o pagamento como recebido.</p>;
}

/** Na conclusão: o recebimento normal é o padrão; "Receber depois" só existe para cliente autorizado. */
export function ReceiveLaterChoice({ delivery, value, onChange, disabled, onAdjustLimit }: {
  delivery: Delivery; value: ReceiveChoice; onChange: (value: ReceiveChoice) => void; disabled?: boolean; onAdjustLimit: () => void;
}) {
  const uid = useAppStore(state => state.user?.uid);
  const customer = useAppStore(state => state.customers.find(item => item.id === delivery.customer_id));
  const deliveries = useAppStore(state => state.deliveries);
  const [over, setOver] = useState<LimitCheck | null>(null);
  if (delivery.completed) return null;
  if (!isSuperadminUid(uid) || !canReceiveLater(customer, delivery)) {
    return <CompletionReceiptNote deliveries={[delivery]} />;
  }
  const chooseLater = () => {
    const check = limitCheck(customer!, delivery, deliveries);
    if (check && check.overCents > 0) setOver(check); else onChange('later');
  };
  const option = (selected: boolean, title: string, note: string, Icon: typeof BadgeCheck, pick: () => void) =>
    <button type="button" role="radio" aria-checked={selected} disabled={disabled} onClick={pick}
      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left disabled:opacity-50 ${selected ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-zinc-200 dark:border-white/[.08]'}`}>
      <Icon size={18} aria-hidden="true" className={`shrink-0 ${selected ? 'text-emerald-600 dark:text-emerald-300' : 'text-zinc-400'}`} />
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</span><span className="block text-xs text-zinc-500 dark:text-zinc-400">{note}</span></span>
      {selected && <Check size={16} aria-hidden="true" className="shrink-0 text-emerald-600 dark:text-emerald-300" />}
    </button>;
  return <div role="radiogroup" aria-label="Recebimento deste pedido" data-receive-later className="space-y-2">
    {option(value === 'now', 'Pagamento recebido', 'Registrado automaticamente ao concluir', BadgeCheck, () => onChange('now'))}
    {option(value !== 'now', 'Receber depois', value === 'later-exception' ? 'Autorizado somente para este pedido' : 'Fica no saldo da ficha deste cliente', CalendarClock, chooseLater)}
    {over && <LimitDialog check={over} onClose={() => setOver(null)}
      onException={() => { setOver(null); onChange('later-exception'); }}
      onNormal={() => { setOver(null); onChange('now'); }}
      onAdjust={() => { setOver(null); onAdjustLimit(); }} />}
  </div>;
}

function LimitDialog({ check, onException, onNormal, onAdjust, onClose }: { check: LimitCheck; onException: () => void; onNormal: () => void; onAdjust: () => void; onClose: () => void }) {
  const panel = useRef<HTMLElement>(null);
  useOperationalDialog(panel, onClose, { priority: 340 });
  const line = (label: string, cents: number) => <p className="flex items-center justify-between gap-3 py-1.5 text-sm"><span className="text-zinc-500 dark:text-zinc-400">{label}</span><span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{brl(cents)}</span></p>;
  if (typeof document === 'undefined') return null;
  return createPortal(<div className="fixed inset-0 z-[340] flex items-end justify-center bg-black/70" onClick={onClose}>
    <section ref={panel} role="alertdialog" aria-modal="true" aria-label="Limite atingido" onClick={event => event.stopPropagation()}
      className="max-h-[calc(100dvh-24px)] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] dark:bg-zinc-950">
      <div className="flex items-center gap-3"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-400/10 dark:text-amber-400"><TriangleAlert size={22} aria-hidden="true" /></span>
        <div><h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Limite atingido</h2><p className="text-xs text-zinc-500 dark:text-zinc-400">Recebimento posterior</p></div></div>
      <p className="mt-4 text-sm text-zinc-700 dark:text-zinc-300">O valor deste pedido ultrapassa o limite autorizado para este cliente.</p>
      <div className="mt-3 rounded-2xl bg-zinc-100 p-4 dark:bg-zinc-900">
        {line('Limite autorizado', check.limitCents)}{line('Saldo atual', check.balanceCents)}{line('Novo pedido', check.orderCents)}
        <div className="mt-2 border-t border-zinc-200 pt-2 dark:border-white/10">
          <p className="flex items-center justify-between gap-3 py-1"><span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Novo saldo</span><span className="text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{brl(check.newBalanceCents)}</span></p>
          <p className="flex items-center justify-between gap-3 text-sm text-amber-700 dark:text-amber-400"><span>Acima do limite</span><span className="tabular-nums">{brl(check.overCents)}</span></p>
        </div>
      </div>
      <button type="button" onClick={onException} className="mt-4 min-h-14 w-full rounded-2xl bg-amber-100 text-sm font-semibold text-amber-800 dark:bg-amber-400/10 dark:text-amber-400">Autorizar somente este pedido</button>
      <button type="button" onClick={onNormal} className="mt-3 min-h-14 w-full rounded-2xl border border-zinc-300 text-sm font-semibold text-zinc-900 dark:border-white/15 dark:text-zinc-100">Receber normalmente</button>
      <button type="button" onClick={onAdjust} className="mt-2 min-h-11 w-full text-sm text-zinc-500 dark:text-zinc-400">Alterar limite permanente</button>
    </section>
  </div>, document.body);
}
