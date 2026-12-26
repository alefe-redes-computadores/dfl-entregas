'use client';
import { readClipboard } from '@/lib/native/clipboard';
import { useState } from 'react';
import { ClipboardPaste, Mic, NotebookPen } from 'lucide-react';
import { FilterSheet } from '@/components/ui/FilterSheet';
import { toast } from '@/lib/operational-toast';

type Recognition = { lang: string; start: () => void; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null };
const recognitionClass = () => typeof window === 'undefined' ? undefined
  : ((window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => Recognition) | undefined;

/** DS24: corrige a observação sem abrir o cadastro inteiro. A observação vinda do Site não é editada aqui. */
export function ObservationQuickEdit({ value, onSave }: { value: string; onSave: (next: string) => Promise<void> }) {
  const [open, setOpen] = useState(false), [draft, setDraft] = useState(''), [busy, setBusy] = useState(false), [listening, setListening] = useState(false);
  const Speech = recognitionClass();
  const append = (text: string) => setDraft(old => [old.trim(), text.trim()].filter(Boolean).join(' ').slice(0, 500));
  const paste = async () => { const read = await readClipboard(); if (read.state === 'text') append(read.text); else if (read.state === 'empty') toast.info('A área de transferência está vazia.'); else toast.error('Não foi possível colar. Toque no campo e use o colar do teclado.'); };
  const dictate = () => {
    if (!Speech) return;
    const recognition = new Speech(); recognition.lang = 'pt-BR';
    recognition.onresult = event => append(event.results[0]?.[0]?.transcript || '');
    recognition.onerror = () => toast.error('O ditado não respondeu. Use o microfone do teclado.');
    recognition.onend = () => setListening(false);
    setListening(true); recognition.start();
  };
  const save = async () => {
    setBusy(true);
    try { await onSave(draft.trim()); toast.success('Observação atualizada.'); setOpen(false); }
    catch { toast.error('Não foi possível salvar a observação.'); }
    finally { setBusy(false); }
  };
  const tool = 'flex min-h-11 items-center justify-center gap-2 rounded-xl bg-zinc-800/70 text-xs font-bold text-zinc-200 disabled:opacity-40';
  return <>
    <button type="button" onClick={() => { setDraft(value); setOpen(true); }} className="flex min-h-11 items-center gap-2 text-xs font-bold text-amber-300"><NotebookPen size={15} aria-hidden="true"/>{value ? 'Alterar observação' : 'Adicionar observação'}</button>
    {open && <FilterSheet title="Alterar observação" closeLabel="Fechar observação" headerIcon={<NotebookPen size={18} aria-hidden="true"/>} onClose={() => { if (!busy) setOpen(false); }}>
      <div className="space-y-3">
        <textarea aria-label="Observação do pedido" value={draft} maxLength={500} rows={4} onChange={event => setDraft(event.target.value)} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 text-sm text-zinc-100"/>
        <div className={Speech ? 'grid grid-cols-2 gap-2' : 'grid gap-2'}>
          {Speech && <button type="button" disabled={listening} onClick={dictate} className={tool}><Mic size={15} aria-hidden="true"/>{listening ? 'Ouvindo…' : 'Ditado'}</button>}
          <button type="button" onClick={() => void paste()} className={tool}><ClipboardPaste size={15} aria-hidden="true"/>Colar</button>
        </div>
        <button type="button" disabled={busy || draft.trim() === value.trim()} onClick={() => void save()} className="min-h-12 w-full rounded-xl bg-amber-400 text-sm font-black text-zinc-950 disabled:opacity-40">{busy ? 'Salvando…' : 'Salvar alteração'}</button>
      </div>
    </FilterSheet>}
  </>;
}
