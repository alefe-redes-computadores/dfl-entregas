'use client';
import { useEffect, useState } from 'react';
import { CheckCircle2, Clock3, CloudOff, RefreshCw, TriangleAlert } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { PremiumEmptyState } from '@/components/ui/premium';
import { useAppStore } from '@/store/useAppStore';
import { readWriteJournal, WRITE_JOURNAL_EVENT, writeJournalSummary, type WriteKind, type WriteReceipt, type WriteStatus } from '@/lib/operation/operational-write-journal';

/** V71: o que foi gravado neste aparelho e até onde a confirmação chegou. Lê o diário local; não reenvia nada. */
const KIND: Record<WriteKind, string> = { delivery: 'Cadastro de entrega', route_order: 'Ordem de rota', route_change: 'Mudança na rota', purchase: 'Compra', stock_movement: 'Movimentação de estoque', stock_integration: 'Entrada de compra no estoque', route_departure: 'Saída de rota', delivery_completion: 'Baixa de entrega' };
const STATUS: Record<WriteStatus, { label: string; tone: string; icon: typeof Clock3 }> = {
  pending: { label: 'Enviando · aguardando o servidor', tone: 'text-sky-300', icon: RefreshCw },
  unverified: { label: 'Sem confirmação · confira no histórico', tone: 'text-amber-300', icon: TriangleAlert },
  failed: { label: 'Tentativa com erro · confira no histórico', tone: 'text-rose-300', icon: TriangleAlert },
  confirmed: { label: 'Confirmada pelo servidor', tone: 'text-emerald-300', icon: CheckCircle2 },
  reviewed: { label: 'Conferida por você', tone: 'text-zinc-400', icon: CheckCircle2 },
};

export default function SyncPage() {
  const uid = useAppStore(state => state.user?.uid);
  const [receipts, setReceipts] = useState<WriteReceipt[]>([]);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const refresh = () => { setReceipts(readWriteJournal(uid)); setOnline(navigator.onLine); };
    refresh();
    const events = [WRITE_JOURNAL_EVENT, 'online', 'offline'];
    events.forEach(name => window.addEventListener(name, refresh));
    return () => events.forEach(name => window.removeEventListener(name, refresh));
  }, [uid]);
  const summary = writeJournalSummary(receipts);
  const open = summary.pending + summary.unverified;
  return <main className="dfl-page mx-auto max-w-md gap-3">
    <PageHeader title="Sincronização" subtitle="Do aparelho até a confirmação" to="/mais/diagnostico" tone="sky" />
    <section className={'rounded-[20px] p-4 ' + (open ? 'bg-amber-500/[.08]' : 'bg-zinc-900/70')}>
      <p className={'text-base font-black ' + (open ? 'text-amber-200' : 'text-zinc-100')}>{open ? `${open} ${open === 1 ? 'ação sem confirmação' : 'ações sem confirmação'}` : 'Nenhuma ação esperando confirmação'}</p>
      <p className="mt-1 text-xs text-zinc-400">{online ? 'Aparelho com conexão.' : 'Sem conexão. O que já foi salvo continua neste aparelho.'}</p>
    </section>
    {summary.failed > 0 && <p className="rounded-xl bg-amber-500/[.06] p-3 text-xs leading-relaxed text-amber-200">{summary.failed} {summary.failed === 1 ? 'tentativa local anterior falhou' : 'tentativas locais anteriores falharam'}. O diário não identifica o pedido nem comprova que ainda falta gravar. Confira o histórico antes de repetir.</p>}
    {!online && <p className="flex items-center gap-2 text-xs text-amber-200"><CloudOff size={16} aria-hidden="true" />Não repita uma ação sem conferir o histórico.</p>}
    {receipts.length ? <ul aria-label="Ações recentes" className="divide-y divide-white/[.07] border-y border-white/[.07]">{receipts.map(item => {
      const view = STATUS[item.status], Icon = view.icon;
      return <li key={item.token} className="flex min-h-14 items-center gap-3 py-2"><Icon size={18} aria-hidden="true" className={'shrink-0 ' + view.tone} /><div className="min-w-0 flex-1"><p className="text-sm font-bold text-zinc-100">{KIND[item.kind]}</p><p className={'text-[11px] ' + view.tone}>{view.label}</p></div><time dateTime={item.at} className="shrink-0 text-[11px] tabular-nums text-zinc-500">{new Date(item.at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time></li>;
    })}</ul> : <PremiumEmptyState compact title="Nenhuma ação registrada neste aparelho nos últimos dias." />}
    <p className="text-[11px] leading-relaxed text-zinc-500">Este é o diário do aparelho, não a fila de integração com o Site. Guarda só o tipo da ação e o horário, sem cliente nem valor. Esta tela não reenvia nada.</p>
  </main>;
}
