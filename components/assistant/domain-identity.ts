/** Uma cor por área. A cor identifica o domínio; alerta, erro e sucesso continuam pelo significado. */
export type LigeiroDomain = 'financeiro' | 'rotas' | 'clientes' | 'estoque';

export const LIGEIRO_DOMAIN: Record<LigeiroDomain, { mark: string; surface: string; tile: string }> = {
  financeiro: { mark: 'text-emerald-300', surface: 'border-emerald-500/20 bg-emerald-500/[.07]', tile: 'bg-emerald-400/[.14]' },
  rotas: { mark: 'text-sky-300', surface: 'border-sky-500/20 bg-sky-500/[.07]', tile: 'bg-sky-400/[.14]' },
  clientes: { mark: 'text-violet-300', surface: 'border-violet-500/20 bg-violet-500/[.07]', tile: 'bg-violet-400/[.14]' },
  estoque: { mark: 'text-amber-300', surface: 'border-amber-500/20 bg-amber-500/[.07]', tile: 'bg-amber-400/[.14]' },
};

export function ligeiroDomain(scope: string): LigeiroDomain {
  if (/^(rotas?|entregas|pedidos)/.test(scope)) return 'rotas';
  if (/^(clientes?|locais)/.test(scope)) return 'clientes';
  if (/^(estoque|compras|collections|abastecimentos)/.test(scope)) return 'estoque';
  return 'financeiro';
}
