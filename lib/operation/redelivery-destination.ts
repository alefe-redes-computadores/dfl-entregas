/**
 * Destino aprendido numa nova tentativa. O endereço original nunca é trocado: só o ponto de navegação e a
 * referência do pedido, com o que havia antes preservado em `destination_history`.
 * Card, Maps/Waze, cópia de rota e o aviso de instruções alteradas já leem esses campos.
 */
import type { RedeliveryRequest } from './redelivery-request';

export type DestinationChannel = 'site' | 'whatsapp' | 'ligacao' | 'outro';
export type DestinationSnapshot = { at: string; source: DestinationChannel; previous_maps_link: string; previous_observation: string };

type Holder = {
  maps_link?: string; observation?: string; destination_history?: DestinationSnapshot[];
  redelivery_request?: RedeliveryRequest | null; return_to_store?: { attempt_id?: string } | null;
};
export type DestinationPatch = { maps_link?: string; observation?: string; destination_history?: DestinationSnapshot[] };

export const pointLink = (point: { lat: number; lng: number }) => `https://www.google.com/maps/search/?api=1&query=${point.lat},${point.lng}`;

const withReference = (observation: string, reference: string) => {
  const current = observation.trim(), line = `Referência do cliente: ${reference.trim()}`;
  if (!reference.trim() || current.toLocaleLowerCase('pt-BR').includes(reference.trim().toLocaleLowerCase('pt-BR'))) return current;
  // Uma referência nova substitui a anterior do cliente; o restante da observação permanece.
  const rest = current.split(' · ').filter(part => part && !part.startsWith('Referência do cliente: '));
  return [...rest, line].join(' · ');
};

export function destinationPatch(delivery: Holder, news: { mapsLink?: string; reference?: string }, source: DestinationChannel, at: string): DestinationPatch | null {
  const before = String(delivery.maps_link || ''), note = String(delivery.observation || '');
  const maps_link = String(news.mapsLink || '').trim() || before;
  const observation = withReference(note, String(news.reference || ''));
  if (maps_link === before && observation === note.trim()) return null;
  return {
    ...(maps_link !== before ? { maps_link } : {}), ...(observation !== note.trim() ? { observation } : {}),
    destination_history: [...(delivery.destination_history || []), { at, source, previous_maps_link: before, previous_observation: note }].slice(-10),
  };
}

/** Informação recebida por fora do Site (WhatsApp, ligação). Versão 0: um pedido vindo do Site sempre prevalece. */
export function registerCustomerReturn(delivery: Holder, input: { channel: Exclude<DestinationChannel, 'site'>; mapsLink?: string; point?: { lat: number; lng: number } | null; reference?: string; asksRetry: boolean }, at: string) {
  const attempt = delivery.return_to_store?.attempt_id;
  if (!attempt) throw new Error('Este retorno não está mais pendente.');
  const reference = String(input.reference || '').trim().slice(0, 160);
  const mapsLink = input.point ? pointLink(input.point) : String(input.mapsLink || '').trim();
  if (mapsLink && !/^https?:\/\/\S+$/i.test(mapsLink)) throw new Error('Cole um link de localização válido.');
  if (!mapsLink && !reference && !input.asksRetry) throw new Error('Informe a localização, a referência ou o pedido de nova tentativa.');
  const patch: DestinationPatch & { redelivery_request?: RedeliveryRequest } = destinationPatch(delivery, { mapsLink, reference }, input.channel, at) || {};
  const current = delivery.redelivery_request?.attempt_id === attempt ? delivery.redelivery_request : null;
  const learned = { ...(reference ? { reference } : {}), ...(input.point ? { location: input.point } : {}) };
  if (current) patch.redelivery_request = { ...current, ...learned };
  else if (input.asksRetry) patch.redelivery_request = { attempt_id: attempt, version: 0, requested_at: at, status: 'requested', fee_cents: null, fee_state: 'none', channel: input.channel, ...learned };
  return patch;
}

/** Aceite dito por telefone ou WhatsApp, só para pedido registrado pelo operador (o do Site se aceita no Site). */
export function acceptManualFee(delivery: Holder): RedeliveryRequest {
  const current = delivery.redelivery_request;
  if (!current?.channel || current.attempt_id !== delivery.return_to_store?.attempt_id || current.status !== 'confirmed' || current.fee_state !== 'proposed') throw new Error('Não há taxa aguardando este aceite.');
  return { ...current, fee_state: 'accepted' };
}
