'use client';

import { useMemo, useState } from 'react';
import { MapPin, Plus, StickyNote } from 'lucide-react';
import type { Customer, CustomerRelationshipScope } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { customerAddresses } from '@/lib/customer-contact-book';
import { notesForContext, RELATIONSHIP_NOTE_MAX_CHARS } from '@/lib/customer-relationship-notes';
import { toast } from '@/lib/operational-toast';

type Props = {
  customer: Customer;
  /** Destino em foco (pedido ou ficha). Sem ele, a aba Endereço pede a escolha explícita. */
  addressId?: string | null;
  /** Pedido em foco. Sem ele, a aba Pedido fica indisponível. */
  delivery?: { id: string; label: string } | null;
};

const scopeLabel: Record<CustomerRelationshipScope, string> = { customer: 'Cliente', address: 'Endereço', order: 'Pedido' };
const scopeHint: Record<CustomerRelationshipScope, string> = {
  customer: 'Informação do cliente',
  address: 'Informação do destino',
  order: 'Observação do pedido',
};

const dateLabel = (iso: string) => {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay ? 'Hoje' : date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
};

/** Histórico de relacionamento com escopos independentes (EN02/EN24, FREEZE E01-D04). */
export function CustomerRelationshipHistory({ customer, addressId, delivery }: Props) {
  const addNote = useAppStore(state => state.addCustomerRelationshipNote);
  const addresses = useMemo(() => customerAddresses(customer), [customer]);
  const [scope, setScope] = useState<CustomerRelationshipScope>('customer');
  // Só um destino conhecido é pré-selecionado; sem ele (ou com ID fora do cadastro) a escolha é explícita,
  // para uma informação de portão/interfone nunca cair no endereço principal por engano.
  const [chosenAddressId, setChosenAddressId] = useState<string | null>(addressId && addresses.some(item => item.id === addressId) ? addressId : null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const activeAddress = addresses.find(item => item.id === chosenAddressId) ?? null;
  const orderUnavailable = scope === 'order' && !delivery;
  const addressUnavailable = scope === 'address' && !activeAddress;
  const notes = notesForContext(customer, {
    scope,
    addressId: activeAddress?.id,
    deliveryId: delivery?.id,
  });
  // Observação permanente legada do cliente, exibida apenas na aba Cliente e sem ser copiada para pedidos.
  const legacy = scope === 'customer' ? customer.observation?.trim() : '';
  const canSubmit = !busy && text.trim().length > 0 && !orderUnavailable && !addressUnavailable;

  const submit = async () => {
    if (!canSubmit) return;
    const submitted = text;
    setBusy(true);
    try {
      await addNote(customer.id, {
        scope,
        text,
        addressId: scope === 'address' ? activeAddress?.id : undefined,
        addressSnapshot: scope === 'address' ? activeAddress?.address : undefined,
        deliveryId: scope === 'order' ? delivery?.id : undefined,
      });
      // Texto digitado durante uma gravação lenta (offline) nunca é apagado.
      setText(current => current === submitted ? '' : current);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível registrar a informação.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Histórico de relacionamento" className="rounded-[24px] border border-zinc-800 bg-zinc-900/70 p-4">
      <h2 className="text-sm font-black text-zinc-100">Relacionamento</h2>
      <p className="mt-1 text-xs text-zinc-500">{customer.name} · Histórico contextual</p>

      <div role="tablist" aria-label="Escopo da informação" className="mt-3 flex gap-1.5">
        {(['customer', 'address', 'order'] as const).map(item => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={scope === item}
            onClick={() => setScope(item)}
            className={`min-h-10 rounded-full px-4 text-xs font-bold transition-colors ${scope === item ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            {scopeLabel[item]}
          </button>
        ))}
      </div>

      {scope === 'address' && (
        addresses.length ? (
          <div className="mt-3 flex items-center gap-2 text-sm font-bold text-zinc-100">
            <MapPin size={16} className="shrink-0 text-emerald-400" />
            {addresses.length > 1 || !activeAddress ? (
              <select
                aria-label="Endereço desta informação"
                value={activeAddress?.id ?? ''}
                onChange={event => setChosenAddressId(event.target.value || null)}
                className="min-h-10 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-2 text-sm text-zinc-100"
              >
                {!activeAddress && <option value="">Escolha o endereço desta informação</option>}
                {addresses.map(item => <option key={item.id} value={item.id}>{item.address}</option>)}
              </select>
            ) : <span className="truncate">{activeAddress.address}</span>}
          </div>
        ) : <p className="mt-3 text-xs text-amber-300">Este cliente não tem endereço cadastrado para vincular a informação.</p>
      )}
      {scope === 'order' && (
        <p className="mt-3 text-xs text-zinc-400">
          {delivery ? `Vinculado exclusivamente ao pedido ${delivery.label}` : 'Abra a partir de um pedido para registrar informações exclusivas dele.'}
        </p>
      )}

      <ul className="mt-3 space-y-2" aria-live="polite">
        {legacy ? (
          <li className="rounded-2xl bg-zinc-800/70 p-3">
            <p className="flex items-start gap-2 text-sm font-semibold text-zinc-100"><StickyNote size={16} className="mt-0.5 shrink-0 text-amber-400" />{legacy}</p>
            <p className="mt-1.5 pl-6 text-[11px] text-zinc-500">Observação do cliente · cadastro</p>
          </li>
        ) : null}
        {notes.map(note => (
          <li key={note.id} className="rounded-2xl bg-zinc-800/70 p-3">
            <p className="flex items-start gap-2 whitespace-pre-wrap break-words text-sm font-semibold text-zinc-100"><StickyNote size={16} className="mt-0.5 shrink-0 text-amber-400" />{note.text}</p>
            <p className="mt-1.5 pl-6 text-[11px] text-zinc-500">{scopeHint[scope]} · {dateLabel(note.created_at)}</p>
          </li>
        ))}
        {!notes.length && !legacy && !orderUnavailable && !addressUnavailable && (
          <li className="rounded-2xl border border-dashed border-zinc-800 p-3 text-xs text-zinc-500">Nenhuma informação registrada neste escopo.</li>
        )}
      </ul>

      <label className="mt-3 block">
        <span className="sr-only">Registrar uma informação útil</span>
        <textarea
          value={text}
          maxLength={RELATIONSHIP_NOTE_MAX_CHARS}
          onChange={event => setText(event.target.value)}
          disabled={orderUnavailable || addressUnavailable}
          placeholder={addressUnavailable && addresses.length ? 'Escolha o endereço acima para registrar' : 'Registrar uma informação útil...'}
          rows={3}
          className="w-full resize-none rounded-2xl border border-zinc-700 bg-zinc-950 p-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none disabled:opacity-50"
        />
      </label>
      <button
        type="button"
        onClick={() => void submit()}
        disabled={!canSubmit}
        className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-sm font-black text-zinc-950 transition-opacity disabled:bg-zinc-800 disabled:text-zinc-500"
      >
        <Plus size={16} />{busy ? 'Registrando…' : 'Registrar informação'}
      </button>
    </section>
  );
}
