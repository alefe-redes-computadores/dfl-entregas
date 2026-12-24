/** V31B: rua, número e bairro são uma vista do endereço completo, que continua sendo o dado gravado. */
export interface AddressParts { street: string; number: string; neighborhood: string }

// "Rua X, 123 - Bairro": só este formato é separado; qualquer outro texto fica inteiro em "rua".
const SHAPE = /^([^,]*?),\s*(\d+[A-Za-z]?|[Ss]\/?[Nn])(?:\s*(?:[-—–]|,)\s*([^,—–]+?))?\s*$/;

export function splitAddressParts(address: string): AddressParts {
  const match = SHAPE.exec(address || '');
  if (!match || /\s-\s/.test(match[3] || '')) return { street: address || '', number: '', neighborhood: '' };
  return { street: match[1].trim(), number: match[2], neighborhood: (match[3] || '').trim() };
}

export function joinAddressParts({ street, number, neighborhood }: AddressParts): string {
  const head = [street.trim(), number.trim()].filter(Boolean).join(', ');
  const place = neighborhood.trim();
  return place ? (head ? `${head} - ${place}` : place) : head;
}
