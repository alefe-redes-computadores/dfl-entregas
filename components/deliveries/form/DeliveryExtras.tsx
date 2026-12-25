'use client';
import { ClipboardList, FlaskConical, SlidersHorizontal, Timer } from 'lucide-react';

type Props = {
  open: boolean;
  onOpen: (open: boolean) => void;
  observation: string;
  onObservation: (value: string) => void;
  urgent: boolean;
  onUrgent: (value: boolean) => void;
  testRecord: boolean;
  onTestRecord: (value: boolean) => void;
  operationalRecord: boolean;
  onOperationalRecord: (value: boolean) => void;
  /** Classificação de identidade da loja, exibida só quando se aplica. */
  children?: React.ReactNode;
};

/** Opções adicionais do pedido: a mesma composição no cadastro e na edição. */
export function DeliveryExtras({ open, onOpen, observation, onObservation, urgent, onUrgent, testRecord, onTestRecord, operationalRecord, onOperationalRecord, children }: Props) {
  const active = [urgent ? 'Urgente' : '', testRecord ? 'Registro de teste' : '', operationalRecord ? 'Registro operacional' : ''].filter(Boolean).join(' · ');
  return (
    <details data-delivery-section="advanced" className="scroll-mt-24" open={open} onToggle={event => onOpen(event.currentTarget.open)}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 text-base font-bold text-zinc-50"><SlidersHorizontal size={21} aria-hidden="true" className="shrink-0 text-zinc-200" /><span data-extras-title="true" className="min-w-0 flex-1">Opções adicionais{active ? <small className="block text-xs font-medium text-amber-300">{active}</small> : <small className="block truncate text-xs font-medium text-zinc-500">{observation.trim() || 'Observações, urgência e registros'}</small>}</span></summary>
      <div className="mt-2 flex flex-col gap-3">
        <div data-delivery-section="notes" className="flex scroll-mt-24 flex-col gap-2">
          <label htmlFor="dfl-delivery-observation" className="text-xs font-semibold text-zinc-400">Observação, complemento e referência</label>
          <textarea id="dfl-delivery-observation" rows={3} placeholder="Informações importantes: portão, complemento, referência..." value={observation} onChange={event => onObservation(event.target.value)} className="min-h-[88px] resize-none rounded-2xl border border-zinc-800 bg-zinc-900/50 px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none" />
        </div>
        <label data-delivery-section="priority" className="flex min-h-14 scroll-mt-24 cursor-pointer items-center gap-3 rounded-2xl bg-zinc-900 px-3.5 py-2.5">
          <Timer size={20} aria-hidden="true" className="shrink-0 text-orange-300" />
          <span className="min-w-0 flex-1"><b className="block text-sm text-zinc-100">Entrega urgente</b><small className="block text-[11px] text-zinc-500">Prioridade na organização da rota.</small></span>
          <input type="checkbox" checked={urgent} onChange={event => onUrgent(event.target.checked)} className="h-5 w-5 accent-orange-400" />
        </label>
      </div>
      <label className={`mt-2 flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 ${testRecord ? 'bg-amber-500/[.09]' : 'bg-zinc-900'}`}>
        <FlaskConical size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-violet-300" />
        <span className="min-w-0 flex-1"><b className="block text-sm text-zinc-100">Registro de teste</b><small className="mt-0.5 block text-[11px] leading-relaxed text-zinc-500">Fora dos indicadores, rankings e volumes. Mantém o histórico; não apaga valores nem movimentos de estoque.</small></span>
        <input type="checkbox" checked={testRecord} onChange={event => onTestRecord(event.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-amber-400" />
      </label>
      {children}
      <label className={`mt-2 flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 ${operationalRecord ? 'bg-violet-500/[.09]' : 'bg-zinc-900'}`}>
        <ClipboardList size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-sky-300" />
        <span className="min-w-0 flex-1"><b className="block text-sm text-zinc-100">Registro operacional</b><small className="mt-0.5 block text-[11px] leading-relaxed text-zinc-500">Retirada de balcão ou lançamento interno. Continua no financeiro, mas não conta em frequência, ranking ou benefícios do cliente.</small></span>
        <input type="checkbox" checked={operationalRecord} onChange={event => onOperationalRecord(event.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
      </label>
    </details>
  );
}
