'use client';

import { useRef, type ReactNode } from 'react';
import { ChevronRight, Info, X } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';

/**
 * ONE SHARE: casca e linhas canônicas de compartilhamento (acerto, rota, checklist).
 * Só apresentação: quem usa decide o que cada opção gera, copia ou envia.
 */
export function OneShareSheet({ title, subtitle, note, busy, onClose, children, label }: {
  title: string; subtitle?: ReactNode; note?: string; busy?: boolean; onClose: () => void; children: ReactNode;
  /** Nome acessível quando difere do título visível. */
  label?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useOperationalDialog(panelRef, () => { if (!busy) onClose(); }, { priority: 310 });
  return (
    <div className="fixed inset-0 z-[310] flex flex-col justify-end overflow-hidden bg-black/80" onClick={() => { if (!busy) onClose(); }}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={label || title} onClick={(event) => event.stopPropagation()}
        className="dfl-bottom-sheet safe-bottom mx-auto flex max-h-[calc(100dvh-12px)] w-full max-w-md flex-col overflow-y-auto overscroll-contain rounded-t-[28px] bg-zinc-950 px-5 pt-3 pb-[max(28px,env(safe-area-inset-bottom))] shadow-[0_-10px_40px_rgba(0,0,0,.5)]">
        <div aria-hidden="true" className="mx-auto mb-2 h-1.5 w-11 shrink-0 rounded-full bg-zinc-700" />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 pt-2">
            <h2 className="text-lg font-black text-zinc-50">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{subtitle}</p>}
          </div>
          <button type="button" aria-label="Fechar" disabled={busy} onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-zinc-400 active:scale-90 disabled:opacity-40"><X size={20} /></button>
        </div>
        <div className="mt-3 flex flex-col">{children}</div>
        {note && <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-zinc-400"><Info size={14} className="mt-0.5 shrink-0" />{note}</p>}
      </div>
    </div>
  );
}

export function OneShareOption({ icon, title, description, trailing, disabled, expanded, onClick }: {
  icon: ReactNode; title: string; description: string; trailing?: ReactNode; disabled?: boolean; expanded?: boolean; onClick: () => void;
}) {
  return (
    <button type="button" disabled={disabled} aria-expanded={expanded} onClick={onClick}
      className="flex min-h-[72px] w-full items-center gap-3 border-b border-zinc-800/80 py-3 text-left last:border-b-0 active:bg-zinc-900/60 disabled:opacity-50">
      <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-500/10 text-emerald-300">{icon}</span>
      <span className="min-w-0 flex-1">
        <b className="block text-sm text-zinc-100">{title}</b>
        <small className="mt-0.5 block text-[11px] leading-snug text-zinc-400">{description}</small>
      </span>
      <span aria-hidden="true" className="shrink-0 text-zinc-500">{trailing ?? <ChevronRight size={18} />}</span>
    </button>
  );
}
