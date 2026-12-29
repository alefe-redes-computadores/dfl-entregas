'use client';
import { AlertTriangle, CheckCircle2, Link2, Map as MapIcon, Navigation } from 'lucide-react';
import { AddressAutocomplete } from '@/components/deliveries/AddressAutocomplete';
import { AddressParts } from '@/components/deliveries/AddressParts';
import { DestinationCard } from '@/components/deliveries/DestinationCard';
import { KnownAddressSuggestion } from '@/components/deliveries/KnownAddressSuggestion';
import { LocationEvidencePreview } from '@/components/deliveries/LocationEvidencePreview';
import { NavigationLinkAssistance } from '@/components/deliveries/NavigationLinkAssistance';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { splitAddressReference } from '@/lib/operation/address-reference';
import type { CustomerAddress, OrderOrigin } from '@/types';
import { platformName } from './platform';

type Card = React.ComponentProps<typeof DestinationCard>;
type Props = {
  cardKey: string;
  partsKey?: string;
  address: string;
  neighborhood: string;
  mapsLink: string;
  origin: OrderOrigin;
  pinOrigin: Card['origin'];
  completed: Card['completed'];
  issue: string | null;
  audit: { status: string; title: string; desc: string } | null | undefined;
  onAddress: (value: string) => void;
  onParts: (value: string) => void;
  onNeighborhood: (value: string) => void;
  onMapsLinkDetected: (value: string) => void;
  onManualLink: (value: string) => void;
  onMoveReference: (address: string, reference: string) => void;
  /** Cliente do pedido e a troca para um endereço dele (desenho 08). */
  customerId?: string;
  onUseKnown: (entry: CustomerAddress) => void;
  complement: string;
  reference: string;
  onComplement: (value: string) => void;
  onReference: (value: string) => void;
  /** Contexto exclusivo do cadastro (ex.: rota já aberta neste endereço). */
  children?: React.ReactNode;
};

const showLocation = () => { const box = document.querySelector<HTMLDetailsElement>('[data-delivery-location]'); if (box) { box.open = true; box.scrollIntoView({ behavior: 'smooth', block: 'center' }); } };

/** Endereço, localização e conferências: a mesma composição no cadastro e na edição. */
export function DeliveryDestination({ cardKey, partsKey, address, neighborhood, mapsLink, origin, pinOrigin, completed, issue, audit, onAddress, onParts, onNeighborhood, onMapsLinkDetected, onManualLink, onMoveReference, customerId, onUseKnown, complement, reference: landmark, onComplement, onReference, children }: Props) {
  const reference = splitAddressReference(address);
  const review = audit && !['precise', 'good'].includes(audit.status) ? audit : null;
  return (
    <section id="dfl-delivery-address" data-delivery-section="address" className={`flex scroll-mt-24 flex-col gap-3 transition-colors ${issue ? 'rounded-2xl ring-1 ring-red-500/40' : ''}`}>
      <h2 className="sr-only">Endereço de entrega</h2>
      <DestinationCard key={cardKey} address={address} neighborhood={neighborhood} invalid={Boolean(issue)} origin={pinOrigin} completed={completed}
        location={
          <details data-delivery-location><summary title="Ver no mapa" className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-bold text-emerald-300"><MapIcon size={18} className="shrink-0" aria-hidden="true" />Ver localização</summary><div className="mt-3 space-y-3">
            <div className="mt-1 flex flex-col gap-1.5">
              <label className="flex items-center gap-1 text-xs font-semibold text-zinc-400"><Link2 size={13} className="text-sky-400" /> Link Manual / Coordenadas (Opcional)</label>
              <input type="text" placeholder="Link do Maps ou coordenadas" value={mapsLink} onChange={event => onManualLink(event.target.value)} className="h-12 rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none" />
            </div>
            <LocationEvidencePreview address={address} mapsLink={mapsLink} sourceLabel={platformName(origin)} />
            <NavigationLinkAssistance address={address} mapsLink={mapsLink} /></div></details>
        }>
        <AddressAutocomplete value={address} onChange={onAddress} onNeighborhoodResolved={onNeighborhood} onMapsLinkDetected={onMapsLinkDetected}
          placeholder="Ex: Rua Zeca Mota, 123 — Alvorada" label="Endereço da Entrega*" onLocation={showLocation} localityHint="Patos de Minas · MG" />
        <AddressParts key={partsKey} value={address} onChange={onParts} onNeighborhood={onNeighborhood} />
      </DestinationCard>
      <div data-delivery-section="address-details" className="grid gap-2 sm:grid-cols-2">
        {([['dfl-address-complement', 'Complemento', 'Apartamento, bloco, casa…', complement, onComplement], ['dfl-address-reference', 'Ponto de referência', 'Perto de…', landmark, onReference]] as const).map(([id, label, hint, value, change]) => <label key={id} htmlFor={id} className="flex flex-col gap-1 text-xs font-semibold text-zinc-400">{label} (opcional)
          <input id={id} type="text" autoComplete="off" maxLength={120} placeholder={hint} value={value} onChange={event => change(event.target.value)} className="h-12 rounded-2xl border border-zinc-800 bg-zinc-900/50 px-4 text-sm font-medium text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none" />
        </label>)}
      </div>
      <KnownAddressSuggestion customerId={customerId} address={address} mapsLink={mapsLink} onUse={onUseKnown} />
      {children}
      {reference && <LigeiroNote domain="rotas" text={`“${reference.reference}” parece referência, não endereço.`} action="Mover para o ponto de referência" onAction={() => onMoveReference(reference.address, reference.reference)} />}
      {issue && <p role="status" className="rounded-xl bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300">{issue}</p>}
      {review && <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-400 transition-all">
        <div className="mt-0.5 shrink-0">{review.status === 'precise' ? <Navigation size={16} /> : review.status === 'good' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}</div>
        <div className="flex flex-1 flex-col"><span className="text-xs font-bold">{review.title}</span><span className="mt-0.5 text-[11px] leading-relaxed text-zinc-300">{review.desc}</span></div>
      </div>}
    </section>
  );
}
