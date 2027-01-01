'use client';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';

/** V41: conferência antes de gravar a compra nova. Nada é salvo aqui; confirmar envia o mesmo formulário. */
export function PurchaseReviewSheet({ supplier, lines, total, status, payment, confirmLabel, onClose, onConfirm }: {
  supplier: string; lines: { label: string; value: string }[]; total: string; status: string; payment: string;
  confirmLabel: string; onClose: () => void; onConfirm: () => void;
}) {
  const panel = useRef<HTMLElement>(null), close = useRef<HTMLButtonElement>(null);
  useOperationalDialog(panel, onClose, { enabled: true, priority: 340, initialFocus: close });
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[340] flex items-end justify-center bg-black/75" onClick={onClose}>
      <section ref={panel} role="dialog" aria-modal="true" aria-label="Revisar compra" onClick={event => event.stopPropagation()}
        className="flex max-h-[calc(100dvh-24px)] w-full max-w-md flex-col gap-3 overflow-y-auto overscroll-contain rounded-t-[28px] bg-zinc-900 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-zinc-50">Revisar compra</h2>
          <button ref={close} type="button" aria-label="Fechar" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full text-zinc-300"><X size={20} /></button>
        </div>
        <p className="break-words text-sm font-semibold text-zinc-100">{supplier || 'Fornecedor não informado'}</p>
        <ul className="space-y-2 border-y border-zinc-800 py-3">{lines.map((line, index) => <li key={index} className="flex justify-between gap-3 text-sm"><span className="min-w-0 break-words text-zinc-300">{line.label}</span><span className="shrink-0 tabular-nums text-zinc-100">{line.value}</span></li>)}</ul>
        <div className="flex items-center justify-between gap-3"><span className="text-xs text-zinc-400">{status} · Pagamento: {payment}</span><span className="text-2xl font-black tabular-nums text-emerald-300">{total}</span></div>
        <p className="text-xs leading-relaxed text-zinc-400">Registrar a compra não altera o saldo. Os produtos entram no estoque quando o recebimento é conferido na ficha da compra.</p>
        <button type="button" onClick={onConfirm} className="min-h-12 w-full shrink-0 rounded-2xl bg-amber-500 text-sm font-black text-zinc-950">{confirmLabel}</button>
        <button type="button" onClick={onClose} className="min-h-11 w-full text-sm font-bold text-zinc-300">Voltar e corrigir</button>
      </section>
    </div>, document.body);
}
