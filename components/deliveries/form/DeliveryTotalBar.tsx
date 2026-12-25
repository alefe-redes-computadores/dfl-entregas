'use client';
import { PremiumButton } from '@/components/ui/premium';

/** Total do que está sendo salvo e a ação principal, no cadastro e na edição. */
const brl = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export function DeliveryTotalBar({ total, label, disabled, coverage }: {
  total: number; label: string; disabled: boolean;
  /** Parte coberta por cupom da plataforma: o número em destaque segue sendo o do cliente. */
  coverage?: { name: string; amount: number };
}) {
  const covered = coverage && coverage.amount > 0 ? coverage : null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-5">
      <div className="shrink-0"><span className="block text-xs text-zinc-400">{covered ? 'Cliente paga' : 'Total'}</span><strong data-delivery-total="true" className="block text-2xl font-black tabular-nums text-zinc-50">{brl(total)}</strong>{covered && <span data-delivery-coverage="true" className="block text-[11px] tabular-nums text-zinc-400">Pedido {brl(total + covered.amount)} · {covered.name} cobre {brl(covered.amount)}</span>}</div>
      <PremiumButton type="submit" variant="success" size="lg" className="ml-auto grow min-[360px]:grow-0" disabled={disabled}>{label}</PremiumButton>
    </div>
  );
}
