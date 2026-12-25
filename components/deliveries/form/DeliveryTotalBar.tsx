'use client';
import { PremiumButton } from '@/components/ui/premium';

/** Total do que está sendo salvo e a ação principal, no cadastro e na edição. */
export function DeliveryTotalBar({ total, label, disabled }: { total: number; label: string; disabled: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-5">
      <div className="shrink-0"><span className="block text-xs text-zinc-400">Total</span><strong data-delivery-total="true" className="block text-2xl font-black tabular-nums text-zinc-50">{total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong></div>
      <PremiumButton type="submit" variant="success" size="lg" className="ml-auto grow min-[360px]:grow-0" disabled={disabled}>{label}</PremiumButton>
    </div>
  );
}
