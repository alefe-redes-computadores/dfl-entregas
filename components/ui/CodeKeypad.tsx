'use client';
import { Delete, RotateCcw } from 'lucide-react';

/** DS20: teclado próprio do código de entrega. Só monta os dígitos; digitar não confirma a entrega. */
export function CodeKeypad({ value, onChange, disabled, length = 4 }: { value: string; onChange: (next: string) => void; disabled?: boolean; length?: number }) {
  const key = 'flex min-h-11 items-center justify-center rounded-xl bg-zinc-900 text-base font-black text-zinc-100 active:bg-zinc-800 disabled:opacity-40';
  const press = (digit: string) => { if (value.length < length) onChange(value + digit); };
  return (
    <div role="group" aria-label="Teclado do código" className="mt-3 grid grid-cols-3 gap-1.5">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit => <button key={digit} type="button" disabled={disabled} onClick={() => press(digit)} className={key}>{digit}</button>)}
      <button type="button" disabled={disabled} onClick={() => onChange('')} aria-label="Limpar código" className={key}><RotateCcw size={16} aria-hidden="true" /></button>
      <button type="button" disabled={disabled} onClick={() => press('0')} className={key}>0</button>
      <button type="button" disabled={disabled} onClick={() => onChange(value.slice(0, -1))} aria-label="Apagar último dígito" className={key}><Delete size={16} aria-hidden="true" /></button>
    </div>
  );
}
