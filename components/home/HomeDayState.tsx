import { CheckCircle2, Clock3, CloudOff, RefreshCw } from 'lucide-react';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';

export type HomeDayKind = 'done' | 'waiting' | 'empty' | 'syncing' | 'unconfirmed';

const STATES = {
  done: { icon: CheckCircle2, tone: 'bg-emerald-500/10 text-emerald-300', title: 'Operação em dia', detail: 'Nenhum pedido pendente ou rota aberta.' },
  waiting: { icon: Clock3, tone: 'bg-sky-500/10 text-sky-300', title: 'Aguardando o primeiro pedido', detail: 'Expediente aberto, sem pedidos até agora.' },
  empty: { icon: Clock3, tone: 'bg-zinc-800/70 text-zinc-300', title: 'Sem movimento hoje', detail: 'Pedidos, rotas e valores aparecem aqui quando houver operação.' },
  syncing: { icon: RefreshCw, tone: 'bg-sky-500/10 text-sky-300', title: 'Atualizando a operação', detail: 'Buscando pedidos e rotas.' },
  unconfirmed: { icon: CloudOff, tone: 'bg-amber-500/10 text-amber-300', title: 'Operação sem confirmação', detail: 'A última atualização falhou. O que aparece é o salvo neste aparelho.' },
} as const;

/** Dia sem nada a fazer: uma linha que diz qual é o caso, sem caixa nem zeros. */
export function HomeDayState({ kind, note }: { kind: HomeDayKind; note?: string }) {
  const { icon: Icon, tone, title, detail } = STATES[kind];
  return (
    <section aria-label="Situação da operação" data-dfl-day-state={kind} className="px-2 py-2">
      <div className="flex items-center gap-3">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${tone}`}><Icon size={22} aria-hidden="true" /></span>
        <div className="min-w-0">
          <h2 className={`font-heading text-base font-black ${kind === 'done' ? 'text-emerald-300' : 'text-zinc-100'}`}>{title}</h2>
          <p className="mt-0.5 break-words text-[11px] leading-snug text-zinc-400">{detail}</p>
        </div>
      </div>
      {note && <LigeiroNote domain="rotas" text={note} />}
    </section>
  );
}
