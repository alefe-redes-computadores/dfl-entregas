/**
 * NT04: visualizar não resolve. Um aviso de atenção só consta como resolvido quando a causa
 * deixou de existir nos dados; sem evidência, continua em aberto. O histórico nunca é apagado.
 */
import { noticeClass } from '@/lib/operation/activity-summary';
import type { Notice } from '@/lib/operation/notification-history';

export interface ResolutionFacts {
  products: ReadonlyArray<{ id: string; current_quantity: number; minimum_quantity: number }>;
  confirmations: ReadonlyArray<{ route_id?: string; status?: string }>;
  syncError: unknown;
  lastSuccessfulSyncAt: number | null;
}

export type NoticeState = 'open' | 'resolved' | null;

export function noticeState(notice: Pick<Notice, 'key' | 'category' | 'at'>, facts: ResolutionFacts): NoticeState {
  if (noticeClass(notice) !== 'attention') return null;
  if (notice.key === 'sync-failure')
    return !facts.syncError && (facts.lastSuccessfulSyncAt || 0) > notice.at ? 'resolved' : 'open';
  if (notice.key.startsWith('stock-threshold:')) {
    const ids = notice.key.slice('stock-threshold:'.length).split('|').map(part => part.replace(/:(?:zero|low)$/, ''));
    const restocked = ids.every(id => {
      const product = facts.products.find(item => item.id === id);
      return Boolean(product) && product!.current_quantity > Math.max(0, product!.minimum_quantity);
    });
    return restocked ? 'resolved' : 'open';
  }
  if (notice.key.startsWith('ifood-route:')) {
    const route = notice.key.slice('ifood-route:'.length);
    const items = facts.confirmations.filter(item => item.route_id === route);
    return items.length && items.every(item => (item.status || 'pending') !== 'pending') ? 'resolved' : 'open';
  }
  return 'open';
}

/** NT03: a mesma condição em aberto aparece uma vez (a mais recente); os registros seguem em "Todas". */
export function latestPerCondition<T extends Pick<Notice, 'key'>>(rows: readonly T[]): T[] {
  const seen = new Set<string>();
  return rows.filter(row => !seen.has(row.key) && Boolean(seen.add(row.key)));
}
