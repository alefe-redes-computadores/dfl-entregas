'use client';
import { Bike, Check, SlidersHorizontal } from 'lucide-react';
import { chargedFeeInput, feeFromInput, FREE_FEE, type FeeInput } from '@/lib/operation/delivery-fee';

type Props = { value: FeeInput; orderValue: number; onChange: (value: FeeInput) => void; mask: (raw: string) => string;
  /** Presentes só no pedido novo: marca o padrão aplicado e leva à preferência. */
  isStoreDefault?: boolean; onEditDefault?: () => void };

/** Três estados explícitos para "não informada" nunca virar "grátis". */
export function DeliveryFeeField({ value, orderValue, onChange, mask, isStoreDefault, onEditDefault }: Props) {
  const charged = value.startsWith('R:');
  const fee = feeFromInput(value);
  const choices = [
    { label: 'Não informada', active: value === '', next: '' },
    { label: 'Grátis', active: value === FREE_FEE, next: FREE_FEE },
    { label: 'Cobrada', active: charged, next: charged ? value : chargedFeeInput('') },
  ];
  return <div data-dfl-delivery-fee className="scroll-mt-24">
    <p className="flex items-center gap-2 text-sm text-zinc-300"><Bike size={15} aria-hidden="true" className="text-sky-400" />Taxa de entrega{isStoreDefault && <span className="ml-auto text-xs text-zinc-500">Padrão da loja</span>}</p>
    <div role="group" aria-label="Taxa de entrega" className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-zinc-900 p-1">
      {choices.map(choice => <button key={choice.label} type="button" aria-pressed={choice.active} onClick={() => onChange(choice.next)}
        className={`flex min-h-11 items-center justify-center gap-1 rounded-lg border px-1 text-xs font-semibold ${!choice.active ? 'border-transparent text-zinc-400' : choice.next === '' ? 'border-zinc-600 bg-zinc-800 text-zinc-50' : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'}`}>{choice.active && <Check size={13} aria-hidden="true" />}{choice.label}</button>)}
    </div>
    {onEditDefault && <button type="button" onClick={onEditDefault} className="flex min-h-11 items-center gap-1.5 text-xs text-zinc-500"><SlidersHorizontal size={13} aria-hidden="true" />Alterar padrão em Minha Loja</button>}
    {charged && <>
      <div className="mt-2 flex items-center justify-between gap-3">
        <label htmlFor="dfl-delivery-fee-input" className="text-xs text-zinc-400">Quanto da cobrança é entrega (R$)</label>
        <input id="dfl-delivery-fee-input" type="text" inputMode="numeric" placeholder="0,00" value={value.slice(2)} onChange={event => onChange(chargedFeeInput(mask(event.target.value)))}
          className="h-12 w-28 rounded-2xl border border-zinc-800 bg-zinc-900/55 px-3 text-right text-base font-bold tabular-nums text-zinc-50 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none" />
      </div>
      <p className={`mt-1 text-[11px] ${fee !== undefined && orderValue > 0 && fee > orderValue ? 'text-amber-300' : 'text-zinc-500'}`}>
        {fee !== undefined && orderValue > 0 && fee > orderValue ? 'Maior que o valor do pedido. Confira.' : 'Já está no valor do pedido; não soma à cobrança.'}</p>
    </>}
  </div>;
}
