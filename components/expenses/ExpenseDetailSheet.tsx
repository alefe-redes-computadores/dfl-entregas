'use client';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { Pencil, ReceiptText, Trash2, X } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import type { OperationalExpense } from '@/types';

/** Ordem v2: a despesa tem detalhe completo, correção e exclusão, como a compra. */
export function ExpenseDetailSheet({ expense, typeLabel, onClose, onEdit, onDelete }: {
  expense: OperationalExpense; typeLabel: string; onClose: () => void; onEdit?: () => void; onDelete: () => void;
}) {
  const panel = useRef<HTMLElement>(null), close = useRef<HTMLButtonElement>(null);
  useOperationalDialog(panel, onClose, { priority: 200, initialFocus: close });
  if (typeof document === 'undefined') return null;
  const rows: Array<[string, string]> = [
    ['Categoria', typeLabel],
    ['Data e hora', new Date(expense.occurred_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })],
    ['Origem', expense.source_kind === 'motoboy_settlement' ? 'Acerto de motoboy' : 'Lançamento manual'],
    ...(expense.motoboy_name ? [['Motoboy', expense.motoboy_name] as [string, string]] : []),
    ...(expense.observation ? [['Observação', expense.observation] as [string, string]] : []),
  ];
  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/75" onClick={onClose}>
      <section ref={panel} role="dialog" aria-modal="true" aria-label="Detalhes da despesa" onClick={event => event.stopPropagation()}
        className="max-h-[85dvh] w-full max-w-md space-y-4 overflow-y-auto overscroll-contain rounded-t-[28px] bg-zinc-900 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-zinc-50"><ReceiptText size={19} className="text-rose-300" aria-hidden="true" />Despesa</h2>
          <button ref={close} type="button" aria-label="Fechar" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full text-zinc-300"><X size={20} /></button>
        </div>
        <div>
          <p className="break-words text-sm font-bold text-zinc-100">{expense.description}</p>
          <p className="mt-1 text-3xl font-black tabular-nums text-rose-300">{expense.amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p>
        </div>
        <dl className="divide-y divide-zinc-800">
          {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-3 text-sm"><dt className="text-zinc-400">{label}</dt><dd className="min-w-0 whitespace-pre-line break-words text-right text-zinc-100">{value}</dd></div>)}
        </dl>
        <div className="grid gap-2">
          {onEdit && <button type="button" onClick={onEdit} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-sky-500/15 text-sm font-bold text-sky-300"><Pencil size={16} aria-hidden="true" />Editar despesa</button>}
          <button type="button" onClick={onDelete} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-rose-500/10 text-sm font-bold text-rose-300"><Trash2 size={16} aria-hidden="true" />Excluir</button>
        </div>
      </section>
    </div>, document.body);
}
