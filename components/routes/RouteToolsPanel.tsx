'use client';

import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, ClipboardCheck, FileText, ListOrdered, MessageCircle, MoreHorizontal, Navigation, Wrench, Zap, type LucideIcon } from 'lucide-react';

type Entry = { title: string; hint: string; onClick: () => void; disabled?: boolean };
type Quick = { label: string; aria: string; onClick: () => void; Icon: LucideIcon; tone: string };

function Row({ Icon, tone, title, hint, trailing, onClick, disabled, expanded }: { Icon: LucideIcon; tone: string; title: string; hint: string; trailing?: ReactNode; onClick: () => void; disabled?: boolean; expanded?: boolean }) {
  return <button type="button" onClick={onClick} disabled={disabled} aria-expanded={expanded} className="flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left active:bg-zinc-800/40 disabled:opacity-50">
    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${tone}`}><Icon size={19} aria-hidden="true" /></span>
    <span className="min-w-0 flex-1"><strong className="block text-sm font-black text-zinc-100">{title}</strong><small className="block text-[11px] text-zinc-400">{hint}</small></span>
    {trailing || <ChevronRight size={16} className="shrink-0 text-zinc-500" aria-hidden="true" />}
  </button>;
}

/** RT01 (GOLD 183): uma só composição de ferramentas; o que não se aplica à etapa da rota não aparece. */
export function RouteToolsPanel({ id, open, onToggle, organize, intelligence, departure, onSend, onMaps, onDetails, others }: {
  id: string; open: boolean; onToggle: () => void;
  organize?: Entry; intelligence?: ReactNode; departure?: Entry;
  onSend?: () => void; onMaps: () => void; onDetails?: () => void; others?: ReactNode;
}) {
  const [showIntelligence, setShowIntelligence] = useState(false);
  const [showOthers, setShowOthers] = useState(false);
  const quick = [
    onSend && { label: 'Enviar rota', aria: 'Enviar rota pelo WhatsApp', onClick: onSend, Icon: MessageCircle, tone: 'text-emerald-300' },
    { label: 'Abrir trajeto', aria: 'Abrir trajeto no Google Maps', onClick: onMaps, Icon: Navigation, tone: 'text-sky-300' },
    onDetails && { label: 'Detalhes', aria: 'Ver detalhes da rota', onClick: onDetails, Icon: FileText, tone: 'text-zinc-300' },
  ].filter(Boolean) as Quick[];
  return <section data-dfl-route-tools-r4="true" className="border-t border-zinc-800">
    <button type="button" aria-label="Ferramentas da rota" aria-expanded={open} aria-controls={id} onClick={onToggle} className="flex min-h-14 w-full items-center gap-3 p-3 text-left">
      <Wrench size={19} className="shrink-0 text-zinc-400" aria-hidden="true" />
      <span className="min-w-0 flex-1"><strong className="block text-sm font-black text-zinc-100">Ferramentas da rota</strong><small className="block text-[11px] text-zinc-400">Organização, inteligência e comunicação</small></span>
      <ChevronDown size={16} className={`shrink-0 text-zinc-500 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
    </button>
    {open && <div id={id} className="border-t border-zinc-800">
      {organize && <Row Icon={ListOrdered} tone="bg-sky-500/10 text-sky-300" {...organize} />}
      {intelligence && <>
        <Row Icon={Zap} tone="bg-emerald-500/10 text-emerald-300" title="Inteligência da rota" hint="Percurso, custos e oportunidades" expanded={showIntelligence} onClick={() => setShowIntelligence(value => !value)}
          trailing={<ChevronDown size={16} className={`shrink-0 text-zinc-500 ${showIntelligence ? 'rotate-180' : ''}`} aria-hidden="true" />} />
        {showIntelligence && <div className="mx-3 mb-2 rounded-2xl bg-emerald-500/[.07] px-4 py-3">{intelligence}</div>}
      </>}
      {departure && <Row Icon={ClipboardCheck} tone="bg-amber-500/10 text-amber-300" {...departure} />}
      <div role="region" aria-label="Ferramentas e compartilhamento" className="flex gap-1 border-t border-zinc-800 px-2 py-2">
        {quick.map(({ label, aria, onClick, Icon, tone }) => <button key={label} type="button" aria-label={aria} onClick={onClick} className="flex min-h-16 flex-1 flex-col items-center justify-center gap-1 rounded-xl active:bg-zinc-800/50">
          <Icon size={20} className={tone} aria-hidden="true" /><b className="text-[11px] text-zinc-100">{label}</b>
        </button>)}
      </div>
      {others && <div className="border-t border-zinc-800">
        <button type="button" aria-expanded={showOthers} onClick={() => setShowOthers(value => !value)} className="flex min-h-12 w-full items-center gap-3 px-3 text-left text-xs font-bold text-zinc-300"><MoreHorizontal size={18} className="text-zinc-500" aria-hidden="true" />Outras ferramentas<ChevronDown size={15} className={`ml-auto text-zinc-500 ${showOthers ? 'rotate-180' : ''}`} aria-hidden="true" /></button>
        {showOthers && <div className="flex flex-col gap-2 px-3 pb-3">{others}</div>}
      </div>}
    </div>}
  </section>;
}
