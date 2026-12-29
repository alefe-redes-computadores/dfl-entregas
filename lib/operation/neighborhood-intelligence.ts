import { operationRegion } from '@/lib/operation-region';
/** Autoridade territorial única (R299 P11 + Territorial Intelligence Gold). Só interpreta para
 * agrupar, buscar e analisar: o texto recebido continua gravado como veio. Etapas numeradas nunca
 * são colapsadas e nome incompleto ou ambíguo nunca vira bairro por adivinhação.
 */
export const DEFAULT_CITY = 'Patos de Minas';

export type NeighborhoodResolution = {
  input: string;
  display: string;
  canonical: string | null;
  confidence: 'verified_alias' | 'exact' | 'suggestion' | 'unknown';
  candidates: string[];
  reviewRequired: boolean;
  /** Identidade para agrupar: cidade + nome com abreviações expandidas. Vazia quando não há bairro. */
  key: string;
  /** Só o tipo ("Jardim", "Vila"): falta o nome. */
  incomplete: boolean;
};

// Apelidos comprovados, por município. Grafia parecida não entra aqui sem confirmação.
const catalog: ReadonlyArray<{ city: string; name: string; aliases: string[] }> = [
  { city: DEFAULT_CITY, name: 'Jardim Quebec', aliases: ['quebec', 'kbek', 'jardim kbek', 'kebec', 'jardim kebec', 'jardim quebeque'] },
  { city: DEFAULT_CITY, name: 'Jardim Esperança', aliases: [] },
  { city: DEFAULT_CITY, name: 'Nossa Senhora de Fátima', aliases: ['nossa senhora fatima'] },
  { city: DEFAULT_CITY, name: 'Ipanema', aliases: [] },
];

const fold = (raw: string): string => String(raw || '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.,;:()]+/g, ' ')
  .replace(/\s+/g, ' ').trim();
const cleaned = (s: string) => s.trim().replace(/\s+/g, ' ');

/** Sujeira de importação (marcadores, emojis, símbolos nas pontas, cidade/UF/CEP no fim) não cria outro bairro. */
function withoutNoise(raw: string, city: string): string {
  const text = String(raw || '').normalize('NFC')
    .replace(/[\p{Extended_Pictographic}\p{Cf}\uFE0F]/gu, '')
    .replace(/[•·●▪■◦‣*|_~"“”<>\[\]{}#=+]+/g, ' ')
    .replace(/^[\s\-–—\/:;,.!?]+|[\s\-–—\/:;,!?]+$/g, '');
  const parts = text.split(/(\s+[-–—\/]\s+|\s*,\s*)/);
  const tail = (part: string) => [city, 'mg', 'minas gerais', 'brasil'].includes(fold(part)) || /^(?:cep\s*)?\d{5}-?\d{3}$/.test(fold(part));
  while (parts.length > 2 && tail(parts[parts.length - 1])) parts.splice(-2);
  return cleaned(parts.join(''));
}

const PREFIXES: Record<string, string> = {
  jardin: 'jardim', jd: 'jardim', jdm: 'jardim', jard: 'jardim', vl: 'vila', pq: 'parque', pque: 'parque', pqe: 'parque',
  res: 'residencial', resid: 'residencial', cj: 'conjunto', conj: 'conjunto', lot: 'loteamento', lotm: 'loteamento', br: 'bairro', b: 'bairro',
};
const GENERIC = new Set(['jardim', 'vila', 'parque', 'residencial', 'bairro', 'conjunto', 'loteamento', 'setor', 'cidade', 'alto', 'novo', 'nova']);
const WORDS: Record<string, string> = { sto: 'santo', sta: 'santa', pres: 'presidente', dr: 'doutor', cel: 'coronel', prof: 'professor' };

/** Nome comparável: prefixo abreviado expandido e a palavra genérica "bairro" retirada. */
function territoryName(raw: string): string {
  const text = fold(raw).replace(/^(?:n|nsa|nossa)\s*(?:s|sra|sr|senhora)\s+/, 'nossa senhora ');
  const words = text.split(' ').filter(Boolean);
  if (words.length > 1 && PREFIXES[words[0]]) words[0] = PREFIXES[words[0]];
  else if (words.length === 1 && PREFIXES[words[0]] && words[0] !== 'b') words[0] = PREFIXES[words[0]];
  if (words.length > 1 && words[0] === 'bairro') words.shift();
  return words.map(word => WORDS[word] || word).join(' ');
}
const numericStage = (s: string) => /(?:^|\s)(?:[1-9]\d*|i{2,3}|iv|v|vi)(?:$|\s)/i.test(s);
// Erro seguro: apenas letra repetida a mais ou a menos ("Ipanemma").
const skeleton = (s: string) => s.replace(/(\p{L})\1+/gu, '$1');

const byName = new Map<string, string>();
const bySkeleton = new Map<string, string>();
for (const entry of catalog) for (const alias of [entry.name, ...entry.aliases]) {
  byName.set(`${fold(entry.city)}|${territoryName(alias)}`, entry.name);
  bySkeleton.set(`${fold(entry.city)}|${skeleton(territoryName(alias))}`, entry.name);
}

const SMALL = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
const titleCase = (s: string) => s.split(' ').map((word, index) => (index && SMALL.has(word.toLocaleLowerCase('pt-BR')) ? word.toLocaleLowerCase('pt-BR')
  : /^(?:i{1,3}|iv|v|vi)$/i.test(word) ? word.toUpperCase() : word.charAt(0).toLocaleUpperCase('pt-BR') + word.slice(1).toLocaleLowerCase('pt-BR'))).join(' ');
/** Exibe o que foi escrito, com o prefixo por extenso; acentos do original são mantidos. */
function presentable(original: string): string {
  const words = cleaned(original).split(' ');
  const head = fold(words[0] || '');
  if (words.length > 1 && PREFIXES[head]) words[0] = PREFIXES[head];
  if (words.length > 1 && fold(words[0]) === 'bairro') words.shift();
  return titleCase(words.map(word => WORDS[fold(word)] || word).join(' '));
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 4) return 5;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = curr;
  }
  return prev[b.length];
}

function candidatesFor(name: string, city: string): string[] {
  if (!name || numericStage(name)) return [];
  return catalog.filter(entry => fold(entry.city) === city)
    .map(entry => ({ name: entry.name, distance: editDistance(name, fold(entry.name)) }))
    .filter(x => x.distance <= Math.max(2, Math.floor(name.length * 0.24)))
    .sort((a, b) => a.distance - b.distance).slice(0, 3).map(x => x.name);
}

export function resolveNeighborhood(input: string | null | undefined, cityName: string = operationRegion().city): NeighborhoodResolution {
  const original = cleaned(String(input || ''));
  const city = fold(cityName || operationRegion().city);
  const readable = withoutNoise(original, city);
  const name = territoryName(readable);
  const base = { input: original, canonical: null, candidates: [] as string[], reviewRequired: true, incomplete: false };
  if (!name) return { ...base, display: 'Sem bairro', confidence: 'unknown', key: '' };
  if (GENERIC.has(name)) return { ...base, display: readable, confidence: 'unknown', key: '', incomplete: true };
  // Etapas/loteamentos numerados podem ser territórios diferentes; preservar.
  if (numericStage(name)) return { ...base, display: readable, confidence: 'unknown', key: `${city}|${name}` };
  const mapped = byName.get(`${city}|${name}`) || bySkeleton.get(`${city}|${skeleton(name)}`);
  if (mapped) return { ...base, display: mapped, canonical: mapped, confidence: fold(readable) === fold(mapped) ? 'exact' : 'verified_alias', reviewRequired: false, key: `${city}|${territoryName(mapped)}` };
  // 'Fátima' isolado não é inequívoco: não transformar em N. Sra. de Fátima.
  const suggestion = name === 'fatima' ? ['Nossa Senhora de Fátima'] : candidatesFor(name, city);
  return { ...base, display: presentable(readable), confidence: suggestion.length ? 'suggestion' : 'unknown', candidates: suggestion, key: `${city}|${name}` };
}

/** Identidade para agrupar e comparar. Vazia quando não há bairro utilizável. */
export const neighborhoodKey = (input: string | null | undefined, city?: string): string => resolveNeighborhood(input, city).key;

/** Usado em agregações e leituras: nome territorial, ou nulo quando falta ou está incompleto. */
export function neighborhoodForReport(input: string | null | undefined, city?: string): string | null {
  const result = resolveNeighborhood(input, city);
  return result.input && !result.incomplete ? result.display : null;
}

/** Só para análises: ignora "de/da/do" e letra dobrada. A identidade gravada (locais) não muda. */
const analysisKey = (key: string): string => {
  if (!key || numericStage(key.split('|')[1] || '')) return key;
  const [city, name] = key.split('|');
  return `${city}|${skeleton(name.replace(/(?<= )(?:de|da|do|das|dos) /g, ''))}`;
};

const TYPES = /^(?:jardim|vila|parque|residencial|conjunto|loteamento|setor) /;

/** Um só rótulo por bairro nas análises. Junta, sem adivinhar quando há duas opções:
 * grafias equivalentes; nome sem "Jardim/Vila…" quando só existe um com aquele nome; e erro de
 * digitação de um nome conhecido (do catálogo ou mais usado). O cadastro não é alterado. */
export function preferredNeighborhoodLabels(values: readonly (string | null | undefined)[]): (value: string | null | undefined) => string | null {
  const accents = (s: string) => s.normalize('NFD').length - s.length;
  const groups = new Map<string, { city: string; name: string; labels: Map<string, number>; count: number; known: boolean }>();
  for (const value of values) {
    const { key, display, canonical } = resolveNeighborhood(value);
    if (!key) continue;
    const id = analysisKey(key), [city, name] = id.split('|');
    const group = groups.get(id) || { city, name, labels: new Map<string, number>(), count: 0, known: false };
    group.labels.set(display, (group.labels.get(display) || 0) + 1);
    group.count += 1;
    group.known ||= Boolean(canonical);
    groups.set(id, group);
  }
  const moved = new Map<string, string>();
  const merge = (from: string, to: string) => {
    groups.get(to)!.count += groups.get(from)!.count; // o nome do destino prevalece
    moved.set(from, to);
    groups.delete(from);
  };
  // Sem o tipo: "Alto Caiçaras" e "Residencial Alto Caiçaras".
  for (const [id, group] of [...groups]) {
    if (TYPES.test(group.name) || numericStage(group.name)) continue;
    const full = [...groups].filter(([, other]) => other.city === group.city && other.name.replace(TYPES, '') === group.name && TYPES.test(other.name));
    if (full.length === 1) merge(id, full[0][0]);
  }
  // Erro de digitação: só do menos usado para um único nome conhecido ou mais usado.
  for (const [id, group] of [...groups].sort((a, b) => a[1].count - b[1].count)) {
    if (group.known || numericStage(group.name)) continue;
    const near = [...groups].filter(([otherId, other]) => {
      if (otherId === id || other.city !== group.city || numericStage(other.name) || !(other.known || other.count > group.count)) return false;
      const bare = !TYPES.test(group.name), [a, b] = bare ? [group.name, other.name.replace(TYPES, '')] : [group.name, other.name];
      if (!bare && a.split(' ')[0] !== b.split(' ')[0]) return false;
      const size = Math.min(a.length, b.length);
      return size >= 6 && editDistance(a, b) <= (size >= 12 ? 2 : 1);
    });
    if (near.length === 1) merge(id, near[0][0]);
  }
  const best = new Map([...groups].map(([id, group]) => [id, [...group.labels].sort((a, b) =>
    accents(b[0]) - accents(a[0]) || b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))[0][0]]));
  return value => {
    let id = analysisKey(neighborhoodKey(value));
    while (moved.has(id)) id = moved.get(id)!;
    return best.get(id) ?? null;
  };
}

export type NeighborhoodAuditGroup = {
  label: string;
  variants: string[];
  customers: number;
  customerIds: string[];
  kind: 'aliases'|'review';
  suggestedCanonical: string | null;
};

export function auditNeighborhoods(customers: readonly {id:string; neighborhood?:string}[]): NeighborhoodAuditGroup[] {
  const canonical = new Map<string,{labels:Set<string>;ids:string[]}>();
  const review = new Map<string,{labels:Set<string>;ids:string[];candidate:string|null}>();
  const incomplete = {labels:new Set<string>(),ids:[] as string[]};
  for (const customer of customers) {
    const resolution=resolveNeighborhood(customer.neighborhood);
    if(!resolution.input) continue;
    if(resolution.incomplete){ incomplete.labels.add(resolution.input);incomplete.ids.push(customer.id); continue; }
    if(resolution.canonical){
      const record=canonical.get(resolution.canonical)||{labels:new Set<string>(),ids:[]};
      record.labels.add(resolution.input);record.ids.push(customer.id);canonical.set(resolution.canonical,record);
    } else if(resolution.candidates.length){
      const key=resolution.candidates[0];
      const record=review.get(key)||{labels:new Set<string>(),ids:[],candidate:key};
      record.labels.add(resolution.input);record.ids.push(customer.id);review.set(key,record);
    }
  }
  const groups:NeighborhoodAuditGroup[]=[];
  for(const [name,item] of canonical){
    if(item.labels.size <=1 && [...item.labels][0]===name)continue;
    groups.push({label:name,variants:[...item.labels].sort(),customers:item.ids.length,customerIds:item.ids,kind:'aliases',suggestedCanonical:name});
  }
  for(const [name,item] of review){
    groups.push({label:`Revisar → ${name}`,variants:[...item.labels].sort(),customers:item.ids.length,customerIds:item.ids,kind:'review',suggestedCanonical:name});
  }
  if(incomplete.ids.length) groups.push({label:'Bairro incompleto',variants:[...incomplete.labels].sort(),customers:incomplete.ids.length,customerIds:incomplete.ids,kind:'review',suggestedCanonical:null});
  return groups.sort((a,b)=>b.customers-a.customers||a.label.localeCompare(b.label,'pt-BR'));
}
