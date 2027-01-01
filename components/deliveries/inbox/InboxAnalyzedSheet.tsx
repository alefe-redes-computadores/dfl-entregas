'use client';

import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { DeliveryOriginBadge } from '@/components/deliveries/DeliveryOriginBadge';
import { type DeliveryInboxDraft } from '@/lib/delivery-inbox';
import { draftValue, planInboxLaunch } from '@/lib/operation/inboxBatch';
import { OPERATION_FIRST_BATCH, progressiveCount } from '@/lib/operation/progressiveWindow';
import type { MarketplaceDeliveryModes } from '@/lib/operation/marketplace-modes';

const sourceChannel = {
  ifood: 'ifood',
  food99: 'food99',
  keeta: 'keeta',
  whatsapp: 'whatsapp',
  loja: 'store',
  texto: 'unknown',
} as const;

const sourceLabel = {
  ifood: 'iFood',
  food99: '99Food',
  keeta: 'Keeta',
  whatsapp: 'WhatsApp',
  loja: 'Loja',
  texto: 'Origem a confirmar',
} as const;

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function InboxAnalyzedSheet({
  drafts,
  modes,
  uncertainIds,
  onClose,
  onGuidedReview,
  onConfirmSelected,
}: {
  drafts: readonly DeliveryInboxDraft[];
  modes?: Partial<MarketplaceDeliveryModes>;
  uncertainIds: ReadonlySet<string>;
  onClose: () => void;
  onGuidedReview: (reviewDrafts: DeliveryInboxDraft[]) => void;
  onConfirmSelected: (selectedIds: string[]) => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useOperationalDialog(panel, onClose, { priority: 325, initialFocus: closeRef });

  const { ready, review, eligible } = useMemo(() => {
    const readyList: DeliveryInboxDraft[] = [];
    const reviewList: DeliveryInboxDraft[] = [];
    const eligibleList: DeliveryInboxDraft[] = [];
    for (const draft of drafts) {
      const plan = planInboxLaunch(draft, modes);
      if (plan.kind === 'batch' && !uncertainIds.has(draft.id)) {
        readyList.push(draft);
        eligibleList.push(draft);
      } else if (draft.status === 'ready' && !draft.duplicateDeliveryId) {
        readyList.push(draft);
      } else {
        reviewList.push(draft);
      }
    }
    return { ready: readyList, review: reviewList, eligible: eligibleList };
  }, [drafts, modes, uncertainIds]);

  const [unselected, setUnselected] = useState<string[]>([]);
  const [limit, setLimit] = useState(OPERATION_FIRST_BATCH);

  const selected = eligible.filter((draft) => !unselected.includes(draft.id));
  const selectedTotal = selected.reduce((sum, draft) => sum + draftValue(draft), 0);
  const allSelected = eligible.length > 0 && selected.length === eligible.length;
  const visibleReady = ready.slice(0, progressiveCount(ready.length, limit));

  const toggleAll = () => {
    if (allSelected) setUnselected(eligible.map((draft) => draft.id));
    else setUnselected([]);
  };

  const toggle = (id: string) => {
    setUnselected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[325] flex flex-col bg-zinc-950 text-zinc-100">
      <section
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Pedidos analisados"
        className="mx-auto flex h-full w-full max-w-md flex-col"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-zinc-900 bg-zinc-950/95 px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))] backdrop-blur">
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="-ml-2 flex min-h-11 items-center gap-1 px-2 text-sm font-semibold text-zinc-200"
          >
            <ChevronLeft size={20} aria-hidden="true" />
            Pedidos analisados
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar pedidos analisados"
            className="grid h-11 w-11 place-items-center rounded-full text-zinc-400 hover:text-zinc-200"
          >
            <X size={20} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 px-3 py-3 text-center">
              <p className="text-xl font-bold tabular-nums text-zinc-50">{drafts.length}</p>
              <p className="text-[11px] font-medium text-zinc-400">Identificados</p>
            </div>
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[.07] px-3 py-3 text-center">
              <p className="text-xl font-bold tabular-nums text-emerald-300">{ready.length}</p>
              <p className="text-[11px] font-medium text-emerald-200/90">
                {ready.length === 1 ? 'Pronto' : 'Prontos'}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[.07] px-3 py-3 text-center">
              <p className="text-xl font-bold tabular-nums text-amber-300">{review.length}</p>
              <p className="text-[11px] font-medium text-amber-200/90">Revisar</p>
            </div>
          </div>

          {review.length > 0 && (
            <button
              type="button"
              onClick={() => onGuidedReview(review)}
              className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[.09] px-4 py-3 text-left active:scale-[.99]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-500/20 text-amber-300">
                  <AlertTriangle size={18} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-amber-200">Revisão guiada</p>
                  <p className="text-xs text-amber-100/80">
                    {review.length} {review.length === 1 ? 'pedido precisa de conferência' : 'pedidos precisam de conferência'}
                  </p>
                </div>
              </div>
              <ChevronRight size={18} className="shrink-0 text-amber-300" aria-hidden="true" />
            </button>
          )}

          {ready.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h2 className="text-sm font-bold text-zinc-100">Pedidos prontos</h2>
                {eligible.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="min-h-11 px-1 text-xs font-bold text-teal-300"
                  >
                    {allSelected ? 'Desmarcar todos' : 'Selecionar todos'}
                  </button>
                )}
              </div>

              <ul className="divide-y divide-white/[.06] overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50">
                {visibleReady.map((draft) => {
                  const plan = planInboxLaunch(draft, modes);
                  const canSelect = plan.kind === 'batch' && !uncertainIds.has(draft.id);
                  const isChecked = canSelect && !unselected.includes(draft.id);
                  const val = draftValue(draft);
                  const subtitle =
                    plan.mode === 'external_delivery'
                      ? 'Pago pela plataforma'
                      : draft.parsed.isPaid
                        ? 'Pago · não cobrar'
                        : draft.parsed.paymentMethod
                          ? `Cobrar (${draft.parsed.paymentMethod})`
                          : 'Pagamento pendente';
                  return (
                    <li key={draft.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isChecked}
                        disabled={!canSelect}
                        onClick={() => canSelect && toggle(draft.id)}
                        className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-left disabled:opacity-60"
                      >
                        <span
                          aria-hidden="true"
                          className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border ${
                            isChecked
                              ? 'border-emerald-400 bg-emerald-500 text-zinc-950'
                              : 'border-zinc-600'
                          }`}
                        >
                          {isChecked && <Check size={14} strokeWidth={3} />}
                        </span>
                        <DeliveryOriginBadge channel={sourceChannel[draft.source]} size="compact" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-zinc-100">
                            {sourceLabel[draft.source]} {draft.parsed.orderId ? `· #${draft.parsed.orderId}` : ''}
                          </p>
                          <p className="truncate text-xs text-zinc-400">
                            {draft.parsed.customerName || 'Cliente'} · {subtitle}
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-bold tabular-nums text-zinc-50">
                          {val > 0 ? money(val) : '—'}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {ready.length > visibleReady.length && (
                <button
                  type="button"
                  onClick={() => setLimit((current) => current + OPERATION_FIRST_BATCH)}
                  className="min-h-11 w-full rounded-xl border border-zinc-800 text-xs font-semibold text-teal-300"
                >
                  Mostrar mais pedidos
                </button>
              )}
            </section>
          )}
        </div>

        <footer className="shrink-0 space-y-2 border-t border-zinc-900 bg-zinc-950 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3">
          {ready.length > 0 && (
            <p className="text-center text-xs text-zinc-400">
              Exibindo {visibleReady.length} de {ready.length}{' '}
              {ready.length === 1 ? 'pedido pronto' : 'pedidos prontos'}
              {selected.length > 0 ? ` · ${money(selectedTotal)}` : ''}
            </p>
          )}
          <button
            type="button"
            disabled={selected.length === 0}
            onClick={() => onConfirmSelected(selected.map((draft) => draft.id))}
            className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-teal-600 text-sm font-bold text-white active:scale-[.98] disabled:bg-zinc-800 disabled:text-zinc-500"
          >
            {selected.length > 0
              ? `Conferir e lançar selecionados (${selected.length})`
              : 'Conferir e lançar selecionados'}
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
