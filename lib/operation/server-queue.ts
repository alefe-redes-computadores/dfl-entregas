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
    try {
      // `wait` cobre só o que existia quando foi chamado. Antes de retirar um aviso já exibido,
      // pergunta de novo: o que foi gravado durante a espera também precisa estar confirmado.
      let confirmed = false;
      for (;;) {
        again = false;
        await input.wait();
        if (stopped) return;
        if (again) continue;
        if (pending && !confirmed) { confirmed = true; continue; }
        break;
      }
      publish(false);
    }
    catch { /* sem resposta do SDK (troca de conta, ambiente sem banco): mantém o que se sabe */ }
    finally {
      clearTimeout(timer);
      running = false;
    }
  };
  return { check: () => { void check(); }, stop: () => { stopped = true; } };
}

/** Uma resposta só para quem precisa encerrar um aviso: a fila chegou ao servidor dentro do prazo? */
export async function serverQueueDrained(wait: () => Promise<void>, timeoutMs = 8000): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<boolean>(done => { timer = setTimeout(() => done(false), timeoutMs); });
  try { return await Promise.race([wait().then(() => true, () => false), expired]); }
  finally { clearTimeout(timer); }
}
