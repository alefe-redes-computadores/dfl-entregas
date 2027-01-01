'use client';
import { readClipboard } from '@/lib/native/clipboard';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ClipboardPaste, Delete, Grid3x3, Hash, RotateCcw, X } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { temporalTouch } from '@/components/ui/TemporalSelectionSheet';

export type IdentifierField = { key: string; label: string; length: number; max: number; value: string };

const digitsOnly = (text: string, max: number) => text.replace(/\D/g, '').slice(0, max);

/** DS45: casas e teclado próprios. Zeros à esquerda ficam; formato completo não é identificação validada. */
export function OrderIdentifierSheet({ platform, fields, onConfirm }: {
  platform: string; fields: IdentifierField[]; onConfirm: (values: Record<string, string>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [active, setActive] = useState('');
  const [note, setNote] = useState('');
  const panel = useRef<HTMLElement>(null), close = useRef<HTMLButtonElement>(null);
  const dismiss = () => setOpen(false);
  useOperationalDialog(panel, dismiss, { enabled: open, priority: 345, initialFocus: close });
  const field = fields.find(item => item.key === active) ?? fields[0];
  const current = values[field.key] ?? '';
  const write = (next: string) => {
    temporalTouch(); setNote('');
    setValues(all => ({ ...all, [field.key]: next }));
    const index = fields.findIndex(item => item.key === field.key);
    if (next.length === field.length && next.length > current.length && fields[index + 1] && !(values[fields[index + 1].key] ?? '')) setActive(fields[index + 1].key);
  };
  const paste = async () => {
    const read = await readClipboard();
    if (read.state !== 'text') { setNote(read.state === 'empty' ? 'A área de transferência está vazia.' : 'Não foi possível ler a área de transferência. Digite os números no teclado abaixo.'); return; }
      const groups = read.text.match(/\d+/g) ?? [];
      const found: Record<string, string> = {};
      for (const item of fields) {
        const at = groups.findIndex(group => group.length === item.length);
        if (at >= 0) found[item.key] = groups.splice(at, 1)[0];
      }
      if (!Object.keys(found).length) { setNote('Nenhum número no formato desta plataforma.'); return; }
      setValues(all => ({ ...all, ...found })); setNote('Colado. Confira antes de confirmar.');
  };
  const filled = fields.some(item => values[item.key]);

  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => { temporalTouch(); setValues(Object.fromEntries(fields.map(item => [item.key, item.value]))); setActive(fields[0].key); setNote(''); setOpen(true); }}
      className="flex min-h-11 items-center gap-2 text-xs font-bold text-sky-300"><Grid3x3 size={15} aria-hidden="true" />Digitar no teclado numérico</button>
    {open && typeof document !== 'undefined' && createPortal(
      <div className="fixed inset-0 z-[345] flex items-end justify-center bg-black/75" onClick={dismiss}>
        <section ref={panel} role="dialog" aria-modal="true" aria-label="Identificar pedido" onClick={event => event.stopPropagation()}
          className="max-h-[calc(100dvh-16px)] w-full max-w-md space-y-3 overflow-y-auto overscroll-contain rounded-t-[28px] bg-zinc-900 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold text-zinc-50"><Hash size={19} className="text-violet-300" aria-hidden="true" />Identificar pedido <span className="text-xs font-semibold text-zinc-400">{platform}</span></h2>
            <button ref={close} type="button" aria-label="Fechar" onClick={dismiss} className="grid h-11 w-11 place-items-center rounded-full text-zinc-300"><X size={20} /></button>
          </div>
          {fields.map(item => { const text = values[item.key] ?? ''; const boxes = Math.max(item.length, text.length); return (
            <button key={item.key} type="button" aria-pressed={field.key === item.key} aria-label={item.label + ': ' + (text || 'vazio')} onClick={() => setActive(item.key)} className="block w-full text-left">
              <span className="mb-1 flex justify-between text-xs text-zinc-400"><span>{item.label}</span><span className="tabular-nums">{text.length}/{item.length} dígitos</span></span>
              <span className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${boxes}, minmax(0, 1fr))` }}>
                {Array.from({ length: boxes }, (_, i) => <span key={i} className={`grid h-12 place-items-center rounded-xl border bg-zinc-800/70 text-lg font-black tabular-nums text-zinc-50 ${field.key === item.key && i === Math.min(text.length, boxes - 1) ? 'border-sky-400' : 'border-zinc-700'}`}>{text[i] ?? '–'}</span>)}
              </span>
            </button>); })}
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => void paste()} className="flex min-h-11 items-center gap-1.5 text-xs font-bold text-sky-300"><ClipboardPaste size={14} aria-hidden="true" />Colar identificação</button>
            <span role="status" className="text-right text-[11px] text-zinc-400">{note || 'Digitando ' + field.label.toLowerCase()}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(key => <button key={key} type="button" onClick={() => write(digitsOnly(current + key, field.max))} className="h-12 rounded-2xl bg-zinc-800 text-lg font-bold text-zinc-50 active:scale-95">{key}</button>)}
            <button type="button" aria-label="Limpar campo" onClick={() => write('')} className="grid h-12 place-items-center rounded-2xl bg-zinc-800 text-zinc-300 active:scale-95"><RotateCcw size={18} /></button>
            <button type="button" onClick={() => write(digitsOnly(current + '0', field.max))} className="h-12 rounded-2xl bg-zinc-800 text-lg font-bold text-zinc-50 active:scale-95">0</button>
            <button type="button" aria-label="Apagar dígito" onClick={() => write(current.slice(0, -1))} className="grid h-12 place-items-center rounded-2xl bg-zinc-800 text-zinc-300 active:scale-95"><Delete size={19} /></button>
          </div>
          <button type="button" disabled={!filled} onClick={() => { onConfirm(values); dismiss(); }} className="min-h-12 w-full rounded-2xl bg-sky-400 text-sm font-black text-zinc-950 disabled:opacity-40">Confirmar identificação</button>
        </section>
      </div>, document.body)}
  </>;
}
