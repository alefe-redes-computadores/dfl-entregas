import { auth } from '@/lib/firebase';
import { isHmlOperator } from '@/lib/access/roles';

/**
 * Homologação: a conta de teste não tem o envio imediato de produção (exclusivo do proprietário) e não há
 * agendador. Saída e conclusão usam a mesma permissão restrita do botão "enviar atualizações ao Site".
 * Fora da conta de teste devolve null e o caminho normal segue.
 */
export async function hmlRelayKick(): Promise<boolean | null> {
  const user = auth.currentUser;
  if (!user || !isHmlOperator(user.uid)) return null;
  try {
    const response = await fetch('/api/internal/hml-relay', { method: 'POST',
      headers: { authorization: 'Bearer ' + await user.getIdToken() }, cache: 'no-store', keepalive: true });
    const body = await response.json().catch(() => null);
    return response.ok && body?.ok === true;
  } catch {
    return false;
  }
}
