'use client';

import { useMemo, useState } from 'react';
import { ChevronRight, ExternalLink, Link2, Map as MapIcon, MapPin, MessageCircle, ShieldCheck, Zap } from 'lucide-react';
import { toast } from 'sonner';
import type { Customer, Delivery } from '@/types';
import { customerLocationPatch, destinationNeedsCheck, resolveDestination } from '@/lib/operation/destination-authority';
import { geoEvidence } from '@/lib/operation/geo-evidence';
import { useDestinationEvaluation, useGeoEvidenceVersion } from '@/hooks/useDestinationEvaluation';
import { locationOrigin } from '@/lib/operation/resolved-location';
import { trustedMapsLink } from '@/lib/maps';
import { writeClipboardText } from '@/lib/native/clipboard';
import { operationalErrorExplanation } from '@/lib/operational-toast';

const HEADLINE = {
  not_found: ['Não encontrei este endereço com segurança.', 'Pode haver um erro no nome da rua ou no número. Confirme a localização antes de enviar o pedido ao motoboy.'],
  suggested: ['Encontrei só um local aproximado.', 'Confira o ponto no mapa antes de enviar o pedido ao motoboy.'],
  search: ['Este endereço ainda não tem localização confirmada.', 'O mapa abriria apenas uma pesquisa pelo texto, que pode cair em outro lugar.'],
} as const;

/** AD07–AD13: estado real do destino e como resolvê-lo, na própria ficha. O endereço digitado nunca é trocado aqui. */
export function LocationStatusCard({ delivery, customer, onSaveOrder, onSaveCustomer }: {
  delivery: Delivery; customer?: Customer | null;
  onSaveOrder: (link: string) => Promise<unknown>;
  onSaveCustomer?: (patch: Partial<Customer>) => Promise<unknown>;
}) {
  const [pasting, setPasting] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [onlyOrder, setOnlyOrder] = useState(false);
  useGeoEvidenceVersion();
  const single = useMemo(() => [delivery], [delivery]);
  useDestinationEvaluation(single);
  const destination = resolveDestination(delivery, customer || undefined);
  if (destination.state === 'missing') return null;

  const run = async (action: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(true);
    try { await action(); toast.success(done); setPasting(false); setDraft(''); }
    catch (error) { toast.error(operationalErrorExplanation(error)); }
    finally { setBusy(false); }
  };
  const saveLink = () => {
    const link = draft.trim();
    if (!trustedMapsLink(link) || locationOrigin(link) !== 'point') { toast.error('Cole o link da localização, do Google Maps ou do Waze. Um link de pesquisa não serve.'); return; }
    void run(() => onSaveOrder(link), 'Localização confirmada neste pedido.');
  };
  const askCustomer = () => void run(
    () => writeClipboardText(`Olá! Para a entrega chegar certinho em ${delivery.address_string}, pode me enviar sua localização pelo WhatsApp?`),
    'Mensagem copiada. Envie ao cliente e cole aqui o link que ele mandar.');

  if (!destinationNeedsCheck(destination.state)) {
    const offer = destination.state === 'order' && !onlyOrder && customer && onSaveCustomer
      ? customerLocationPatch(customer, delivery.address_string, destination.savedLink, `loc-${delivery.id}`) : null;
    const alreadySaved = offer && !offer.isNewAddress && customer && resolveDestination({ ...delivery, maps_link: '' }, customer).savedLink === destination.savedLink;
    return (
      <section data-location-status="confirmed" aria-label="Localização de entrega" className="space-y-3">
        <div className="rounded-2xl bg-emerald-500/[.08] px-4 py-3">
          <p className="flex items-center gap-2 text-xs font-bold text-emerald-300"><ShieldCheck size={15} aria-hidden="true" />{destination.state === 'automatic' ? 'Localização encontrada no mapa' : 'Localização confirmada'}</p>
          <p className="mt-1 text-xs text-zinc-400">{destination.state === 'automatic' ? 'Endereço e número conferem.' : destination.state === 'customer' ? 'Salva no cadastro do cliente.' : 'Link salvo neste pedido.'} É o destino usado nas rotas e nas mensagens ao motoboy.</p>
          <a href={destination.url} target="_blank" rel="noreferrer" className="mt-2 flex min-h-11 items-center gap-2 border-t border-emerald-400/10 text-xs font-bold text-emerald-300"><MapIcon size={15} aria-hidden="true" /><span className="flex-1">Abrir no mapa</span><ExternalLink size={14} aria-hidden="true" /></a>
        </div>
        {offer && !alreadySaved && (
          <div className="space-y-2 px-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300"><Zap size={14} aria-hidden="true" />Sugestão do Ligeiro</p>
            <p className="text-sm font-bold text-zinc-100">Aproveitar esta localização nos próximos pedidos?</p>
            <p className="text-xs text-zinc-400">{offer.isNewAddress ? 'Entra como outro endereço deste cliente, sem criar outro cadastro.' : 'Fica ligada ao endereço existente, sem criar outro cadastro.'}</p>
            <button type="button" disabled={busy} onClick={() => void run(() => onSaveCustomer!(offer.patch), 'Endereço do cliente atualizado.')} className="min-h-12 w-full rounded-2xl bg-emerald-400 text-sm font-bold text-zinc-950 disabled:opacity-50">{offer.isNewAddress ? 'Salvar como outro endereço' : 'Atualizar endereço do cliente'}</button>
            <button type="button" onClick={() => setOnlyOrder(true)} className="min-h-12 w-full rounded-2xl border border-zinc-800 text-sm font-semibold text-zinc-200">Usar somente neste pedido</button>
          </div>
        )}
      </section>
    );
  }

  const state = destination.state as keyof typeof HEADLINE;
  const [title, detail] = HEADLINE[state];
  const evidence = geoEvidence(delivery.address_string);
  const suggestion = state === 'suggested' && evidence && evidence.kind !== 'not_found'
    ? `https://www.google.com/maps/search/?api=1&query=${evidence.point.lat},${evidence.point.lng}` : '';
  return (
    <section data-location-status={state} aria-label="Localização de entrega" className="space-y-2">
      <div className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/[.07] p-4">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-amber-300"><span className="flex items-center gap-1.5"><Zap size={15} aria-hidden="true" />Ligeiro</span><span>Localização pendente</span></div>
        <p className="text-base font-bold leading-snug text-zinc-50">{title}</p>
        <p className="text-xs leading-relaxed text-zinc-400">{detail}</p>
        {suggestion && (
          <div className="rounded-xl bg-amber-500/[.07] p-3">
            <p className="text-[11px] text-zinc-400">Possível local</p>
            <a href={suggestion} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-between gap-2 text-xs font-bold text-amber-300">Conferir endereço sugerido<ChevronRight size={15} aria-hidden="true" /></a>
            <button type="button" disabled={busy} onClick={() => void run(() => onSaveOrder(suggestion), 'Localização confirmada neste pedido.')} className="min-h-11 text-xs font-bold text-zinc-200 disabled:opacity-50">Conferi: é este o local</button>
          </div>
        )}
        {state === 'search' && <a href={destination.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-between gap-2 text-xs font-bold text-amber-300"><span className="flex items-center gap-2"><MapPin size={15} aria-hidden="true" />Pesquisar o endereço no mapa</span><ChevronRight size={15} aria-hidden="true" /></a>}
        <button type="button" disabled={busy} onClick={askCustomer} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-400 text-sm font-bold text-zinc-950 disabled:opacity-50"><MessageCircle size={17} aria-hidden="true" />Pedir localização ao cliente</button>
        {pasting ? (
          <div className="flex gap-2">
            <input autoFocus aria-label="Link da localização" inputMode="url" value={draft} onChange={event => setDraft(event.target.value)} placeholder="https://maps.app.goo.gl/…" className="min-h-12 min-w-0 flex-1 rounded-2xl border border-amber-500/30 bg-zinc-950 px-3 text-sm text-zinc-100" />
            <button type="button" disabled={busy || !draft.trim()} onClick={saveLink} className="min-h-12 rounded-2xl bg-amber-400 px-4 text-sm font-bold text-zinc-950 disabled:opacity-50">Salvar</button>
          </div>
        ) : (
          <button type="button" onClick={() => setPasting(true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-amber-500/40 text-sm font-bold text-amber-300"><Link2 size={17} aria-hidden="true" />Colar link da localização</button>
        )}
      </div>
      <p className="px-1 text-[11px] text-zinc-500">O endereço original permanece preservado.</p>
    </section>
  );
}
