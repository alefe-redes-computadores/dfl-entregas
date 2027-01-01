'use client';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Pencil, X, Zap } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import type { Delivery } from '@/types';

/** Pedido já registrado com a mesma identidade forte: mostra a evidência e deixa a decisão com a pessoa. */
export function DuplicateOrderDialog({ existing, identifier, onCorrect, onOpenExisting, onClose }: {
  existing: Delivery; identifier: string; onCorrect: () => void; onOpenExisting: () => void; onClose: () => void;
}) {
  const panel = useRef<HTMLElement>(null), close = useRef<HTMLButtonElement>(null);
  useOperationalDialog(panel, onClose, { priority: 350, initialFocus: close });
  if (typeof document === 'undefined') return null;
  const created = new Date(existing.created_at || '');
  const when = Number.isNaN(created.getTime()) ? '' : created.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return createPortal(
    <div className="fixed inset-0 z-[350] flex items-end justify-center bg-black/75" onClick={onClose}>
      <section ref={panel} role="dialog" aria-modal="true" aria-label="Pedido já cadastrado" onClick={event => event.stopPropagation()}
        className="max-h-[calc(100dvh-24px)] w-full max-w-md space-y-3 overflow-y-auto rounded-t-[28px] bg-zinc-900 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2 text-sm font-bold text-amber-300"><Zap size={18} aria-hidden="true" />Ligeiro</p>
          <button ref={close} type="button" aria-label="Fechar" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full text-zinc-300"><X size={20} /></button>
        </div>
        <h2 className="text-lg font-bold text-zinc-50">Já existe um pedido com essa identificação</h2>
        <div className="rounded-2xl bg-amber-500/[.08] p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs"><span className="font-bold text-red-400">iFood</span><span className="text-zinc-400">Registro encontrado</span></div>
          <p className="mt-1 text-xl font-black tabular-nums text-zinc-50">ID {identifier}</p>
          <p className="mt-1 break-words text-xs text-zinc-400">{[existing.order_id && 'Pedido ' + existing.order_id, existing.customer_name, when].filter(Boolean).join(' · ')}</p>
        </div>
        <p className="text-sm text-zinc-300">Confira se é o mesmo pedido ou se o ID informado precisa ser corrigido.</p>
        <button type="button" onClick={onCorrect} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-sky-500/15 text-sm font-bold text-sky-300 active:scale-[.98]"><Pencil size={17} aria-hidden="true" />Corrigir ID</button>
        <button type="button" onClick={onOpenExisting} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-zinc-800 text-sm font-semibold text-zinc-200 active:scale-[.98]"><ExternalLink size={16} aria-hidden="true" />Consultar pedido existente</button>
        <button type="button" onClick={onClose} className="min-h-11 w-full text-sm text-zinc-400">Voltar ao cadastro</button>
      </section>
    </div>, document.body);
}
