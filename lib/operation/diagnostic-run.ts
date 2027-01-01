/** VF65: cada verificação termina em um estado explícito; uma falha não interrompe as outras. */
export type DiagnosticOutcome = 'ok' | 'attention' | 'unverified' | 'not_applicable';
export type DiagnosticState = DiagnosticOutcome | 'waiting' | 'running' | 'failed' | 'timeout' | 'cancelled';
export type DiagnosticResult = { state: DiagnosticState; detail: string };
export type DiagnosticCheck = {
  id: string;
  label: string;
  timeoutMs: number;
  run: (signal: AbortSignal) => Promise<{ state: DiagnosticOutcome; detail: string }>;
};

export const TERMINAL_STATES: readonly DiagnosticState[] = ['ok', 'attention', 'unverified', 'not_applicable', 'failed', 'timeout', 'cancelled'];

export async function runDiagnosticCheck(check: DiagnosticCheck, signal: AbortSignal): Promise<DiagnosticResult> {
  if (signal.aborted) return { state: 'cancelled', detail: 'Cancelada antes de começar.' };
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: (() => void) | undefined;
  const limit = new Promise<DiagnosticResult>(resolve => {
    timer = setTimeout(() => { resolve({ state: 'timeout', detail: 'Sem resposta em ' + Math.ceil(check.timeoutMs / 1000) + ' s. Não comprova falha do serviço.' }); controller.abort(); }, check.timeoutMs);
    cancel = () => { resolve({ state: 'cancelled', detail: 'Cancelada a pedido.' }); controller.abort(); };
    signal.addEventListener('abort', cancel, { once: true });
  });
  const work: Promise<DiagnosticResult> = Promise.resolve()
    .then(() => check.run(controller.signal))
    .catch(() => ({ state: 'failed' as const, detail: 'A verificação não pôde ser executada.' }));
  try {
    return await Promise.race([work, limit]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (cancel) signal.removeEventListener('abort', cancel);
  }
}

/** Sequencial para o progresso ser real; todo item informado recebe um estado terminal. */
export async function runDiagnostics(
  checks: readonly DiagnosticCheck[],
  signal: AbortSignal,
  onUpdate: (id: string, result: DiagnosticResult) => void,
): Promise<void> {
  for (const check of checks) {
    if (!signal.aborted) onUpdate(check.id, { state: 'running', detail: 'Verificando…' });
    onUpdate(check.id, await runDiagnosticCheck(check, signal));
  }
}

export function summarizeDiagnostics(results: readonly DiagnosticResult[]) {
  const done = results.filter(result => TERMINAL_STATES.includes(result.state)).length;
  const problems = results.filter(result => result.state === 'attention' || result.state === 'failed').length;
  const inconclusive = results.filter(result => result.state === 'unverified' || result.state === 'timeout' || result.state === 'cancelled').length;
  const title = done < results.length ? 'Verificação em andamento'
    : problems ? (problems === 1 ? '1 item requer atenção' : problems + ' itens requerem atenção')
    : inconclusive ? 'Verificação parcial'
    : 'Tudo o que foi verificado está em ordem';
  return { done, total: results.length, problems, inconclusive, title };
}
