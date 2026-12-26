'use client';
// Caderno V67: temas do relatório em linhas, no lugar das abas na visão geral.
import { Bike, Boxes, ChevronRight, ClipboardCheck, Receipt, Wallet } from 'lucide-react';

export type ReportTopic = 'financeiro' | 'operacao' | 'despesas' | 'estoque' | 'qualidade';
const TOPICS = [
  { key: 'financeiro', label: 'Pedidos e vendas', icon: Receipt, color: 'text-emerald-300' },
  { key: 'operacao', label: 'Entregas e motoboys', icon: Bike, color: 'text-sky-300' },
  { key: 'despesas', label: 'Despesas e acertos', icon: Wallet, color: 'text-orange-300' },
  { key: 'estoque', label: 'Estoque e compras', icon: Boxes, color: 'text-teal-300' },
  { key: 'qualidade', label: 'Qualidade dos dados', icon: ClipboardCheck, color: 'text-zinc-300' },
] as const;

export function ReportTopicLinks({ onOpen }: { onOpen: (topic: ReportTopic) => void }) {
  return <nav aria-label="Temas do relatório" className="divide-y divide-white/[.07] border-y border-white/[.07]">
    {TOPICS.map(({ key, label, icon: Icon, color }) => <button key={key} type="button" onClick={() => onOpen(key)} className="flex min-h-14 w-full items-center gap-3 px-2 text-left text-sm font-bold text-zinc-100 active:scale-[.99]">
      <Icon size={18} className={color} aria-hidden="true" /><span className="min-w-0 flex-1">{label}</span><ChevronRight size={16} className="text-zinc-500" aria-hidden="true" />
    </button>)}
  </nav>;
}
