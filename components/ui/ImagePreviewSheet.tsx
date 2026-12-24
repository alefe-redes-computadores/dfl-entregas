'use client';

import { useState } from 'react';
import { Copy, Download, Image as ImageIcon, Send, ZoomIn, ZoomOut } from 'lucide-react';
import { FilterSheet } from '@/components/ui/FilterSheet';

const STEPS = [100, 150, 200, 300];

/** Prévia de imagem gerada (DS25/DS26): conferir antes de enviar. Só amplia a imagem; a tela atrás não se move. */
export function ImagePreviewSheet({ title, src, alt, onClose, onSend, onSave, onCopy, sendLabel = 'Enviar', busy = false }: {
  title: string; src: string; alt: string; onClose: () => void;
  onSend: () => void; onSave?: () => void; onCopy?: () => void; sendLabel?: string; busy?: boolean;
}) {
  const [step, setStep] = useState(0);
  const tool = 'flex min-h-12 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-3 text-xs font-bold text-zinc-200 active:scale-95 disabled:opacity-40';
  return (
    <FilterSheet title={title} onClose={onClose} closeLabel="Fechar prévia" headerIcon={<ImageIcon size={18} aria-hidden="true" />}>
      <div className="max-h-[52dvh] overflow-auto overscroll-contain rounded-2xl bg-black">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} style={{ width: `${STEPS[step]}%`, maxWidth: 'none' }} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" disabled={step === 0} onClick={() => setStep(value => value - 1)} className={tool}><ZoomOut size={16} aria-hidden="true" />Reduzir</button>
        <button type="button" disabled={step === STEPS.length - 1} onClick={() => setStep(value => value + 1)} className={tool}><ZoomIn size={16} aria-hidden="true" />Ampliar</button>
        {onSave && <button type="button" onClick={onSave} className={tool}><Download size={16} aria-hidden="true" />Salvar</button>}
        {onCopy && <button type="button" onClick={onCopy} className={tool}><Copy size={16} aria-hidden="true" />Copiar mensagem</button>}
      </div>
      <button type="button" onClick={onSend} disabled={busy} aria-busy={busy} className="mt-3 flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-4 text-sm font-black text-zinc-950 active:scale-95 disabled:opacity-60">
        <Send size={16} aria-hidden="true" />{busy ? 'Preparando…' : sendLabel}
      </button>
    </FilterSheet>
  );
}
