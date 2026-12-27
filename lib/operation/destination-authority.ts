/**
 * Uma só decisão sobre para onde navegar, usada por card, ficha, mensagem, rota e navegação.
 * Ordem: localização do próprio pedido > mapa salvo no MESMO endereço do cliente > busca pelo endereço.
 * Link de busca nunca é apresentado como localização confirmada; endereço diferente não herda mapa.
 */
import type { Customer, Delivery } from '@/types';
import { cleanAddressForMaps, navigationDestinationPoint, trustedMapsLink } from '@/lib/maps';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';

export type DestinationState = 'order' | 'customer' | 'search' | 'missing';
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
  const links = Array.from(new Set(saved.filter(item => item.maps_link?.trim() && addressKey(item.address) === key).map(item => item.maps_link!.trim())));
  // Dois mapas diferentes para o mesmo endereço: nenhum é escolhido sozinho.
  return links.length === 1 && trustedMapsLink(links[0]) ? links[0] : '';
}

export function searchUrl(address: string): string {
  const plain = cleanAddressForMaps(address).normalize('NFD').replace(/[̀-ͯ]/g, '');
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(plain).replace(/%20/g, '+').replace(/%2C/g, ',');
}

export function resolveDestination(order: Order, customer?: Person): Destination {
  const own = String(order.maps_link || '').trim();
  const fromCustomer = own ? '' : customerMapForAddress(order.address_string, customer);
  const savedLink = own || fromCustomer;
  const address = String(order.address_string || '').trim();
  const point = navigationDestinationPoint(savedLink);
  const stop = point ? `${point.lat},${point.lng}` : cleanAddressForMaps(address);
  if (savedLink) return { state: own ? 'order' : 'customer', savedLink, url: savedLink, stop };
  if (!address) return { state: 'missing', savedLink: '', url: '', stop };
  return { state: 'search', savedLink: '', url: searchUrl(address), stop };
}
