'use client';

import { useEffect, useState } from 'react';
import { NOTES, notesText, planChangeNotes, totalNotes, type ChangeStop, type NoteCounts } from '@/lib/operation/change-denominations';

const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** L12: cédulas do troco por parada. A declaração fica só neste aparelho e não mexe no caixa da rota. */
export function ChangeNotesPlan({ routeId, stops }: { routeId: string; stops: ChangeStop[] }) {
  const key = `dfl-change-notes:${routeId}`;
  const [declared, setDeclared] = useState<NoteCounts>({});
  useEffect(() => {
    try { setDeclared(JSON.parse(window.localStorage.getItem(key) || '{}')); } catch { setDeclared({}); }
  }, [key]);
  const set = (note: number, raw: string) => {
    const next = { ...declared };
    const count = Math.min(999, Number(raw.replace(/\D/g, '')));
    if (raw === '') delete next[note]; else next[note] = count;
    setDeclared(next);
    try { window.localStorage.setItem(key, JSON.stringify(next)); } catch { /* sem armazenamento: vale só nesta abertura */ }
  };
  const suggestion = planChangeNotes(stops);
  if (!suggestion.length) return null;
  const counting = Object.keys(declared).length > 0;
  const plan = counting ? planChangeNotes(stops, declared) : suggestion;
  const short = plan.find(stop => stop.missingCents > 0);
  const coins = plan.reduce((sum, stop) => sum + stop.coinsCents, 0);
  return (
    <div data-dfl-change-notes="true" className="mt-3 rounded-xl border border-amber-500/15 bg-zinc-950/40 px-3 py-2.5">
      <p className="text-xs font-bold text-amber-200">Cédulas do troco</p>
      <p className="mt-1 text-xs text-zinc-300">Separe {notesText(totalNotes(suggestion), suggestion.reduce((sum, stop) => sum + stop.coinsCents, 0))}</p>
      <ul className="mt-2 space-y-1">
        {plan.map(stop => <li key={`${stop.stop}-${stop.label}`} className="text-[11px] leading-relaxed text-zinc-400">
          <span className="font-bold text-zinc-200">Parada {stop.stop} · {stop.label}</span>: troco {money(stop.changeCents)} · {notesText(stop.notes, stop.coinsCents) || 'sem cédula disponível'}
          {stop.missingCents > 0 && <span className="font-bold text-amber-300"> · faltam {money(stop.missingCents)} em cédulas</span>}
        </li>)}
      </ul>
      {counting && <p role="status" className={`mt-2 text-xs font-bold ${short ? 'text-amber-300' : 'text-emerald-300'}`}>
        {short ? `Com as cédulas informadas, o troco falha na parada ${short.stop}.` : `As cédulas informadas cobrem o troco previsto${coins ? ', com as moedas indicadas' : ''}.`}
      </p>}
      <details className="mt-1">
        <summary className="flex min-h-11 cursor-pointer items-center justify-between text-xs font-bold text-zinc-300">Informar as cédulas que vão<span className="text-[10px] font-normal text-zinc-500">opcional</span></summary>
        <div className="grid grid-cols-4 gap-2 pb-2">
          {NOTES.map(note => <label key={note} className="text-[10px] font-bold text-zinc-500">R$ {note}
            <input inputMode="numeric" aria-label={`Quantidade de cédulas de R$ ${note}`} value={declared[note] ?? ''} onChange={event => set(note, event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 text-base text-zinc-100" />
          </label>)}
        </div>
        <p className="pb-1 text-[10px] text-zinc-500">Previsão com os pagamentos atuais, sem contar com o dinheiro recebido nas paradas anteriores.</p>
      </details>
    </div>
  );
}
