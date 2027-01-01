/** V31B: rua, número e bairro são uma vista do endereço completo, que continua sendo o dado gravado. */
export interface AddressParts { street: string; number: string; neighborhood: string; complement?: string }

// "Rua X, 123 - Bairro": só este formato é separado; qualquer outro texto fica inteiro em "rua".
const SHAPE = /^([^,]*?),\s*(\d+[A-Za-z]?|[Ss]\/?[Nn])(?:\s*(?:[-—–]|,)\s*([^,—–]+?))?\s*$/;

// Resultado sem número ("Rua X - Bairro"): só com logradouro reconhecível e um único separador.
const NO_NUMBER = /^((?:r\.|rua|av\.?|avenida|alameda|travessa|pra[cç]a|rodovia|estrada|beco|viela)\s[^,]+?)\s+[-—–]\s+([^,—–-]+)$/i;
const NOT_A_PLACE = /^(?:\d|casa\b|apto?\b|apartamento\b|bloco\b|fundos\b|port[aã]o\b|pr[oó]xim|em frente\b|ao lado\b|esquina\b)/i;

// Trechos finais que são complemento ou referência ("- Apartamento 202 - Próximo à igreja").
const TRAILING = /^(.*?,\s*(?:\d+[A-Za-z]?|[Ss]\/?[Nn])\s+-\s+[^,]+?)\s+-\s+((?:apartamento|apto?\b|bloco|casa\s+(?:[a-z]|\d{1,3})(?![a-zà-ÿ\d])|fundos|sala|quadra|lote|pr[oó]xim|perto|em frente|ao lado|esquina|atr[aá]s).*)$/i;

export function splitAddressParts(address: string): AddressParts {
  const trailing = TRAILING.exec(address || '');
  if (trailing) return { ...splitAddressParts(trailing[1]), complement: trailing[2].trim() };
  const bare = NO_NUMBER.exec(address || '');
  if (bare && !NOT_A_PLACE.test(bare[2].trim())) return { street: bare[1].trim(), number: '', neighborhood: bare[2].trim() };
  const match = SHAPE.exec(address || '');
  if (!match || /\s-\s/.test(match[3] || '')) return { street: address || '', number: '', neighborhood: '' };
  return { street: match[1].trim(), number: match[2], neighborhood: (match[3] || '').trim() };
}

export function joinAddressParts({ street, number, neighborhood, complement }: AddressParts): string {
  const head = [street.trim(), number.trim()].filter(Boolean).join(', ');
  const place = neighborhood.trim();
  const base = place ? (head ? `${head} - ${place}` : place) : head;
  return complement ? [base, complement].filter(Boolean).join(' - ') : base;
}
