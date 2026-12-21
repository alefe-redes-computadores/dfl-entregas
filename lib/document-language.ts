/**
 * Vocabulário único dos documentos compartilháveis (imagens, mensagens e textos de acerto e rota).
 * Só apresentação: nenhum valor é calculado, arredondado ou decidido aqui.
 */
export const countLabel = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export const stopLabel = (position: number): string => `Parada ${position}`;

/** Termos de caixa. Remuneração, dinheiro recebido, troco, fundo e devolução nunca se confundem. */
export const CASH_TERMS = {
  received: 'Dinheiro recebido',
  change: 'Troco dos pedidos',
  orders: 'Total dos pedidos em dinheiro',
  toReturn: 'Devolução prevista',
  kept: 'Fica com o motoboy (previsto)',
  fund: 'Fundo de troco',
} as const;

export const CHANGE_RULE_NOTE = 'O troco é por conta da loja: o acerto parte de tudo o que os clientes entregaram.';
export const CHANGE_FUND_NOTE = 'Não entra neste acerto; confira à parte.';

export const cardMachineLabel = (charges: number): string =>
  charges > 0 ? `Levar maquininha para ${countLabel(charges, 'cobrança', 'cobranças')}` : 'Não precisa levar maquininha';

/** Só afirma quem definiu a ordem quando há essa evidência. */
export const ROUTE_ORDER = {
  pending: 'Ordem a definir',
  unproven: 'Ordem da lista, sem roteirização automática',
  store: 'Ordem definida pela loja',
  automatic: 'Ordem sugerida automaticamente',
  mixed: 'Ordem automática com ajustes da loja',
} as const;
