/**
 * "Ainda há alterações que o servidor não confirmou?" — respondido pelo próprio Firestore
 * (`waitForPendingWrites`), inclusive para gravações herdadas de uma sessão encerrada.
 * Não guarda conteúdo, não repete envio e não cria uma segunda fila.
 */
export function createServerQueueWatcher(input: {
  wait: () => Promise<void>; onChange: (pending: boolean) => void; delayMs?: number;
}) {
  let running = false, again = false, pending = false, stopped = false;
  const publish = (value: boolean) => { if (!stopped && value !== pending) { pending = value; input.onChange(value); } };
  const check = async () => {
    if (stopped) return;
    if (running) { again = true; return; }
    running = true;
    // Só avisa quando a confirmação demora: gravação normal não pisca na tela.
    const timer = setTimeout(() => publish(true), input.delayMs ?? 2000);
    try { await input.wait(); publish(false); }
    catch { /* sem resposta do SDK (troca de conta, ambiente sem banco): mantém o que se sabe */ }
    finally {
      clearTimeout(timer);
      running = false;
      if (again) { again = false; void check(); }
    }
  };
  return { check: () => { void check(); }, stop: () => { stopped = true; } };
}
