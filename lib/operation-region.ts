/** Município da operação: uma só configuração (Minha Loja) para busca, mapas e validação. Patos de Minas é o padrão atual. */
export type OperationRegion = { city: string; uf: string };
export const DEFAULT_REGION: OperationRegion = { city: 'Patos de Minas', uf: 'MG' };
let current: OperationRegion = DEFAULT_REGION;

export function normalizeRegion(city?: string | null, uf?: string | null): OperationRegion {
  const name = String(city || '').replace(/\s+/g, ' ').trim();
  const state = String(uf || '').trim().toUpperCase();
  if (!name) return DEFAULT_REGION;
  return { city: name, uf: /^[A-Z]{2}$/.test(state) ? state : DEFAULT_REGION.uf };
}
export function setOperationRegion(city?: string | null, uf?: string | null): void { current = normalizeRegion(city, uf); }
export function operationRegion(): OperationRegion { return current; }
export const regionSuffix = () => `${current.city} - ${current.uf}`;
export const regionLabel = () => `${current.city}, ${current.uf}`;

const fold = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function mentionsRegionCity(text: string): boolean {
  const city = fold(current.city).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`(^|[^a-z0-9])${city}($|[^a-z0-9])`).test(fold(text));
}

/** ", Município - UF" repetido no texto do endereço: sai da exibição; nomes de rua ficam. */
export function regionSuffixPattern(): RegExp {
  const esc = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`,?\\s*${esc(current.city)}\\s*(?:[-/,]\\s*${current.uf})?(?![\\wÀ-ÿ])`, 'gi');
}
