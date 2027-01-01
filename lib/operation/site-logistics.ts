import { siteDeparted, unresolvedReturn } from './returned-handover';
import { routeStartedAt } from '@/lib/operational-time';

/** Saída ou conclusão informadas pelo Site/Admin (autonomia compartilhada).
 * Descreve o que se sabe: nunca cria rota, posição de motoboy nem confirmação física. */
type Value = {
  source_system?: string; completed?: boolean; route_id?: string | null; site_order_status?: string | null;
  operational_completion_source?: string; return_to_store?: { attempt_id?: string; route_id?: string } | null;
  site_finalized_while_returned?: { attempt_id: string } | null;
};
const plain = (v: unknown) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function siteLogisticsNotice(d: Value, routeStarted: boolean, pickup: boolean): string | null {
  if (d.source_system !== 'dfl_site' || /cancel/.test(plain(d.site_order_status))) return null;
  if (unresolvedReturn(d)) {
    return d.site_finalized_while_returned?.attempt_id === d.return_to_store?.attempt_id && d.site_finalized_while_returned
      ? 'O Site marcou este pedido como finalizado, mas ele voltou para a loja. Resolva o retorno para concluir.'
      : /saiu/.test(plain(d.site_order_status))
        ? 'O Site marcou uma nova saída, mas o retorno ainda está aberto aqui. Resolva o retorno primeiro.'
        : null;
  }
  if (d.completed) return d.operational_completion_source === 'dfl_site'
    ? `${pickup ? 'Retirada' : 'Entrega'} concluída pelo Site. Nenhum recebimento foi confirmado por isso.` : null;
  if (!pickup && !routeStarted && /saiu/.test(plain(d.site_order_status)))
    return 'Saída informada pelo Site. Nenhuma rota foi iniciada aqui, então não há posição do motoboy.';
  return null;
}

type Departed = Parameters<typeof siteDeparted>[0] & { route_id?: string | null };
/** Baixa sem exigir rota iniciada: a saída já foi dada pelo Site. Sem rota, ou em rota aberta ainda
 * não iniciada aqui; rota fechada ou ausente continua bloqueando. Nenhuma rota é criada. */
export function concludesOnSiteDeparture(d: Departed & { redispatch?: { after_attempt_id?: string; at?: string } | null; return_to_store?: { attempt_id?: string; route_id?: string } | null }, route: ({ status?: string } & Parameters<typeof routeStartedAt>[0]) | null | undefined): boolean {
  if (d.redispatch || d.return_to_store) return false;
  if (!siteDeparted(d)) return false;
  if (!d.route_id?.trim()) return true;
  return Boolean(route && route.status === 'aberta' && !routeStartedAt(route));
}
