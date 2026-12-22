'use client';

import { amountBR } from '@/lib/format-money';
import { useMemo, useState } from 'react';
import { AlertTriangle, Calculator } from 'lucide-react';
import { calculateChange } from '@/lib/route-change-calculator';
import { MoneyDraftInput } from '@/components/routes/MoneyDraftInput';

const brl = (v: number) => `R$ ${amountBR(v)}`;
const parse = (draft: string) => { const n = Number(draft.replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const toDraft = (v: number) => (v > 0 ? v.toFixed(2).replace('.', ',') : '');

/** O4 (EN20): calculadora de troco do caixa do motoboy. Simulação local: nunca grava nem sobrescreve o troco inicial da rota. */
export function CashChangeCalculator({ initialCash }: { initialCash: number }) {
  const [initial, setInitial] = useState(toDraft(initialCash));
  const [order, setOrder] = useState('');
  const [received, setReceived] = useState('');
  const result = useMemo(() => calculateChange({ initialCash: parse(initial), orderAmount: parse(order), receivedCash: parse(received) }), [initial, order, received]);
  return (
    <section aria-label="Calculadora de troco do caixa" className="mt-3 space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/35 p-4">
      <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.14em] text-zinc-400"><Calculator size={14} className="shrink-0" /> Calculadora de troco</p>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="space-y-1 text-[10px] font-bold text-zinc-500">Troco inicial<MoneyDraftInput value={initial} onChange={setInitial} ariaLabel="Troco inicial da calculadora" /></label>
        <label className="space-y-1 text-[10px] font-bold text-zinc-500">Valor do pedido<MoneyDraftInput value={order} onChange={setOrder} ariaLabel="Valor do pedido na calculadora" /></label>
        <label className="space-y-1 text-[10px] font-bold text-zinc-500">Dinheiro recebido<MoneyDraftInput value={received} onChange={setReceived} ariaLabel="Dinheiro recebido na calculadora" /></label>
      </div>
      <p className="text-sm font-black text-zinc-100">Troco a devolver <span className="text-amber-300" data-testid="cash-change-due">{brl(result.changeDue)}</span></p>
      {result.shortage > 0 && (
        <div role="status" className="flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[.07] p-3">
          <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-300" />
          <p className="text-[11px] leading-relaxed text-amber-200">Faltam {brl(result.shortage)} para fornecer esse troco com o saldo inicial informado.</p>
        </div>
      )}
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[.06] p-3">
        <p className="text-[10px] font-bold text-zinc-400">Saldo após pagamento integral e troco efetivamente devolvido</p>
        <p className="mt-1 text-lg font-black text-emerald-300" data-testid="cash-after">{brl(result.cashAfter)}</p>
        <p className="mt-1 text-[10px] text-zinc-500">Projeção condicionada à conclusão correta da transação. Simulação local; o troco inicial da rota não é alterado.</p>
      </div>
    </section>
  );
}
