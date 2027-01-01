/**
 * O que o aplicativo JÁ descobriu sobre um endereço (organizador de rotas, ficha, entrada do pedido).
 * Uma memória só, para nenhuma tela ou mensagem refazer a análise nem esquecer o diagnóstico.
 * Sem rede aqui. Serviço indisponível não é registrado como "não encontrado".
 */
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import type { LatLngPoint } from '@/lib/maps';

export type GeoEvidence = { kind: 'exact' | 'approximate'; point: LatLngPoint } | { kind: 'not_found' };
type Stored = GeoEvidence & { at: number };

const KEY = 'dfl-geo-evidence-v1';
export const GEO_EVIDENCE_EVENT = 'dfl:geo-evidence';
const TTL: Record<GeoEvidence['kind'], number> = { exact: 30 * 86_400_000, approximate: 30 * 86_400_000, not_found: 7 * 86_400_000 };

export const geoKey = (address?: string | null) => {
  const raw = String(address || '').trim();
  return raw ? (canonicalizeOperationalAddress(raw).address || raw).toLocaleLowerCase('pt-BR').trim() : '';
};

function read(): Record<string, Stored> {
  try { return JSON.parse(globalThis.localStorage?.getItem(KEY) || '{}') || {}; } catch { return {}; }
}

export function rememberGeoEvidence(address: string, evidence: GeoEvidence, now = Date.now()): void {
  const key = geoKey(address);
  if (!key) return;
  try {
    const rows = read();
    delete rows[key];
    rows[key] = { ...evidence, at: now };
    globalThis.localStorage?.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(rows).slice(-300))));
    globalThis.window?.dispatchEvent(new Event(GEO_EVIDENCE_EVENT));
  } catch { /* armazenamento bloqueado: o diagnóstico vale só nesta tela */ }
}

export function geoEvidence(address?: string | null, now = Date.now()): GeoEvidence | null {
  const key = geoKey(address);
  if (!key) return null;
  const row = read()[key];
  if (!row || !TTL[row.kind] || now - row.at > TTL[row.kind]) return null;
  return row;
}
