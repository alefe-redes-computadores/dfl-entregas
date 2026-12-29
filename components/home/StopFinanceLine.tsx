import type { Delivery } from '@/types';
import { amountBR } from '@/lib/format-money';
import { summarizeStopFinance, summarizeStopSettled } from '@/lib/delivery-stop-finance';

/** Parada com vários pedidos: o que cobrar, o que já entrou e o que é da plataforma, sem somar um no outro. */
export function StopFinanceLine({ deliveries, privacy = false }: { deliveries: readonly Delivery[]; privacy?: boolean }) {
  const due = summarizeStopFinance(deliveries);
  const settled = summarizeStopSettled(deliveries);
  const money = (value: number) => privacy ? 'R$ •••' : `R$ ${amountBR(value)}`;
  const parts = [
    due.collectCount > 0 && { key: 'collect', tone: 'text-amber-300', text: `${due.collectCount} cobrar · ${money(due.collectTotal)}` },
    due.pendingCount > 0 && { key: 'pending', tone: 'text-violet-300', text: `${due.pendingCount} Pix a receber · ${money(due.pixPendingTotal)}` },
    settled.receivedCount > 0 && { key: 'paid', tone: 'text-emerald-300', text: `Recebido ${money(settled.receivedTotal)}` },
    settled.platformCount > 0 && { key: 'platform', tone: 'text-sky-300', text: `Pela plataforma ${money(settled.platformTotal)}` },
  ].filter(Boolean) as { key: string; tone: string; text: string }[];
  if (!due.collectCount && !due.pendingCount) parts.unshift({ key: 'none', tone: 'text-emerald-300', text: 'Nada a cobrar' });
  return <span data-stop-finance className="flex min-w-0 flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] font-bold tabular-nums">
    {parts.map((part) => <span key={part.key} className={part.tone}>{part.text}</span>)}
  </span>;
}
