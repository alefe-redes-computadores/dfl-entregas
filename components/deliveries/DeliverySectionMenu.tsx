'use client';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, ListTree, X } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { deliverySections, type DeliverySectionKey } from './DeliverySectionHeader';

/** Atalho "Ir para seção": só lista o que existe na tela neste momento. */
export function DeliverySectionMenu() {
  const [available, setAvailable] = useState<DeliverySectionKey[] | null>(null);
  const panel = useRef<HTMLElement>(null), close = useRef<HTMLButtonElement>(null);
  const dismiss = () => setAvailable(null);
  useOperationalDialog(panel, dismiss, { enabled: available !== null, priority: 340, initialFocus: close });
  const target = (key: DeliverySectionKey) => document.querySelector<HTMLElement>(`[data-delivery-section="${key}"]`);
  const go = (key: DeliverySectionKey) => {
    dismiss();
    const node = target(key);
    // A seção pode estar dentro de um grupo recolhido.
    for (let box = node?.closest('details'); box; box = box.parentElement?.closest('details')) box.open = true;
    window.setTimeout(() => node?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };
  return <>
    <button type="button" aria-label="Ir para seção" aria-haspopup="dialog" aria-expanded={available !== null}
      onClick={() => setAvailable((Object.keys(deliverySections) as DeliverySectionKey[]).filter(key => target(key)))}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-zinc-300 active:scale-95"><ListTree size={21} /></button>
    {available && typeof document !== 'undefined' && createPortal(
      <div className="fixed inset-0 z-[340] flex items-end justify-center bg-black/70" onClick={dismiss}>
        <section ref={panel} role="dialog" aria-modal="true" aria-label="Ir para seção" onClick={event => event.stopPropagation()}
          className="max-h-[calc(100dvh-24px)] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-zinc-900 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between"><h2 className="text-lg font-bold text-zinc-50">Ir para seção</h2>
            <button ref={close} type="button" aria-label="Fechar" onClick={dismiss} className="grid h-11 w-11 place-items-center rounded-full text-zinc-300"><X size={20} /></button></div>
          <p className="mb-2 text-xs text-zinc-500">Acesso rápido às informações do pedido</p>
          {available.map(key => { const { label, Icon, text, surface } = deliverySections[key]; return (
            <button key={key} type="button" onClick={() => go(key)} className="flex min-h-12 w-full items-center gap-3 text-left">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${surface} ${text}`}><Icon size={19} aria-hidden="true" /></span>
              <span className={`min-w-0 flex-1 text-sm font-semibold ${text}`}>{label}</span>
              <ChevronRight size={17} className="shrink-0 text-zinc-500" aria-hidden="true" />
            </button>); })}
        </section>
      </div>, document.body)}
  </>;
}
