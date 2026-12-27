/**
 * Uma só decisão sobre para onde navegar, usada por card, ficha, mensagem, rota e navegação.
 * Ordem soberana (AD07): link do próprio pedido > mapa salvo no MESMO endereço do cliente >
 * correspondência automática exata > possível correspondência > não encontrada.
 * Link de pesquisa montado pelo texto NÃO é localização; endereço diferente não herda mapa.
 */
import type { Customer, Delivery } from '@/types';
import { cleanAddressForMaps, navigationDestinationPoint, trustedMapsLink } from '@/lib/maps';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { locationOrigin } from '@/lib/operation/resolved-location';
import { geoEvidence, type GeoEvidence } from '@/lib/operation/geo-evidence';

export type DestinationState = 'order' | 'customer' | 'automatic' | 'suggested' | 'search' | 'not_found' | 'missing';
/** Só link salvo ou correspondência exata dispensam conferência antes da saída. */
export const destinationNeedsCheck = (state: DestinationState) => state !== 'order' && state !== 'customer' && state !== 'automatic';
export type Destination = {
  state: DestinationState;
  /** Mapa salvo que vale para este pedido; vazio quando só há busca. */
  savedLink: string;
  /** Link para abrir ou enviar. */
  url: string;
  /** Parada de uma rota do Google Maps: coordenadas quando o mapa salvo as informa, senão o endereço. */
  stop: string;
};

type Order = Pick<Delivery, 'address_string' | 'maps_link'>;
type Person = Pick<Customer, 'address' | 'maps_link' | 'addresses'> | null | undefined;

const addressKey = (value?: string | null) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return (canonicalizeOperationalAddress(raw).address || raw).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
};

/** O mapa do cadastro só vale quando o endereço cadastrado é o mesmo do pedido. */
export function customerMapForAddress(address: string | null | undefined, customer: Person): string {
  const key = addressKey(address);
  if (!customer || !key) return '';
  const saved = [...(customer.addresses || []), { address: customer.address, maps_link: customer.maps_link }];
  const links = Array.from(new Set(saved.filter(item => item.maps_link?.trim() && locationOrigin(item.maps_link) === 'point' && addressKey(item.address) === key).map(item => item.maps_link!.trim())));
  // Dois mapas diferentes para o mesmo endereço: nenhum é escolhido sozinho.
  return links.length === 1 && trustedMapsLink(links[0]) ? links[0] : '';
}

export function searchUrl(address: string): string {
  const plain = cleanAddressForMaps(address).normalize('NFD').replace(/[̀-ͯ]/g, '');
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(plain).replace(/%20/g, '+').replace(/%2C/g, ',');
}

export function resolveDestination(order: Order, customer?: Person, evidence: GeoEvidence | null = geoEvidence(order.address_string)): Destination {
  const saved = String(order.maps_link || '').trim();
  // Pedidos antigos guardaram o link de pesquisa no lugar da localização: ele não vale como destino salvo.
  const own = locationOrigin(saved) === 'point' ? saved : '';
  const fromCustomer = own ? '' : customerMapForAddress(order.address_string, customer);
  const savedLink = own || fromCustomer;
  const address = String(order.address_string || '').trim();
  const point = navigationDestinationPoint(savedLink);
  const stop = point ? `${point.lat},${point.lng}` : cleanAddressForMaps(address);
  if (savedLink) return { state: own ? 'order' : 'customer', savedLink, url: savedLink, stop };
  if (!address) return { state: 'missing', savedLink: '', url: saved, stop };
  if (evidence?.kind === 'exact') {
    const coordinates = `${evidence.point.lat},${evidence.point.lng}`;
    return { state: 'automatic', savedLink: '', url: `https://www.google.com/maps/search/?api=1&query=${coordinates}`, stop: coordinates };
  }
  if (evidence?.kind === 'not_found') return { state: 'not_found', savedLink: '', url: '', stop };
  return { state: evidence ? 'suggested' : 'search', savedLink: '', url: searchUrl(address), stop };
}

/**
 * Grava a localização confirmada no cadastro sem criar outro cliente: atualiza o endereço igual
 * ou, se o cliente ainda não o tem, acrescenta como outro endereço do mesmo cliente.
 */
export function customerLocationPatch(customer: Pick<Customer, 'address' | 'neighborhood' | 'maps_link' | 'addresses'>, address: string, link: string, newId: string): { patch: Partial<Customer>; isNewAddress: boolean } | null {
  const key = addressKey(address);
  if (!key || locationOrigin(link) !== 'point') return null;
  const list = customer.addresses || [];
  const primaryMatches = addressKey(customer.address) === key;
  const listed = list.some(item => addressKey(item.address) === key);
  const addresses = listed ? list.map(item => addressKey(item.address) === key ? { ...item, maps_link: link } : item)
    : primaryMatches ? list : [...list, { id: newId, address: address.trim(), maps_link: link }];
  return { patch: { ...(listed || !primaryMatches ? { addresses } : {}), ...(primaryMatches ? { maps_link: link } : {}) }, isNewAddress: !listed && !primaryMatches };
}
