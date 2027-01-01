import { locationOrigin } from '@/lib/operation/resolved-location';
/**
 * OI04: destino melhorado numa nova tentativa pode valer para o endereço cadastrado, só depois da
 * entrega concluída e por escolha do operador. Sugere apenas quando há melhoria ainda não salva.
 */
import type { Customer, CustomerAddress, Delivery } from '@/types';

export type LearnedDestination = { addressId: string; mapsLink: string; reference: string };

const exact = (value: unknown) => String(value ?? '').trim().normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
const REFERENCE = 'Referência do cliente: ';

function addresses(customer: Customer): CustomerAddress[] {
  const stored = (customer.addresses || []).filter(item => item.address?.trim());
  if (stored.length) return stored;
  return customer.address?.trim() ? [{ id: 'legacy-address', address: customer.address, maps_link: customer.maps_link, primary: true }] : [];
}

export function learnedDestination(customer: Customer | undefined, delivery: Pick<Delivery, 'completed' | 'customer_id' | 'address_string' | 'maps_link' | 'observation' | 'destination_history'>): LearnedDestination | null {
  if (!customer || customer.merged_into || customer.id !== delivery.customer_id || delivery.completed !== true || !delivery.destination_history?.length) return null;
  const matches = addresses(customer).filter(item => exact(item.address) === exact(delivery.address_string));
  if (matches.length !== 1) return null; // endereço ausente ou ambíguo: nada é adivinhado
  const address = matches[0];
  // Link de pesquisa pelo texto não é localização: não é aprendido no cadastro.
  const mapsLink = locationOrigin(delivery.maps_link) === 'point' ? String(delivery.maps_link).trim() : '';
  const reference = String(delivery.observation || '').split(' · ').find(part => part.startsWith(REFERENCE))?.slice(REFERENCE.length).trim() || '';
  const newLink = mapsLink && mapsLink !== String(address.maps_link || '').trim() ? mapsLink : '';
  const newReference = reference && !exact(address.reference).includes(exact(reference)) ? reference : '';
  return newLink || newReference ? { addressId: address.id, mapsLink: newLink, reference: newReference } : null;
}

export function learnedDestinationPatch(customer: Customer, learned: LearnedDestination): Partial<Customer> {
  const list = addresses(customer).map(item => item.id !== learned.addressId ? item : {
    ...item, ...(learned.mapsLink ? { maps_link: learned.mapsLink } : {}), ...(learned.reference ? { reference: learned.reference } : {}),
  });
  const saved = list.find(item => item.id === learned.addressId)!;
  return { addresses: list, ...(saved.primary && learned.mapsLink ? { maps_link: learned.mapsLink } : {}) };
}
