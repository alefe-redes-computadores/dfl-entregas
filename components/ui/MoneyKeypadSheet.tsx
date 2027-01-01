'use client';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Delete, Grid3x3, Wallet, X } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { temporalTouch } from '@/components/ui/TemporalSelectionSheet';

const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** DS09: atalho de teclado para valores de alta frequência. O campo digitável continua valendo. */
export function MoneyKeypadSheet({ label, value, onConfirm }: { label: string; value: string; onConfirm: (next: string) => void }) {
  const [open, setOpen] = useState(false);
  const [cents, setCents] = useState(0);
  const panel = useRef<HTMLElement>(null), close = useRef<HTMLButtonElement>(null);
  const dismiss = () => setOpen(false);
  useOperationalDialog(panel, dismiss, { enabled: open, priority: 345, initialFocus: close });
  const set = (next: number) => { if (next <= 9_999_999) { temporalTouch(); setCents(next); } };
  const key = (text: string) => <button key={text} type="button" onClick={() => set(Number(`${cents}${text}`))} className="h-12 rounded-2xl bg-zinc-800 text-lg font-bold text-zinc-50 active:scale-95">{text}</button>;
  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => { temporalTouch(); setCents(Number(value.replace(/\D/g, '')) || 0); setOpen(true); }}
      className="flex min-h-11 items-center gap-2 text-xs font-bold text-sky-300"><Grid3x3 size={15} aria-hidden="true" />Teclado de valor</button>
    {open && typeof document !== 'undefined' && createPortal(
      <div className="fixed inset-0 z-[345] flex items-end justify-center bg-black/75" onClick={dismiss}>
        <section ref={panel} role="dialog" aria-modal="true" aria-label="Informar valor" onClick={event => event.stopPropagation()}
          className="max-h-[calc(100dvh-16px)] w-full max-w-md space-y-3 overflow-y-auto overscroll-contain rounded-t-[28px] bg-zinc-900 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold text-zinc-50"><Wallet size={19} className="text-emerald-300" aria-hidden="true" />Informar valor</h2>
            <button ref={close} type="button" aria-label="Fechar" onClick={dismiss} className="grid h-11 w-11 place-items-center rounded-full text-zinc-300"><X size={20} /></button>
          </div>
          <div className="rounded-2xl bg-emerald-500/10 py-4 text-center"><p className="text-xs text-zinc-400">{label}</p><p role="status" className="text-3xl font-black tabular-nums text-emerald-300">R$ {money(cents)}</p></div>
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'].map(key)}
            <button type="button" aria-label="Apagar dígito" onClick={() => set(Math.floor(cents / 10))} className="grid h-12 place-items-center rounded-2xl bg-zinc-800 text-zinc-300 active:scale-95"><Delete size={19} /></button>
          </div>
          <div className="flex flex-wrap justify-center gap-2">{[10, 20, 50, 100].map(amount => <button key={amount} type="button" onClick={() => set(amount * 100)} className="min-h-11 rounded-full border border-zinc-700 px-4 text-xs font-bold text-zinc-200">R$ {amount}</button>)}</div>
          <button type="button" disabled={!cents} onClick={() => { onConfirm(money(cents)); dismiss(); }} className="min-h-12 w-full rounded-2xl bg-emerald-500 text-sm font-black text-zinc-950 disabled:opacity-40">Confirmar valor</button>
        </section>
      </div>, document.body)}
  </>;
}
