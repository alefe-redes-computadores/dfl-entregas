/** Desenho 09: onde a correção de endereço vale. Nunca cria cliente; só o pedido é o padrão. */
import { interpretAddressLine } from '@/lib/operation/address-interpreter';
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

/**
 * Desenho 08: endereço do cliente que difere do digitado só por um deslize no nome da rua.
 * Número, unidade (apartamento, bloco, casa) e bairro precisam concordar; com mais de um destino
 * parecido não há alternativa inequívoca e nada é sugerido.
 */
export function likelyTypoOf(addresses: readonly CustomerAddress[], typed: string): CustomerAddress | null {
  const read = (value: string, neighborhood?: string) => {
    const parts = interpretAddressLine(value);
    return { street: addressKey(parts.street), number: addressKey(parts.number), unit: addressKey(parts.complement), place: addressKey(parts.neighborhood || neighborhood) };
  };
  const wanted = read(typed || '');
  if (!wanted.number || wanted.street.length < 6 || addresses.some(item => addressKey(item.address) === addressKey(typed))) return null;
  const digits = (value: string) => value.replace(/\D+/g, '.');
  const found = addresses.filter(item => {
    const known = read(item.address, item.neighborhood);
    return known.number === wanted.number && known.unit === wanted.unit && (!wanted.place || !known.place || known.place === wanted.place)
      && known.street !== wanted.street && digits(known.street) === digits(wanted.street) && oneSlip(known.street, wanted.street);
  });
  return found.length === 1 ? found[0] : null;
}

/** Uma letra a mais, a menos, trocada ou duas vizinhas invertidas. */
function oneSlip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA -= 1; endB -= 1; }
  const left = a.slice(start, endA), right = b.slice(start, endB);
  return (left.length <= 1 && right.length <= 1) || (left.length === 2 && right.length === 2 && left === right[1] + right[0]);
}
