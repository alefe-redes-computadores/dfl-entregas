/**
 * O endereço textual é o dado; a localização é uma resolução presa ao endereço em que foi obtida.
 * Completar bairro ou complemento conserva o ponto; mudar rua ou número pede nova resolução.
 */
import { hasHouseNumber, sameAddressPinAnchor } from '@/lib/operational-address';

export type LocationOrigin = 'point' | 'text' | 'none';

/** 'text' é o link montado a partir do próprio endereço: não é ponto e é refeito quando o texto muda. */
export function locationOrigin(link?: string | null): LocationOrigin {
  const value = String(link || '').trim();
  if (!value) return 'none';
  const query = /\/maps\/search\/\?(?:[^#]*&)?query=([^&#]+)/i.exec(value)?.[1];
  if (!query) return 'point';
  let decoded = query;
  try { decoded = decodeURIComponent(query); } catch {}
  return /^\s*-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+\s*$/.test(decoded) ? 'point' : 'text';
}

const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/\./g, '').replace(/\s+/g, ' ').trim();

function destinationCore(address: string) {
  const first = address.split(/\s+[-—–]\s+/)[0];
  const street = fold(first.split(',')[0] || '');
  const number = /,\s*(\d{1,5}[A-Za-z]?|s\/?n)\s*(?=$|,)/i.exec(first)?.[1] || '';
  return { street, number: fold(number), numbered: hasHouseNumber(address) };
}

/** O ponto obtido para `anchor` continua valendo para `next`? */
export function keepsResolvedLocation(anchor: string, next: string): boolean {
  if (!anchor.trim() || !next.trim()) return false;
  if (fold(anchor) === fold(next) || sameAddressPinAnchor(anchor, next)) return true;
  const a = destinationCore(anchor), b = destinationCore(next);
  return Boolean(a.street) && a.street === b.street && a.number === b.number && a.numbered === b.numbered;
}

export type ResolvedPin = { address: string; link: string };

/** Link que vale para o endereço `next`; vazio significa gerar pelo texto ao salvar. */
export function linkForAddress(pin: ResolvedPin | null, next: string): string {
  if (!pin?.link) return '';
  if (locationOrigin(pin.link) === 'text') return fold(pin.address) === fold(next) ? pin.link : '';
  return keepsResolvedLocation(pin.address, next) ? pin.link : '';
}

/** Vínculos recuperados de um rascunho: só entram pares completos de texto. Rascunho antigo não tem o campo. */
export function mergeResolvedPins(current: Record<string, ResolvedPin>, saved: unknown): Record<string, ResolvedPin> {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return current;
  const valid = Object.entries(saved as Record<string, Partial<ResolvedPin>>)
    .filter(([, pin]) => typeof pin?.address === 'string' && typeof pin?.link === 'string' && Boolean(pin.link))
    .map(([key, pin]) => [key, { address: pin.address as string, link: pin.link as string }]);
  return valid.length ? { ...current, ...Object.fromEntries(valid) } : current;
}
