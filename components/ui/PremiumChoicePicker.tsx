'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, ChevronDown, Circle, Search, X } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { temporalTouch } from '@/components/ui/TemporalSelectionSheet';

export type PremiumChoice = { value: string; label: string; disabled?: boolean };

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly PremiumChoice[];
  disabled?: boolean;
  id?: string;
};

/** R287: seleção controlada, sem select nativo, com área tátil e filtro em listas extensas. */
export function PremiumChoicePicker({ label, value, onChange, options, disabled = false, id }: Props) {
  const autoId = useId();
  const panelId = id ? `${id}-choices` : `${autoId}-choices`;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null), closeRef = useRef<HTMLButtonElement>(null);
  useOperationalDialog(panelRef, () => setOpen(false), { enabled: open, priority: 350, initialFocus: closeRef });
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  const active = options.find(option => option.value === value);
  const visible = useMemo(() => {
    const query = search.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
    if (!query) return options;
    return options.filter(option => option.label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').includes(query));
  }, [options, search]);
  return (
    <div ref={rootRef} className="min-w-0 w-full" data-dfl-premium-choice={label}>
      <button ref={triggerRef} id={id} type="button" disabled={disabled} aria-label={label} aria-expanded={open}
        aria-controls={panelId} aria-haspopup="listbox"
        onClick={() => { temporalTouch(); setOpen(true); setSearch(''); }}
        onKeyDown={event => { if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); } }}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-zinc-700/80 bg-transparent px-4 text-left text-sm font-bold text-zinc-100 transition-colors active:bg-zinc-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-50">
        <span className="min-w-0 flex-1 truncate">{active?.label ?? 'Escolher opção'}</span>
        <ChevronDown size={17} className="shrink-0 text-sky-300" />
      </button>
      {open && !disabled && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[350] flex items-end justify-center bg-black/75" onClick={() => setOpen(false)}>
          <section ref={panelRef} role="dialog" aria-modal="true" aria-label={label} onClick={event => event.stopPropagation()}
            onKeyDown={event => {
              if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
              event.preventDefault();
              const items = Array.from(panelRef.current?.querySelectorAll<HTMLButtonElement>('button[role="option"]:not(:disabled)') || []);
              if (!items.length) return;
              const index = items.indexOf(document.activeElement as HTMLButtonElement);
              const next = event.key === 'ArrowDown' ? (index + 1) % items.length : (index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length);
              items[next]?.focus();
            }}
            className="flex max-h-[85dvh] w-full max-w-md flex-col gap-3 rounded-t-[28px] bg-zinc-900 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-zinc-50">{label}</h2>
              <button ref={closeRef} type="button" aria-label="Fechar" onClick={() => setOpen(false)} className="grid h-11 w-11 place-items-center rounded-full text-zinc-300"><X size={20} /></button>
            </div>
            {options.length > 7 && <label className="flex min-h-12 items-center gap-2 rounded-full border border-zinc-700 px-4">
              <Search size={15} className="text-zinc-500" aria-hidden="true" />
              <input aria-label={`Buscar em ${label}`} value={search} onChange={event => setSearch(event.target.value)}
                placeholder="Buscar..." className="min-w-0 flex-1 bg-transparent text-sm text-zinc-100 outline-none" />
            </label>}
            <div id={panelId} role="listbox" aria-label={label} className="min-h-0 space-y-2 overflow-y-auto overscroll-contain">
              {visible.map(option => { const selected = option.value === value; return <button key={option.value} type="button" role="option" aria-selected={option.value === value}
                disabled={option.disabled} onClick={() => { temporalTouch(); onChange(option.value); setOpen(false); setSearch(''); triggerRef.current?.focus(); }}
                className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl px-4 text-left text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-40 ${selected ? 'bg-emerald-500/10 text-emerald-200' : 'bg-zinc-800/70 text-zinc-200'}`}>
                <span className="min-w-0 break-words">{option.label}</span>
                {selected ? <CheckCircle2 size={18} className="shrink-0 text-emerald-300" aria-hidden="true" /> : <Circle size={18} className="shrink-0 text-zinc-600" aria-hidden="true" />}
              </button>; })}
              {!visible.length && <p className="p-3 text-xs text-zinc-500">Nenhuma opção encontrada.</p>}
            </div>
          </section>
        </div>, document.body)}
    </div>
  );
}
