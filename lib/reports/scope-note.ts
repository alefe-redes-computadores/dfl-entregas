/** Diz de onde sai cada número do relatório, para ele fechar com o Início sem igualar universos diferentes. */
import type { ReportScope } from './types';

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function reportScopeNote(scope: ReportScope): string {
  const out = [
    scope.cancelled ? n(scope.cancelled, 'cancelado', 'cancelados') : '',
    scope.outside ? n(scope.outside, 'de teste ou interno', 'de teste ou internos') : '',
  ].filter(Boolean).join(' e ');
  const split = scope.otherDelivery
    ? `: ${n(scope.ownDelivery, 'entrega da loja', 'entregas da loja')} e ${scope.otherDelivery} por plataforma, retirada ou rota interna`
    : '';
  if (!split && !out) return '';
  return `${n(scope.orders, 'pedido', 'pedidos')} no período${split}.${out ? ` Fora da conta: ${out}.` : ''}`;
}
