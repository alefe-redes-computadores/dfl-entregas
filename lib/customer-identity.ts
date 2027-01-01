// lib/customer-identity.ts
import type { Customer } from '@/types';
import { customerPhones, customerAddresses } from '@/lib/customer-contact-book';

// Cidade/estado/país só saem quando NÃO fazem parte do nome do logradouro ("Avenida Brasil", "Rua Minas Gerais").
const CITY_WORDS =
  /(?<!\b(?:avenida|av|rua|r|travessa|praca|alameda|estrada|rodovia)\.?\s+)\b(?:patos de minas|minas gerais|brasil|mg|cep)\b/gi;

const STREET_ALIASES: Array<[RegExp, string]> = [
  [/\bav\.?\b/gi, 'avenida'],
  [/\baven\.?\b/gi, 'avenida'],
  [/\br\.?\b/gi, 'rua'],
  [/\btrav\.?\b/gi, 'travessa'],
  [/\btrv\.?\b/gi, 'travessa'],
  [/\bpç\.?\b/gi, 'praca'],
  [/\bpc\.?\b/gi, 'praca'],
];

export const customerBaseName = (value?: string) =>
  String(value || '')
    .replace(/(?:\s*\(\d+\))+\s*$/, '')
    .trim();

export const normalizeCustomerName = (value?: string) =>
  customerBaseName(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const normalizeCustomerPhone = (value?: string) => {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.startsWith('55') && digits.length > 11
    ? digits.slice(2)
    : digits;
};

export const extractHouseNumber = (value?: string) => {
  const input = String(value || '');
  const matches = [
    ...input.matchAll(
      /(?:^|[\s,;-])(\d{1,6}[A-Za-z]?)(?=$|[\s,;/-])/g,
    ),
  ];

  // Número indicado (nº/numero) ou o primeiro após a vírgula vence número do nome da rua ("Avenida 31 de Março, 1200").
  const explicit = input.match(/\b(?:numero|número|num|nº|n°|no|n)[\s:.º°]*(\d{1,6}[A-Za-z]?)(?=$|[\s,;/-])/i)?.[1];
  if (explicit) return explicit.toLocaleLowerCase('pt-BR');
  const comma = input.indexOf(',');
  const afterComma = comma >= 0 ? matches.find(match => (match.index ?? 0) >= comma) : undefined;
  return (afterComma ?? matches[0])?.[1]?.toLocaleLowerCase('pt-BR') || '';
};

export const normalizeCustomerAddress = (value?: string) => {
  let normalized = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');

  for (const [pattern, replacement] of STREET_ALIASES) {
    normalized = normalized.replace(pattern, replacement);
  }

  return normalized
    .replace(CITY_WORDS, ' ')
    // Só o marcador de número seguido de dígito ("n 12", "nº 12", "numero 12"); nunca a letra inicial de "Nova".
    .replace(/\b(?:numero|num|nº|n°|no|n)(?=[\s:.º°]*\d)[\s:.º°]*/g, ' ')
    .replace(/\b\d{5}-?\d{3}\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const addressTokens = (value?: string) =>
  new Set(
    normalizeCustomerAddress(value)
      .split(' ')
      .filter(
        (token) =>
          token.length >= 2 &&
          ![
            'rua',
            'avenida',
            'travessa',
            'praca',
            'bairro',
            'numero',
          ].includes(token),
      ),
  );

const tokenOverlap = (a?: string, b?: string) => {
  const left = addressTokens(a);
  const right = addressTokens(b);

  if (!left.size || !right.size) return 0;

  let same = 0;

  for (const token of left) {
    if (right.has(token)) same += 1;
  }

  return same / Math.min(left.size, right.size);
};

export function sameCustomerAddress(
  a?: string,
  b?: string,
): boolean {
  const left = normalizeCustomerAddress(a);
  const right = normalizeCustomerAddress(b);

  if (!left || !right) return false;
  if (left === right) return true;

  const leftNumber = extractHouseNumber(a);
  const rightNumber = extractHouseNumber(b);

  if (
    leftNumber &&
    rightNumber &&
    leftNumber !== rightNumber
  ) {
    return false;
  }

  if (left.includes(right) || right.includes(left)) {
    return (
      !leftNumber ||
      !rightNumber ||
      leftNumber === rightNumber
    );
  }

  return (
    tokenOverlap(a, b) >= 0.72 &&
    (!leftNumber ||
      !rightNumber ||
      leftNumber === rightNumber)
  );
}

/** Identidade nao usa overlap de tokens: rua, numero, bairro e complemento precisam coincidir. */
export function sameCustomerIdentityAddress(a?: string, b?: string): boolean {
  const rawA = String(a || '').trim();
  const rawB = String(b || '').trim();
  const complete = (value: string) =>
    /\b(?:rua|r|avenida|av|travessa|alameda|praca|praça|rodovia|estrada)\b/i.test(value) &&
    Boolean(extractHouseNumber(value));
  if (!complete(rawA) || !complete(rawB)) return false;
  // Desconsiderar somente abreviacao de Numero (Nº 12 = 12); nunca bairro, lote ou complemento.
  const comparable = (value: string) => normalizeCustomerAddress(
    value.replace(/\br\.(?=\s)/gi, 'rua').replace(/\bav\.(?=\s)/gi, 'avenida')
  ).replace(/\b(?:n|no|num|numero)\s+(?=\d)/g, ' ')
    .replace(/\s+/g, ' ').trim();
  return comparable(rawA) === comparable(rawB) &&
    extractHouseNumber(rawA) === extractHouseNumber(rawB);
}

const nameTokens = (value?: string) =>
  normalizeCustomerName(value)
    .split(' ')
    .filter(Boolean);

export function customerNameSimilarity(
  a?: string,
  b?: string,
): number {
  const left = normalizeCustomerName(a);
  const right = normalizeCustomerName(b);

  if (!left || !right) return 0;
  if (left === right) return 1;

  const leftTokens = nameTokens(left);
  const rightTokens = nameTokens(right);

  if (!leftTokens.length || !rightTokens.length) return 0;

  const leftSet = new Set(leftTokens);
  const rightSet = new Set(rightTokens);

  let same = 0;

  for (const token of leftSet) {
    if (rightSet.has(token)) same += 1;
  }

  const tokenScore =
    same / Math.max(leftSet.size, rightSet.size);

  if (
    left.includes(right) ||
    right.includes(left)
  ) {
    return Math.max(tokenScore, 0.72);
  }

  return tokenScore;
}

/** Nome escolhido pelo dono ou outro nome que ele já confirmou para a mesma pessoa. */
export const knownByName = (customer: Pick<Customer, 'name' | 'name_aliases'>, name?: string) => {
  const wanted = normalizeCustomerName(name);
  return Boolean(wanted) && [customer.name, ...(customer.name_aliases || [])].some(value => normalizeCustomerName(value) === wanted);
};

/** Lista nova de nomes alternativos; `undefined` quando não há o que registrar. */
export function withNameAlias(customer: Pick<Customer, 'name' | 'name_aliases'>, alias?: string): string[] | undefined {
  const value = customerBaseName(alias).slice(0, 80);
  if (!value || knownByName(customer, value)) return undefined;
  return [...(customer.name_aliases || []), value].slice(-12);
}

export interface CustomerIdentityEvidence {
  score: number;
  reusable: boolean;
  reasons: string[];
  conflicts: string[];
  exactName: boolean;
  nameSimilarity: number;
  samePhone: boolean;
  sameAddress: boolean;
}

export function customerIdentityEvidence(
  customer: Customer,
  name: string,
  details?: {
    address?: string;
    phone?: string;
  },
): CustomerIdentityEvidence {
  const reasons: string[] = [];
  const conflicts: string[] = [];

  const storedName = normalizeCustomerName(customer.name);
  const wantedName = normalizeCustomerName(name);

  const exactName =
    Boolean(storedName && wantedName) &&
    knownByName(customer, name);

  const similarity = customerNameSimilarity(
    customer.name,
    name,
  );

  const knownPhones = customerPhones(customer).map(item=>normalizeCustomerPhone(item.number)).filter(Boolean);
  const storedPhone = normalizeCustomerPhone(customer.phone);
  const wantedPhone = normalizeCustomerPhone(details?.phone);

  const samePhone =
    Boolean(
      storedPhone &&
        wantedPhone &&
        storedPhone.length >= 10 &&
        wantedPhone.length >= 10,
    ) && knownPhones.includes(wantedPhone);

  const phoneConflict =
    Boolean(
      storedPhone &&
        wantedPhone &&
        storedPhone.length >= 10 &&
        wantedPhone.length >= 10,
    ) && knownPhones.length > 0 && !knownPhones.includes(wantedPhone);

  const knownAddresses=customerAddresses(customer).map(item=>item.address).filter(Boolean);
  const storedAddress = customer.address?.trim() || '';
  const wantedAddress = details?.address?.trim() || '';

  // Nome parecido + bairro coincidente não prova identidade. O endereço
  // informado precisa conter rua E número reais para reutilização automática.
  // Endereço incompleto continua útil na entrega, mas não identifica cliente.
  const hasCompleteStreet = (value: string) =>
    /\b(?:rua|r|avenida|av|travessa|alameda|praca|praça|rodovia|estrada)\b/i.test(value) &&
    Boolean(extractHouseNumber(value));
  const sameAddress =
    Boolean(wantedAddress && hasCompleteStreet(wantedAddress)) &&
    knownAddresses.some(value => sameCustomerIdentityAddress(value, wantedAddress));

  const storedNumber = extractHouseNumber(storedAddress);
  const wantedNumber = extractHouseNumber(wantedAddress);

  /*
   * Há duas formas diferentes de conflito:
   *
   * 1. número explicitamente diferente;
   * 2. ambos possuem endereço conhecido, mas a comparação
   *    canônica não reconhece os dois como o mesmo local.
   *
   * A segunda é essencial: faltar telefone em um cadastro
   * NÃO pode autorizar união de duas pessoas com endereços
   * conhecidos e diferentes.
   */
  const addressNumberConflict =
    Boolean(
      storedAddress &&
        wantedAddress &&
        storedNumber &&
        wantedNumber,
    ) &&
    storedNumber !== wantedNumber && !sameAddress;

  const knownAddressMismatch =
    Boolean(knownAddresses.length && wantedAddress) &&
    !sameAddress;

  const addressConflict =
    addressNumberConflict || knownAddressMismatch;

  let score = 0;

  if (exactName) {
    score += 50;
    reasons.push('Mesmo nome');
  } else if (similarity >= 0.72) {
    score += 30;
    reasons.push('Nome muito semelhante');
  } else if (similarity >= 0.5) {
    score += 15;
    reasons.push('Nome parcialmente semelhante');
  }

  if (samePhone) {
    score += 55;
    reasons.push('Mesmo telefone');
  }

  if (sameAddress) {
    score += 50;
    reasons.push('Mesmo endereço');
  }

  if (phoneConflict) {
    score -= 60;
    conflicts.push('Telefone diferente');
  }

  if (addressConflict) {
    score -= 35;
    conflicts.push('Número do endereço diferente');
  }

  /*
   * Reutilização automática é diferente de sugestão de merge.
   *
   * - endereço conhecido e diferente SEMPRE bloqueia reutilização;
   * - endereço igual + nome compatível é evidência forte;
   * - telefone igual ajuda, mas não sobrepõe conflito de endereço;
   * - nome igual permite enriquecer um cadastro realmente
   *   incompleto, desde que não exista identidade contraditória.
   */
  // Maria e Maria R. são pessoas distintas até prova forte deliberada.
  // Similaridade serve para sugestão, jamais para vínculo automático.
  /*
   * O telefone confirmado pode unir uma variação pequena de nome, mas
   * nunca vence um endereço conhecido diferente. Já o nome exato pode
   * enriquecer um cadastro antigo incompleto sem criar um "Nome (2)".
   */
  // Autoridade de cadastro: nome e endereco completos. Telefone nunca e identidade suficiente.
  // R304: retirada sem endereco nao pode gerar "Nome (2)" quando
  // nome exato + telefone validado coincidem. Nunca ignorar conflitos.
  const pickupPhoneIdentity = exactName && samePhone &&
    !wantedAddress && !addressConflict && !phoneConflict;
  const reusable =
    (exactName && sameAddress && !addressConflict && !phoneConflict) ||
    pickupPhoneIdentity;

  return {
    score: Math.max(0, Math.min(100, score)),
    reusable,
    reasons,
    conflicts,
    exactName,
    nameSimilarity: similarity,
    samePhone,
    sameAddress,
  };
}

export function findExistingCustomer(
  customers: Customer[],
  name: string,
  details?: {
    address?: string;
    phone?: string;
  },
): Customer | undefined {
  const wantedName = normalizeCustomerName(name);
  if (!wantedName) return undefined;

  const ranked = customers
    .map((customer) => ({
      customer,
      evidence: customerIdentityEvidence(
        customer,
        name,
        details,
      ),
    }))
    .filter(({ evidence }) => evidence.reusable)
    .sort(
      (a, b) =>
        b.evidence.score - a.evidence.score ||
        Number(b.evidence.exactName) -
          Number(a.evidence.exactName),
    );

  // Identidades duplicadas igualmente validas precisam de escolha humana.
  return ranked.length === 1 ? ranked[0].customer : undefined;
}

export function nextCustomerName(
  customers: Customer[],
  requestedName: string,
): string {
  // IDs, não sufixos numéricos, distinguem homônimos.
  return customerBaseName(requestedName);
}

export function extractCustomerNeighborhood(value?: string) {
  const raw = String(value || '').trim();
  if (!raw) return undefined;

  const parts = raw
    .split(/\s[-–—]\s|,/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length < 2) return undefined;

  const last = parts[parts.length - 1]
    .replace(
      /\b(?:patos de minas|mg|minas gerais|brasil)\b/gi,
      '',
    )
    .replace(/\d+/g, '')
    .trim();

  return last || undefined;
}
