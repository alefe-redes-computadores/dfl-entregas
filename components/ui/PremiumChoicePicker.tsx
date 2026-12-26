'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, ChevronDown, Circle, Plus, Search, X, type LucideIcon } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { temporalTouch } from '@/components/ui/TemporalSelectionSheet';

export type PremiumChoice = { value: string; label: string; disabled?: boolean; description?: string; icon?: LucideIcon; iconClass?: string };

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly PremiumChoice[];
  disabled?: boolean;
  id?: string;
  /** DS06, escolha de entidade: ícone e cor próprios, cadastro no próprio seletor e confirmação explícita. */
  icon?: LucideIcon;
  iconClass?: string;
  create?: { label: string; onCreate: () => void };
  confirm?: boolean;
  /** Gatilho discreto, alinhado à direita, para filtros em linha. */
  compact?: boolean;
  sheetTitle?: string;
  sheetIcon?: LucideIcon;
};

/** R287: seleção controlada, sem select nativo, com área tátil e filtro em listas extensas. */
export function PremiumChoicePicker({ label, value, onChange, options, disabled = false, id, icon: Icon, iconClass = 'text-sky-300', create, confirm = false, compact = false, sheetTitle, sheetIcon: SheetIcon }: Props) {
  const [pending, setPending] = useState(value);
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
        onClick={() => { temporalTouch(); setOpen(true); setSearch(''); setPending(value); }}
        onKeyDown={event => { if (event.key === 'ArrowDown') { event.preventDefault(); setPending(value); setOpen(true); } }}
        className={`flex min-h-12 items-center gap-2 rounded-2xl text-sm font-bold text-zinc-100 transition-colors active:bg-zinc-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-50 ${compact ? 'ml-auto max-w-full justify-end px-2 text-right' : 'w-full justify-between border border-zinc-700/80 bg-transparent px-4 text-left'}`}>
        <span className="min-w-0 flex-1 line-clamp-2 leading-tight">{active?.label ?? 'Escolher opção'}</span>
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
            <span aria-hidden="true" className="mx-auto -mt-1 h-1 w-10 shrink-0 rounded-full bg-zinc-700" />
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex min-w-0 items-center gap-2 text-lg font-bold text-zinc-50">{SheetIcon && <SheetIcon size={20} className="shrink-0 text-emerald-300" aria-hidden="true" />}{sheetTitle ?? label}</h2>
              <button ref={closeRef} type="button" aria-label="Fechar" onClick={() => setOpen(false)} className="grid h-11 w-11 place-items-center rounded-full text-zinc-300"><X size={20} /></button>
            </div>
            {options.length > 7 && <label className="flex min-h-12 items-center gap-2 rounded-full border border-zinc-700 px-4">
              <Search size={15} className="text-zinc-500" aria-hidden="true" />
              <input aria-label={`Buscar em ${label}`} value={search} onChange={event => setSearch(event.target.value)}
                placeholder="Buscar..." className="min-w-0 flex-1 bg-transparent text-sm text-zinc-100 outline-none" />
            </label>}
            <div id={panelId} role="listbox" aria-label={label} className="min-h-0 space-y-2 overflow-y-auto overscroll-contain">
              {visible.map(option => { const selected = option.value === (confirm ? pending : value); const OptionIcon = option.icon ?? Icon; return <button key={option.value} type="button" role="option" aria-selected={selected}
                disabled={option.disabled} onClick={() => { temporalTouch(); if (confirm) { setPending(option.value); return; } onChange(option.value); setOpen(false); setSearch(''); triggerRef.current?.focus(); }}
                className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl px-4 text-left text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-40 ${selected ? 'bg-emerald-500/10 text-emerald-200' : 'bg-zinc-800/70 text-zinc-200'}`}>
                {OptionIcon && <OptionIcon size={18} strokeWidth={1.75} className={`shrink-0 ${option.iconClass ?? iconClass}`} aria-hidden="true" />}
                <span className="min-w-0 flex-1 break-words">{option.label}{option.description && <span className="block text-[11px] font-medium text-zinc-400">{option.description}</span>}</span>
                {selected ? <CheckCircle2 size={18} className="shrink-0 text-emerald-300" aria-hidden="true" /> : <Circle size={18} className="shrink-0 text-zinc-600" aria-hidden="true" />}
              </button>; })}
              {!visible.length && <p className="p-3 text-xs text-zinc-500">Nenhuma opção encontrada.</p>}
            </div>
            {create && <button type="button" onClick={() => { setOpen(false); create.onCreate(); }} className="flex min-h-11 items-center gap-2 px-1 text-sm font-semibold text-sky-300"><Plus size={16} aria-hidden="true" />{create.label}</button>}
            {confirm && <button type="button" onClick={() => { temporalTouch(); onChange(pending); setOpen(false); setSearch(''); triggerRef.current?.focus(); }} className="min-h-12 w-full rounded-2xl bg-emerald-500 text-sm font-bold text-zinc-950">Confirmar seleção</button>}
          </section>
        </div>, document.body)}
    </div>
  );
}
