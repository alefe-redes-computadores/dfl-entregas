/** Desenho 09: onde a correção de endereço vale. Nunca cria cliente; só o pedido é o padrão. */
import type { CustomerAddress } from '@/types';

export type AddressScope = 'order' | 'customer' | 'new';

export const addressKey = (value?: string) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]/g, '');

/** Só pergunta quando o destino mudou e o cadastro ainda não tem o texto novo. */
export function needsAddressScope(addresses: readonly CustomerAddress[], previous: string, next: string): boolean {
  const key = addressKey(next);
  return Boolean(key) && key !== addressKey(previous) && !addresses.some(item => addressKey(item.address) === key);
}

/**
 * Lista atualizada do cadastro, ou null quando nada deve mudar.
 * `customer` corrige o endereço que o pedido usava (mantém o mesmo ID); `new` acrescenta um destino.
 * Sem o endereço antigo no cadastro, corrigir vira acrescentar. O pino antigo não acompanha texto novo.
 */
export function applyAddressCorrection(addresses: readonly CustomerAddress[], input: {
  scope: AddressScope; previous: string; next: string; neighborhood?: string; mapsLink?: string; newId: string;
}): { addresses: CustomerAddress[]; changed: CustomerAddress } | null {
  const next = input.next.trim();
  if (input.scope === 'order' || !needsAddressScope(addresses, input.previous, next)) return null;
  const known = input.scope === 'customer' ? addresses.find(item => addressKey(item.address) === addressKey(input.previous)) : undefined;
  const entry: CustomerAddress = {
    ...(known || { id: input.newId, primary: !addresses.length, label: 'Outro endereço' }),
    address: next, neighborhood: input.neighborhood?.trim() || '', maps_link: input.mapsLink?.trim() || '',
  };
  return { addresses: known ? addresses.map(item => item.id === known.id ? entry : item) : [...addresses, entry], changed: entry };
}
