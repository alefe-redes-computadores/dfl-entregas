'use client';

import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { navigationDestinationPoint } from '@/lib/maps';

type Channel = 'whatsapp' | 'ligacao' | 'outro';
export type CustomerReturnInput = { channel: Channel; mapsLink: string; point: { lat: number; lng: number } | null; reference: string; asksRetry: boolean };

/** OI18: o que o cliente informou por fora do Site entra uma vez e vale no pedido, no histórico e na rota. */
export function CustomerReturnSheet({ name, orderLabel, otherActive, hasRequest, saving, onClose, onSave }: { name: string; orderLabel: string; otherActive: string[]; hasRequest: boolean; saving: boolean; onClose: () => void; onSave: (input: CustomerReturnInput) => void }) {
  const [channel, setChannel] = useState<Channel>('whatsapp');
  const [link, setLink] = useState('');
  const [reference, setReference] = useState('');
  const [asksRetry, setAsksRetry] = useState(!hasRequest);
  const panel = useRef<HTMLElement>(null), close = useRef<HTMLButtonElement>(null);
  useOperationalDialog(panel, onClose, { priority: 340, initialFocus: close });
  if (typeof document === 'undefined') return null;
  const save = () => onSave({ channel, mapsLink: link.trim(), point: navigationDestinationPoint(link.trim()), reference: reference.trim(), asksRetry: !hasRequest && asksRetry });
  return createPortal(
    <div className="fixed inset-0 z-[340] flex items-end justify-center bg-black/75" onClick={onClose}>
      <section ref={panel} role="dialog" aria-modal="true" aria-label="Atualizar informações" onClick={event => event.stopPropagation()}
        className="max-h-[calc(100dvh-16px)] w-full max-w-md space-y-3 overflow-y-auto rounded-t-[28px] bg-zinc-900 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0"><h2 className="text-lg font-bold text-zinc-50">Atualizar informações</h2><p className="truncate text-xs text-zinc-400">{name}</p></div>
          <button ref={close} type="button" aria-label="Fechar" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full text-zinc-300"><X size={20}/></button>
        </div>
        {/* OI13: com dois pedidos abertos, fica explícito em qual a informação entra. */}
        {otherActive.length > 0 && <p data-other-orders className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-100">Vale só para {orderLabel}. Este cliente também tem {otherActive.join(', ')} em aberto.</p>}
        <p className="text-xs font-semibold text-zinc-400">Informação recebida por</p>
        <div className="grid grid-cols-3 gap-2">{([['whatsapp', 'WhatsApp'], ['ligacao', 'Ligação'], ['outro', 'Outro']] as const).map(([key, label]) =>
          <button key={key} type="button" aria-pressed={channel === key} onClick={() => setChannel(key)} className={`min-h-11 rounded-full text-xs font-bold ${channel === key ? 'bg-zinc-700 text-zinc-50' : 'bg-zinc-800/60 text-zinc-400'}`}>{label}</button>)}</div>
        <label className="block text-xs font-semibold text-zinc-400">Localização atualizada
          <input value={link} onChange={event => setLink(event.target.value)} inputMode="url" placeholder="Cole o link da localização" className="mt-1 h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"/>
        </label>
        <label className="block text-xs font-semibold text-zinc-400">Referências e observações
          <textarea value={reference} onChange={event => setReference(event.target.value)} rows={3} maxLength={160} placeholder="Ex.: portão azul, entrada pela lateral" className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 text-sm text-zinc-100"/>
        </label>
        {!hasRequest && <button type="button" role="checkbox" aria-checked={asksRetry} onClick={() => setAsksRetry(value => !value)} className="flex min-h-12 w-full items-center gap-3 text-left text-sm font-semibold text-zinc-200">
          <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border ${asksRetry ? 'border-emerald-400 bg-emerald-400 text-zinc-950' : 'border-zinc-600'}`}>{asksRetry && <Check size={14} strokeWidth={3}/>}</span>
          Cliente pediu nova tentativa
        </button>}
        <button type="button" disabled={saving || (!link.trim() && !reference.trim() && !(asksRetry && !hasRequest))} onClick={save} className="min-h-12 w-full rounded-2xl bg-emerald-500 text-sm font-bold text-zinc-950 disabled:opacity-40">{saving ? 'Salvando...' : 'Salvar atualização'}</button>
      </section>
    </div>, document.body);
}
