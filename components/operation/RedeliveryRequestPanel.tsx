'use client';
import { useState } from 'react';
import { MapPin, MessageCircle } from 'lucide-react';
import type { RedeliveryRequest } from '@/lib/operation/redelivery-request';
import { amountBR } from '@/lib/format-money';
import { parseMoneyDraft } from '@/lib/route-cash-flow';

type Choice = { decision: 'confirmed' | 'declined'; feeCents?: number | null };

/** Pedido do cliente dentro do próprio retorno: decidir é a ação principal; a taxa fica recolhida. */
export function RedeliveryRequestPanel({ request, disabled, onDecide, onAccepted }: { request: RedeliveryRequest; disabled: boolean; onDecide: (choice: Choice) => void; onAccepted: () => void }) {
  const [fee, setFee] = useState('');
  const price = request.fee_cents ? `R$ ${amountBR(request.fee_cents / 100)}` : '';
  const state = request.status === 'requested' ? 'O cliente pediu nova tentativa'
    : request.status === 'declined' ? 'Pedido do cliente recusado'
    : request.fee_state === 'proposed' ? `Aguardando o cliente aceitar ${price}`
    : request.fee_state === 'accepted' ? `Taxa de ${price} aceita: cobrar na entrega`
    : 'Nova tentativa confirmada, sem cobrança';
  return <section className="space-y-2 border-l-2 border-sky-400/60 pl-3">
    <p className="flex items-center gap-1.5 text-xs font-bold text-sky-200"><MessageCircle size={14} aria-hidden="true"/>{state}</p>
    {/* O cartão diz o que existe para achar o cliente: ponto, só referência ou só o contato. */}
    <p className="text-[11px] text-zinc-500">{request.location ? 'Com localização nova' : request.reference ? 'Só referência, sem ponto no mapa' : 'Só contato: use o endereço do pedido'}{request.channel ? ` · informado por ${request.channel === 'ligacao' ? 'ligação' : request.channel === 'whatsapp' ? 'WhatsApp' : 'outro meio'}` : ''}</p>
    {request.note && <p className="text-xs text-zinc-300">“{request.note}”</p>}
    {request.reference && <p className="text-xs text-zinc-400">Referência: {request.reference}</p>}
    {request.location && <a className="inline-flex min-h-10 items-center gap-1.5 text-xs font-bold text-sky-300" target="_blank" rel="noopener noreferrer"
      href={`https://www.google.com/maps/search/?api=1&query=${request.location.lat},${request.location.lng}`}><MapPin size={14} aria-hidden="true"/>Ver o ponto enviado</a>}
    {request.status === 'requested' && <>
      <details><summary className="flex min-h-10 cursor-pointer items-center text-[11px] font-bold text-zinc-400">Cobrar uma taxa (opcional)</summary>
        <input inputMode="decimal" aria-label="Taxa da nova tentativa em reais" placeholder="0,00" value={fee} onChange={event => setFee(event.target.value)} className="h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"/>
      </details>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <button type="button" disabled={disabled} onClick={() => onDecide({ decision: 'confirmed', feeCents: Math.round(parseMoneyDraft(fee) * 100) || null })} className="min-h-12 rounded-xl bg-sky-400 px-3 text-xs font-black text-zinc-950 disabled:opacity-40">{parseMoneyDraft(fee) > 0 ? 'Propor taxa ao cliente' : 'Confirmar sem cobrança'}</button>
        <button type="button" disabled={disabled} onClick={() => onDecide({ decision: 'declined' })} className="min-h-12 rounded-xl px-3 text-xs font-bold text-zinc-400 disabled:opacity-40">Recusar</button>
      </div>
    </>}
    {/* "Definir posteriormente": confirmar agora e, se precisar, propor a taxa antes da saída. */}
    {request.status === 'confirmed' && request.fee_state === 'none' && <details>
      <summary className="flex min-h-10 cursor-pointer items-center text-[11px] font-bold text-zinc-400">Definir uma taxa depois (opcional)</summary>
      <div className="space-y-2">
        <input inputMode="decimal" aria-label="Taxa da nova tentativa em reais" placeholder="0,00" value={fee} onChange={event => setFee(event.target.value)} className="h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"/>
        <button type="button" disabled={disabled || !(parseMoneyDraft(fee) > 0)} onClick={() => onDecide({ decision: 'confirmed', feeCents: Math.round(parseMoneyDraft(fee) * 100) })} className="min-h-12 w-full rounded-xl bg-sky-400 px-3 text-xs font-black text-zinc-950 disabled:opacity-40">Propor taxa ao cliente</button>
      </div>
    </details>}
    {request.fee_state === 'proposed' && request.channel && <button type="button" disabled={disabled} onClick={onAccepted} className="min-h-12 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">Cliente aceitou a taxa</button>}
    {request.fee_state === 'proposed' && <button type="button" disabled={disabled} onClick={() => onDecide({ decision: 'confirmed' })} className="min-h-10 text-xs font-bold text-zinc-300 underline underline-offset-4 disabled:opacity-40">Dispensar a taxa</button>}
  </section>;
}
