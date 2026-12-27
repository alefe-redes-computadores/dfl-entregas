// HF12: um resultado do provedor só vira ponto de parada quando é compatível com o
// endereço pedido e com a cidade da operação. Nunca "o primeiro que vier".
import { operationRegion } from '@/lib/operation-region';
import type { LatLngPoint } from '@/lib/maps';
import { neighborhoodKey } from './neighborhood-intelligence';

export type GeoPrecision = 'exact' | 'approximate';
export type GeoCandidate = {
  point: LatLngPoint;
  /** 'address' = imóvel/número; 'street' = via; 'area' = bairro, CEP ou cidade. */
  level: 'address' | 'street' | 'area';
  city?: string;
  street?: string;
  number?: string;
  neighborhood?: string;
};
export type GeoMatch = { point: LatLngPoint; precision: GeoPrecision };
export type GeoQuery = { address: string; neighborhood?: string };

const plain = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const STREET_WORDS = new Set(['rua', 'r', 'avenida', 'av', 'travessa', 'tv', 'alameda', 'praca', 'pc', 'rodovia', 'rod', 'estrada', 'de', 'da', 'do', 'dos', 'das', 'e']);
const tokens = (value: unknown) => plain(value).split(/[^a-z0-9]+/).filter(word => word && !STREET_WORDS.has(word));

/** Só a via: o trecho antes do número, do bairro ou da primeira vírgula. */
export function queryStreet(address: string): string {
  return String(address || '').split(/,|\s[-–—]\s/)[0].replace(/\s+(?:n[º°o]?\.?\s*)?\d{1,5}[a-z]?\s*$/i, '').trim();
}
export function queryNumber(address: string): string {
  const match = String(address || '').split(/\s[-–—]\s/)[0].match(/(?:,\s*|\s)(?:n[º°o]?\.?\s*)?(\d{1,5})[a-z]?\s*(?=,|$)/i);
  return match ? match[1] : '';
}

export function sameStreet(expected: string, found: string): boolean {
  const a = tokens(expected), b = tokens(found);
  if (!a.length) return true;
  if (!b.length) return false;
  const [short, long] = a.length <= b.length ? [a, new Set(b)] : [b, new Set(a)];
  return short.every(word => long.has(word));
}

function meters(a: LatLngPoint, b: LatLngPoint): number {
  const rad = Math.PI / 180;
  return 6371000 * Math.hypot((b.lat - a.lat) * rad, (b.lng - a.lng) * rad * Math.cos(a.lat * rad));
}

export function chooseGeoCandidate(query: GeoQuery, candidates: readonly GeoCandidate[], city = operationRegion().city): GeoMatch | null {
  const street = queryStreet(query.address), number = queryNumber(query.address);
  const area = query.neighborhood ? neighborhoodKey(query.neighborhood) : '';
  const usable = candidates.filter(item => item.level !== 'area'
    && (!item.city || plain(item.city) === plain(city))
    && (!item.street || sameStreet(street, item.street)));
  if (!usable.length) return null;
  const exact = (item: GeoCandidate) => item.level === 'address' && Boolean(number) && plain(item.number) === plain(number);
  const inArea = (item: GeoCandidate) => Boolean(area && item.neighborhood && neighborhoodKey(item.neighborhood) === area);
  const rank = (item: GeoCandidate) => (exact(item) ? 2 : 0) + (inArea(item) ? 1 : 0);
  const top = Math.max(...usable.map(rank));
  const best = usable.filter(item => rank(item) === top);
  // Mesma rua em pontos distantes, sem número nem bairro que decida: é ambíguo.
  if (top === 0 && best.some(item => meters(item.point, best[0].point) > 800)) return null;
  return { point: best[0].point, precision: exact(best[0]) ? 'exact' : 'approximate' };
}
