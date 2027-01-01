import type { ReactNode } from 'react';
import { CornerDownLeft, Store } from 'lucide-react';

export type SequenceLineStop = { key: string; title: string; body?: ReactNode; action?: ReactNode; transitionName?: string };

/** RT05 (GOLD 177): uma só leitura da sequência — saída da loja, paradas numeradas e retorno. */
export function RouteSequenceLine({ originLabel, stops, label = 'Sequência de entregas' }: { originLabel: string; stops: SequenceLineStop[]; label?: string }) {
  return <ol aria-label={label} className="mt-2">
    <li className="flex items-center gap-3"><span className="flex w-9 shrink-0 flex-col items-center self-stretch"><span className="grid h-9 w-9 place-items-center rounded-full bg-zinc-800 text-zinc-300"><Store size={16} aria-hidden="true" /></span><span aria-hidden="true" className="w-0.5 flex-1 bg-emerald-500/40" /></span><p className="min-w-0 flex-1 py-2 text-sm font-black text-zinc-100">{originLabel}<span className="block text-[11px] font-medium text-zinc-500">Origem da rota</span></p></li>
    {stops.map((stop, index) => <li key={stop.key} style={stop.transitionName ? { viewTransitionName: stop.transitionName } : undefined} className="flex gap-3">
      <span className="flex w-9 shrink-0 flex-col items-center"><span aria-hidden="true" className="h-2 w-0.5 bg-emerald-500/40" /><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-xs font-black text-emerald-200">{index + 1}</span><span aria-hidden="true" className="w-0.5 flex-1 bg-emerald-500/40" /></span>
      <div className="min-w-0 flex-1 py-2"><p className="text-sm font-black text-zinc-100 [overflow-wrap:anywhere]">{stop.title}</p>{stop.body}</div>
      {stop.action}
    </li>)}
    <li className="flex items-center gap-3"><span className="flex w-9 shrink-0 flex-col items-center"><span aria-hidden="true" className="h-2 w-0.5 bg-emerald-500/40" /><span className="grid h-9 w-9 place-items-center rounded-full bg-zinc-800 text-zinc-300"><CornerDownLeft size={16} aria-hidden="true" /></span></span><p className="min-w-0 flex-1 pt-2 text-sm font-black text-zinc-100">Retorno à loja<span className="block text-[11px] font-medium text-zinc-500">Encerramento do percurso</span></p></li>
  </ol>;
}
