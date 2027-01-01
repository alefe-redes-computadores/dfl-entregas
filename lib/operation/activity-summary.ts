/**
 * NT08/NT09: acontecimento registrado é Atenção (falha ou risco) ou Atividade (rotina).
 * Atividade é agrupada por categoria no dia e nunca disputa o sino com o que exige ação.
 */
import type { Notice } from '@/lib/operation/notification-history';

export type NoticeClass = 'attention' | 'activity';
const ATTENTION = /^(sync-failure|stock-(?:zero|low)|ifood-route:)/;
export const noticeClass = (notice: Pick<Notice, 'key' | 'category'>): NoticeClass =>
  ATTENTION.test(notice.key) || /syncFailure|stockZero|stockLow|ifoodPending/.test(String(notice.category || '')) ? 'attention' : 'activity';

const GROUPS: readonly [RegExp, (count: number) => string, string][] = [
  [/^route-finished:/, n => `${n} ${n === 1 ? 'rota concluída' : 'rotas concluídas'}`, 'Última conclusão'],
  [/^route-started:/, n => `${n} ${n === 1 ? 'rota iniciada' : 'rotas iniciadas'}`, 'Última saída'],
  [/^site-order:/, n => `${n} ${n === 1 ? 'pedido do Site recebido' : 'pedidos do Site recebidos'}`, 'Último recebido'],
];

export type ActivityGroup = { key: string; title: string; detail: string; count: number; at: number; ids: string[]; href: string | null };

const clock = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });

/** Só o dia corrente; registros individuais continuam na Central. */
export function todayActivity(rows: readonly Notice[], now = Date.now()): ActivityGroup[] {
  const today = day.format(now);
  const buckets = new Map<string, Notice[]>();
  for (const row of rows) {
    if (row.deleted || row.archived || noticeClass(row) !== 'activity' || day.format(row.at) !== today) continue;
    const group = GROUPS.findIndex(([pattern]) => pattern.test(row.key));
    const key = group >= 0 ? `group:${group}` : 'other';
    buckets.set(key, [...(buckets.get(key) || []), row]);
  }
  return Array.from(buckets, ([key, list]) => {
    const latest = list.reduce((a, b) => (b.at > a.at ? b : a));
    const rule = key === 'other' ? null : GROUPS[Number(key.slice(6))];
    const single = list.length === 1;
    return {
      key, count: list.length, at: latest.at, ids: list.map(row => row.id), href: single ? latest.href : null,
      title: single ? latest.title : rule ? rule[1](list.length) : `${list.length} outros acontecimentos`,
      detail: single ? clock.format(latest.at) : `${rule ? rule[2] : 'Mais recente'} às ${clock.format(latest.at).replace(':', 'h')}`,
    };
  }).sort((a, b) => b.at - a.at);
}
