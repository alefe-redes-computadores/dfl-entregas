/**
 * AD01/AD02: lê um endereço digitado em uma linha. Só organiza o que está escrito:
 * não inventa número, bairro, acento nem localização. O texto original é devolvido junto.
 */
import { regionSuffixPattern } from '@/lib/operation-region';

export interface InterpretedAddress {
  original: string; street: string; number: string; neighborhood: string;
  complement: string; reference: string; postalCode: string;
}

const MONTHS = '(?:janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)';
const STREET_TYPES: Record<string, string> = { r: 'Rua', rua: 'Rua', av: 'Avenida', avenida: 'Avenida', al: 'Alameda', alameda: 'Alameda', tv: 'Travessa', trav: 'Travessa', travessa: 'Travessa', 'pç': 'Praça', pca: 'Praça', 'praça': 'Praça', praca: 'Praça', rod: 'Rodovia', rodovia: 'Rodovia', estrada: 'Estrada', beco: 'Beco', viela: 'Viela' };
const PLACE_ABBREVIATIONS: Record<string, string> = { jd: 'Jardim', jardim: 'Jardim', res: 'Residencial', vl: 'Vila', cj: 'Conjunto', pq: 'Parque', sto: 'Santo', sta: 'Santa', sra: 'Senhora', n: 'Nossa' };
const SMALL_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

const COMPLEMENTS: [RegExp, (value: string) => string][] = [
  [/\b(?:ap(?:to|artamento)?)\.?\s*(\d+[A-Za-z]?)\b/i, v => `Apartamento ${v}`],
  [/\b(?:bloco|bl)\.?\s+([A-Za-z0-9]{1,3})\b/i, v => `Bloco ${v.toUpperCase()}`],
  [/\bcasa\s+([A-Za-z]|\d{1,3})\b(?!\s*de\b)/i, v => `Casa ${v.toUpperCase()}`],
  [/\bsala\s+(\d+[A-Za-z]?)\b/i, v => `Sala ${v}`],
  [/\bquadra\s+([A-Za-z0-9]{1,4})\b/i, v => `Quadra ${v.toUpperCase()}`],
  [/\blote\s+([A-Za-z0-9]{1,4})\b/i, v => `Lote ${v.toUpperCase()}`],
  [/\b(fundos)\b/i, () => 'Fundos'],
];
const REFERENCE = /(?:^|[\s,;-])((?:pr[oó]ximo|perto|em frente|ao lado|atr[aá]s|esquina|ponto de refer[eê]ncia|refer[eê]ncia|ref\.?:)\b.*)$/i;

const tidy = (value: string) => value.replace(/\s+/g, ' ').replace(/^[\s,;.\-–—]+|[\s,;.\-–—]+$/g, '').trim();
const title = (value: string, abbreviations: Record<string, string>) => tidy(value).split(' ').map((word, index) => {
  const plain = word.toLocaleLowerCase('pt-BR').replace(/\.$/, '');
  if (abbreviations[plain] && (plain !== 'n' || /^s(?:ra|enhora)/i.test(value.split(' ')[index + 1] || ''))) return abbreviations[plain];
  if (index > 0 && SMALL_WORDS.has(plain)) return plain;
  if (word !== word.toLocaleLowerCase('pt-BR')) return word;
  return word.charAt(0).toLocaleUpperCase('pt-BR') + word.slice(1);
}).join(' ');

function streetName(value: string) {
  const [first = '', ...rest] = tidy(value).split(' ');
  const type = STREET_TYPES[first.toLocaleLowerCase('pt-BR').replace(/\.$/, '')];
  // O nome é capitalizado depois do tipo, para "dos" e "de" continuarem minúsculos ("Rua dos Ipês").
  return type && rest.length ? title(`${type} ${rest.join(' ')}`, {}) : title(value, {});
}

/** Índice do número do imóvel: ignora numeração que faz parte do nome ("Rua 7", "7 de Setembro", "BR 365"). */
function houseNumber(text: string): { index: number; length: number; value: string } | null {
  const explicit = /(?:\b(?:n[º°o]?\.?|n[uú]mero)\s*)(\d{1,5}[A-Za-z]?)\b|\b(s\/?n)\b/i.exec(text);
  if (explicit) return { index: explicit.index, length: explicit[0].length, value: explicit[2] ? 'S/N' : explicit[1] };
  for (const match of text.matchAll(/\b\d{1,5}[A-Za-z]?\b/g)) {
    const before = text.slice(0, match.index), after = text.slice((match.index || 0) + match[0].length);
    if (/(?:^|[\s,])(?:r\.?|rua|av\.?|avenida|alameda|travessa|br|mg|km)[\s-]*$/i.test(before)) continue;
    if (new RegExp(`^\\s+de\\s+${MONTHS}\\b`, 'i').test(after)) continue;
    if (!/\p{L}/u.test(before)) continue;
    return { index: match.index || 0, length: match[0].length, value: match[0] };
  }
  return null;
}

export function interpretAddressLine(input: string): InterpretedAddress {
  const original = String(input || '');
  let text = original.replace(/\r?\n+/g, ', ');
  let postalCode = '';
  text = text.replace(/\b(?:cep\s*:?\s*)?(\d{5})-?(\d{3})\b/i, (_m, a, b) => { postalCode = `${a}-${b}`; return ' '; });
  text = tidy(text.replace(regionSuffixPattern(), ' ').replace(/[\s,-]+(?:minas gerais|mg|brasil|brazil)\s*$/i, ''));
  let reference = '';
  const found = REFERENCE.exec(text);
  if (found) { reference = tidy(found[1]).replace(/^(?:ponto de refer[eê]ncia|refer[eê]ncia|ref\.?)\s*:?\s*/i, ''); text = tidy(text.slice(0, found.index)); }
  const complements: string[] = [];
  for (const [pattern, label] of COMPLEMENTS) text = text.replace(pattern, (_m, value) => { complements.push(label(value)); return ' , '; });
  text = tidy(text.replace(/(?:\s*,\s*){2,}/g, ', '));
  const number = houseNumber(text);
  let street = text, neighborhood = '';
  if (number) {
    street = text.slice(0, number.index);
    neighborhood = text.slice(number.index + number.length);
  } else {
    const split = /^(.*?)(?:\s*,\s*|\s+[-–—]\s+|\s+(?=(?:bairro|jd|jardim|vila|residencial|centro)\b))(.+)$/i.exec(text);
    if (split) { street = split[1]; neighborhood = split[2]; }
  }
  neighborhood = tidy(neighborhood).replace(/^(?:no\s+)?bairro\s+/i, '');
  return {
    original, street: streetName(street), number: number?.value || '', neighborhood: neighborhood ? title(neighborhood, PLACE_ABBREVIATIONS) : '',
    complement: complements.join(', '), reference: reference ? reference.charAt(0).toLocaleUpperCase('pt-BR') + reference.slice(1) : '', postalCode,
  };
}

/** Linha final gravada no pedido, no formato que os campos separados já reconhecem. */
export function composeAddressLine(parts: InterpretedAddress): string {
  const head = [parts.street, parts.number].filter(Boolean).join(', ');
  return [head, parts.neighborhood, parts.complement, parts.reference].filter(Boolean).join(' - ');
}
