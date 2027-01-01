'use client';

import { useState, type ReactNode } from 'react';
import { Banknote, CreditCard, QrCode, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { useAppStore } from '@/store/useAppStore';
import { confirmOperationalAction } from '@/lib/operation/operational-confirmation';
import { acceptedRedeliveryFeeCents, receiveRedeliveryFee, redeliveryFeeDueCents, type RedeliveryFeeMethod } from '@/lib/delivery-finance';
import { orderCashChange } from '@/lib/route-cash-flow';
import type { Delivery } from '@/types';

const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const methods = [['dinheiro', 'Dinheiro', Banknote], ['pix', 'Pix', QrCode], ['cartao', 'Cartão', CreditCard]] as const;

/**
 * Resumo financeiro da ficha: o pedido original e a taxa de nova entrega são obrigações separadas.
 * Entrega concluída não significa conta encerrada, e escolher a forma não confirma o recebimento.
 */
export function OrderFinanceSummary({ delivery, amount, confirmed, status, note }: {
  delivery: Delivery; amount: string; confirmed: boolean; status: ReactNode; note?: ReactNode;
}) {
  const updateDelivery = useAppStore(state => state.updateDelivery);
  const [busy, setBusy] = useState(false);
  const accepted = acceptedRedeliveryFeeCents(delivery), due = redeliveryFeeDueCents(delivery);
  const receipt = accepted && !due ? (delivery.redelivery_fee_receipts || []).find(item => item.attempt_id === delivery.redelivery_request?.attempt_id) : undefined;
  // Troco à vista na ficha: não é preciso abrir a edição para saber quanto levar.
  const cash = !confirmed && !delivery.completed ? orderCashChange(delivery) : null;
  const receive = async (method: RedeliveryFeeMethod, label: string) => {
    if (busy) return;
    setBusy(true);
    try {
      if (!await confirmOperationalAction({ title: 'Confirmar recebimento da taxa', description: `${brl(due)} recebidos em ${label.toLowerCase()} pela nova entrega.`, confirmLabel: 'Confirmar recebimento' })) return;
      const latest = useAppStore.getState().deliveries.find(item => item.id === delivery.id);
      if (!latest) throw new Error('Pedido não encontrado neste aparelho.');
      await updateDelivery(delivery.id, { redelivery_fee_receipts: receiveRedeliveryFee(latest, method, new Date().toISOString()), ...(latest.source_system === 'dfl_site' ? { redelivery_fee_sync_pending: true } : {}) });
      toast.success('Recebimento da taxa registrado.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível registrar. Nada foi confirmado.');
    } finally { setBusy(false); }
  };
  return <section aria-label="Resumo financeiro" className="rounded-[20px] bg-zinc-900/60 p-4">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs text-zinc-500">{accepted ? 'Pedido original' : 'Valor do pedido'}</p>
        <p className="mt-0.5 text-2xl font-black tabular-nums text-zinc-50">{amount}</p>
        {note}
      </div>
      <div className={`min-w-0 max-w-[55%] text-right text-sm font-bold ${confirmed ? 'text-emerald-300' : 'text-zinc-200'}`}>{status}{confirmed && due > 0 && <p className="mt-1 text-xs font-normal text-zinc-400">Não cobrar o pedido novamente</p>}</div>
    </div>
    {cash && <p data-dfl-change-line className="mt-3 flex items-center justify-between gap-3 border-t border-zinc-800 pt-3 text-sm text-zinc-300">
      <span className="flex min-w-0 items-center gap-2"><Banknote size={16} className="shrink-0 text-amber-300" aria-hidden="true"/>Cliente paga com {brl(Math.round(cash.tendered * 100))}</span>
      <span className="shrink-0 font-black tabular-nums text-amber-200">Troco {brl(Math.round(cash.change * 100))}</span>
    </p>}
    {accepted > 0 && <div className="mt-3 border-t border-zinc-800 pt-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-sm font-black ${due ? 'text-amber-300' : 'text-emerald-300'}`}>Nova entrega</p>
          <p className="mt-0.5 text-xs text-zinc-400">{due ? 'Taxa adicional pendente' : `Recebida em ${methods.find(([id]) => id === receipt?.method)?.[1].toLowerCase() || 'registro anterior'}`}</p>
        </div>
        <p className={`text-xl font-black tabular-nums ${due ? 'text-amber-300' : 'text-zinc-100'}`}>{brl(accepted)}</p>
      </div>
      {due > 0 && !delivery.completed && <p className="mt-2 text-xs text-zinc-400">Aceita pelo cliente: cobre na entrega. O valor do pedido não muda.</p>}
      {due > 0 && delivery.completed && <div className="mt-3 rounded-2xl bg-amber-400/[.07] p-3">
        <p className="flex items-center gap-2 text-sm font-bold text-zinc-100"><Wallet size={16} className="text-amber-300" aria-hidden="true" />Registrar recebimento</p>
        <p className="mt-1 text-xs text-zinc-400">Entregue, mas a taxa ainda não foi registrada. Só o registrado entra no acerto.</p>
        <div className="mt-2 grid grid-cols-3 gap-2">{methods.map(([method, label, Icon]) =>
          <button key={method} type="button" disabled={busy} onClick={() => void receive(method, label)} className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl bg-amber-400/10 text-xs font-bold text-zinc-100 active:bg-amber-400/20 disabled:opacity-50"><Icon size={17} className="text-amber-300" aria-hidden="true" />{label}</button>)}</div>
      </div>}
    </div>}
  </section>;
}
