/** Diz de onde sai cada número do relatório, para ele fechar com o Início sem igualar universos diferentes. */
import type { ReportScope } from './types';

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Recorte por extenso (chaves AAAA-MM-DD): o Início mostra um dia; o Relatório precisa dizer quais dias soma. */
export function reportRangeText(startKey: string | null, endKey: string): string {
  const br = (key: string) => key.split('-').reverse().slice(0, 2).join('/');
  if (!startKey) return 'em todo o histórico';
  return startKey === endKey ? `em ${br(endKey)}` : `de ${br(startKey)} a ${br(endKey)}`;
}

export function reportScopeNote(scope: ReportScope, range?: string): string {
  const out = [
    scope.cancelled ? n(scope.cancelled, 'cancelado', 'cancelados') : '',
    scope.outside ? n(scope.outside, 'de teste ou interno', 'de teste ou internos') : '',
  ].filter(Boolean).join(' e ');
  const split = scope.otherDelivery
    ? `: ${n(scope.ownDelivery, 'entrega da loja', 'entregas da loja')} e ${scope.otherDelivery} por plataforma, retirada ou rota interna`
    : '';
  if (!split && !out && !range) return '';
  return `${n(scope.orders, 'pedido', 'pedidos')} ${range || 'no período'}${split}.${out ? ` Fora da conta: ${out}.` : ''}`;
}
