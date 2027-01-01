'use client';
import { TicketPercent } from 'lucide-react';
import { MoneyKeypadSheet } from '@/components/ui/MoneyKeypadSheet';
import type { OrderOrigin } from '@/types';
import { isPlatformOrigin, platformName } from './platform';

type Props = {
  origin: OrderOrigin;
  value: string;
  invalid: boolean;
  onValue: (raw: string) => void;
  subsidyActive: boolean;
  subsidy: string;
  onSubsidyToggle: () => void;
  onSubsidy: (raw: string) => void;
};

const amount = (raw: string) => { const parsed = Number(raw.replace(/\./g, '').replace(',', '.')); return Number.isFinite(parsed) ? parsed : 0; };
const brl = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Valor cobrado do cliente e, em canal de plataforma, a parcela que a plataforma cobre. */
export function DeliveryValueFields({ origin, value, invalid, onValue, subsidyActive, subsidy, onSubsidyToggle, onSubsidy }: Props) {
  const platform = platformName(origin);
  return <>
    <div id="dfl-delivery-value" data-delivery-section="value" className="scroll-mt-24">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="dfl-delivery-value-input" className="text-sm text-zinc-300">{isPlatformOrigin(origin) && subsidyActive ? 'Cliente paga (R$)*' : 'Valor (R$)*'}</label>
        <input type="text" inputMode="numeric" placeholder="0,00" id="dfl-delivery-value-input" value={value} aria-invalid={invalid} onChange={event => onValue(event.target.value)}
          className={`h-14 w-40 min-w-0 rounded-2xl border bg-zinc-900/55 px-4 text-right text-xl font-bold tabular-nums text-zinc-50 placeholder:text-zinc-600 focus:outline-none ${invalid ? 'border-red-500/70 focus:border-red-400' : 'border-zinc-800 focus:border-emerald-500'}`} />
      </div>
      <div className="mt-1 flex justify-end"><MoneyKeypadSheet label="Valor do pedido" value={value} onConfirm={onValue} /></div>
    </div>
    {isPlatformOrigin(origin) && <div className="rounded-2xl border border-zinc-800 bg-zinc-950/35 p-3">
      <button type="button" aria-pressed={subsidyActive} onClick={onSubsidyToggle} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="flex items-center gap-2"><TicketPercent size={15} className={subsidyActive ? 'text-emerald-400' : 'text-zinc-600'} /><span><strong className="block text-[11px] text-zinc-300">Cupom / subsídio do {platform}</strong><span className="mt-0.5 block text-[11px] text-zinc-600">Não aumenta a cobrança do cliente.</span></span></span>
        <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-black ${subsidyActive ? 'bg-emerald-500/10 text-emerald-400' : 'bg-zinc-800 text-zinc-500'}`}>{subsidyActive ? 'Ativo' : 'Adicionar'}</span>
      </button>
      {subsidyActive && <div className="mt-3 grid grid-cols-2 items-stretch gap-2">
        <label className="flex min-w-0 flex-col rounded-xl border border-zinc-800 bg-zinc-900/45 p-2.5">
          <span className="text-[11px] font-black text-zinc-500">{platform} cobre</span>
          <input type="text" inputMode="numeric" placeholder="R$ 0,00" value={subsidy} onChange={event => onSubsidy(event.target.value)} className="mt-1 h-10 w-full min-w-0 rounded-lg border border-zinc-800 bg-zinc-950/55 px-3 text-base font-black text-zinc-100 outline-none focus:border-emerald-500" />
        </label>
        <div className="flex min-w-0 flex-col justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/[.055] p-2.5">
          <p className="text-[11px] font-black text-emerald-500">Total do pedido</p>
          <p className="mt-1 truncate text-base font-black text-zinc-100">{brl(amount(value) + amount(subsidy))}</p>
          <p className="mt-0.5 truncate text-[11px] font-bold text-zinc-600">Cliente {brl(amount(value))}</p>
        </div>
      </div>}
    </div>}
  </>;
}
