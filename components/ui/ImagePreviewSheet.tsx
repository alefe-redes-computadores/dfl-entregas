'use client';

import { useEffect, useRef, useState } from 'react';
import { Copy, Download, Image as ImageIcon, Send, ZoomIn, ZoomOut } from 'lucide-react';
import { FilterSheet } from '@/components/ui/FilterSheet';

const STEPS = [100, 150, 200, 300];
const clamp = (value: number) => Math.min(STEPS[STEPS.length - 1], Math.max(STEPS[0], value));

/** Prévia de imagem gerada (DS25/DS26): conferir antes de enviar. Só amplia a imagem; a tela atrás não se move. */
export function ImagePreviewSheet({ title, src, alt, onClose, onSend, onSave, onCopy, sendLabel = 'Enviar', busy = false }: {
  title: string; src: string; alt: string; onClose: () => void;
  onSend: () => void; onSave?: () => void; onCopy?: () => void; sendLabel?: string; busy?: boolean;
}) {
  const [zoom, setZoom] = useState(STEPS[0]);
  const viewport = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const step = (direction: 1 | -1) => setZoom(value => direction > 0
    ? STEPS.find(item => item > value + 1) ?? STEPS[STEPS.length - 1]
    : [...STEPS].reverse().find(item => item < value - 1) ?? STEPS[0]);

  // Pinça com dois dedos amplia só a imagem; um dedo continua rolando dentro da área.
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    let start = 0, base = STEPS[0];
    const distance = (touches: TouchList) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    const down = (event: TouchEvent) => { if (event.touches.length === 2) { start = distance(event.touches); base = zoomRef.current; } };
    const move = (event: TouchEvent) => { if (event.touches.length === 2 && start) { event.preventDefault(); setZoom(clamp(base * distance(event.touches) / start)); } };
    const up = (event: TouchEvent) => { if (event.touches.length < 2) start = 0; };
    element.addEventListener('touchstart', down, { passive: true });
    element.addEventListener('touchmove', move, { passive: false });
    element.addEventListener('touchend', up);
    element.addEventListener('touchcancel', up);
    return () => {
      element.removeEventListener('touchstart', down);
      element.removeEventListener('touchmove', move);
      element.removeEventListener('touchend', up);
      element.removeEventListener('touchcancel', up);
    };
  }, []);
  const tool = 'flex min-h-12 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-3 text-xs font-bold text-zinc-200 active:scale-95 disabled:opacity-40';
  return (
    <FilterSheet title={title} onClose={onClose} closeLabel="Fechar prévia" headerIcon={<ImageIcon size={18} aria-hidden="true" />}>
      <div ref={viewport} onDoubleClick={() => setZoom(value => value > STEPS[0] ? STEPS[0] : STEPS[2])} className="max-h-[58dvh] touch-pan-x touch-pan-y overflow-auto overscroll-contain rounded-2xl bg-black">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} draggable={false} style={{ width: `${zoom}%`, maxWidth: 'none' }} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" disabled={zoom <= STEPS[0]} onClick={() => step(-1)} className={tool}><ZoomOut size={16} aria-hidden="true" />Reduzir</button>
        <button type="button" disabled={zoom >= STEPS[STEPS.length - 1]} onClick={() => step(1)} className={tool}><ZoomIn size={16} aria-hidden="true" />Ampliar</button>
        {onSave && <button type="button" onClick={onSave} className={tool}><Download size={16} aria-hidden="true" />Salvar</button>}
        {onCopy && <button type="button" onClick={onCopy} className={tool}><Copy size={16} aria-hidden="true" />Copiar mensagem</button>}
      </div>
      <button type="button" onClick={onSend} disabled={busy} aria-busy={busy} className="mt-3 flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-4 text-sm font-black text-zinc-950 active:scale-95 disabled:opacity-60">
        <Send size={16} aria-hidden="true" />{busy ? 'Preparando…' : sendLabel}
      </button>
    </FilterSheet>
  );
}
