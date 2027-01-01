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
  const [terms, setTerms] = useState<'free' | 'fee' | 'later'>('free');
  const feeCents = Math.round(parseMoneyDraft(fee) * 100);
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
    {request.location && <a className="inline-flex min-h-10 items-center gap-1.5 text-xs font-bold text-emerald-300" target="_blank" rel="noopener noreferrer"
      href={`https://www.google.com/maps/search/?api=1&query=${request.location.lat},${request.location.lng}`}><MapPin size={14} aria-hidden="true"/>Ver o ponto enviado</a>}
    {request.status === 'requested' && <>
      <fieldset className="space-y-1">
        <legend className="pb-1 text-xs font-bold text-zinc-200">Condições da nova tentativa</legend>
        {([['free', 'Sem cobrança adicional'], ['fee', 'Cobrar nova taxa de entrega'], ['later', 'Definir posteriormente']] as const).map(([value, label]) =>
          <label key={value} className="flex min-h-11 items-center gap-3 text-xs text-zinc-300">
            <input type="radio" name={`terms-${request.attempt_id}`} checked={terms === value} onChange={() => setTerms(value)} className="h-4 w-4 accent-sky-400"/>{label}
          </label>)}
      </fieldset>
      {terms === 'fee' && <>
        <input inputMode="decimal" aria-label="Taxa da nova tentativa em reais" placeholder="0,00" value={fee} onChange={event => setFee(event.target.value)} className="h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"/>
        <p className="text-[11px] text-zinc-500">A saída só é liberada depois que o cliente aceitar a taxa.</p>
      </>}
      {/* Indefinida não confirma: o cliente não recebe promessa antes de a loja decidir o valor. */}
      {terms === 'later' && <p className="text-[11px] text-zinc-500">O pedido do cliente continua aguardando; nada é prometido até você escolher.</p>}
      <p className="text-[11px] text-zinc-500">A remuneração do motoboy segue as regras de sempre, à parte da taxa do cliente.</p>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <button type="button" disabled={disabled || terms === 'later' || (terms === 'fee' && !(feeCents > 0))} onClick={() => onDecide({ decision: 'confirmed', feeCents: terms === 'fee' ? feeCents : null })} className="min-h-12 rounded-xl bg-sky-400 px-3 text-xs font-black text-zinc-950 disabled:opacity-40">{terms === 'fee' ? 'Propor taxa ao cliente' : 'Confirmar nova tentativa'}</button>
        <button type="button" disabled={disabled} onClick={() => onDecide({ decision: 'declined' })} className="min-h-12 rounded-xl px-3 text-xs font-bold text-zinc-400 disabled:opacity-40">Recusar</button>
      </div>
    </>}
    {/* "Definir posteriormente": confirmar agora e, se precisar, propor a taxa antes da saída. */}
    {request.status === 'confirmed' && request.fee_state === 'none' && <details>
      <summary className="flex min-h-10 cursor-pointer items-center text-[11px] font-bold text-zinc-400">Definir uma taxa depois (opcional)</summary>
      <div className="space-y-2">
        <input inputMode="decimal" aria-label="Taxa da nova tentativa em reais" placeholder="0,00" value={fee} onChange={event => setFee(event.target.value)} className="h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"/>
        <button type="button" disabled={disabled || !(parseMoneyDraft(fee) > 0)} onClick={() => onDecide({ decision: 'confirmed', feeCents })} className="min-h-12 w-full rounded-xl bg-sky-400 px-3 text-xs font-black text-zinc-950 disabled:opacity-40">Propor taxa ao cliente</button>
      </div>
    </details>}
    {request.fee_state === 'proposed' && request.channel && <button type="button" disabled={disabled} onClick={onAccepted} className="min-h-12 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">Cliente aceitou a taxa</button>}
    {request.fee_state === 'proposed' && <button type="button" disabled={disabled} onClick={() => onDecide({ decision: 'confirmed' })} className="min-h-10 text-xs font-bold text-zinc-300 underline underline-offset-4 disabled:opacity-40">Dispensar a taxa</button>}
  </section>;
}
