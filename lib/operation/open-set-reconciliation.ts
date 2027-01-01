/** R19 — autoridade do servidor sobre o que está em andamento.
 * A busca incremental só traz o que mudou depois de um ponto de partida. Quando esse ponto vinha da
 * gravação mais recente deste aparelho, uma mudança anterior feita por outro (Site, servidor, outro
 * celular) nunca chegava: a tela ficava velha para sempre e retirar, reinserir ou iniciar a rota era
 * recusado sem saída. Regras puras; nenhuma leitura ou gravação aqui. */
export const SYNC_OVERLAP_MS = 30 * 60 * 1000;

/** Ponto de partida da busca incremental: nunca depois da última sincronização confirmada.
 * Sem ela (instalação anterior a esta regra), devolve 0 = baixar a coleção inteira uma vez. */
export function incrementalSince(newestLocalMs: number, lastSyncMs: number): number {
  if (!(newestLocalMs > 0) || !(lastSyncMs > 0)) return 0;
  return Math.max(1, Math.min(newestLocalMs, lastSyncMs) - SYNC_OVERLAP_MS);
}

export function unionById<T extends { id: string }>(...lists: readonly (readonly T[])[]): T[] {
  const byId = new Map<string, T>();
  for (const list of lists) for (const item of list) byId.set(item.id, item);
  return [...byId.values()];
}

/** Itens que o aparelho ainda julga em andamento e que o servidor não devolveu como tal:
 * precisam ser conferidos um a um (podem ter sido concluídos, movidos ou apagados). */
export function openIdsToVerify<T extends { id: string }>(
  local: readonly T[], served: readonly T[], isOpen: (item: T) => boolean,
): string[] {
  const known = new Set(served.map(item => item.id));
  return local.filter(item => isOpen(item) && !known.has(item.id)).map(item => item.id);
}

/** Só sai da lista o que o servidor confirmou não existir e que ninguém alterou durante a busca. */
export function dropConfirmedAbsent<T extends { id: string }>(
  merged: readonly T[], absent: ReadonlySet<string>,
  baseline: ReadonlyMap<string, string>, signature: (item: T) => string,
): T[] {
  if (!absent.size) return merged as T[];
  return merged.filter(item => !(absent.has(item.id) && baseline.get(item.id) === signature(item)));
}

/** Recusas que significam "a cópia deste aparelho está velha", e não falta de rede ou de permissão. */
export function isStaleRecordError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && code !== 'aborted' && code !== 'failed-precondition') return false;
  const message = error instanceof Error ? error.message : '';
  return /outro aparelho|mudou de rota|situação da rota mudou|não está mais aberta no servidor|desapareceu do servidor|foi removida\. Sincronize|diferente no servidor|não encontrada no servidor|diferente do que aparece aqui/i.test(message);
}

export const STALE_RECOVERED_MESSAGE = 'Este aparelho estava desatualizado. Já atualizei com o servidor: confira e toque novamente.';

/** A transação repetiu depois de o servidor já ter aplicado: todos no destino, com o recibo desta mesma operação. */
export function transferAlreadyApplied(remotes: readonly { route_id?: string; route_transfer_audit?: readonly { operation_id: string }[] }[], operationId: string, destinationId: string): boolean {
  return remotes.length > 0 && remotes.every(d => (d.route_id || '') === destinationId && Boolean(d.route_transfer_audit?.some(e => e.operation_id === operationId)));
}

/** Falha técnica do servidor (texto em inglês) vira frase de gente, sem perder o código. */
export function withReadableMessage(error: unknown): unknown {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code !== 'string') return error;
  const known: Record<string, string> = {
    unavailable: 'Sem resposta do servidor. Confira a internet e veja se a mudança aparece antes de repetir.',
    'deadline-exceeded': 'O servidor demorou a responder. Confira se a mudança aparece antes de repetir.',
    aborted: 'Outra alteração aconteceu ao mesmo tempo. Confira e toque novamente.',
  };
  const message = known[code.replace(/^firestore\//, '')];
  return message ? Object.assign(new Error(message), { code }) : error;
}
