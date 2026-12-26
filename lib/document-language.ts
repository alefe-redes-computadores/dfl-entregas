/**
 * Vocabulário único dos documentos compartilháveis (imagens, mensagens e textos de acerto e rota).
 * Só apresentação: nenhum valor é calculado, arredondado ou decidido aqui.
 */
export const countLabel = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export const stopLabel = (position: number): string => `Parada ${position}`;

/** Termos de caixa. Remuneração, dinheiro recebido, troco, fundo e devolução nunca se confundem. */
export const CASH_TERMS = {
  received: 'Recebido dos clientes',
  change: 'Troco dos pedidos',
  orders: 'Total dos pedidos em dinheiro',
  toReturn: 'Devolução prevista à loja',
  kept: 'Fica com o motoboy (previsto)',
  fund: 'Fundo de troco',
} as const;

export const CHANGE_RULE_NOTE = 'O troco é por conta da loja: o acerto parte de tudo o que os clientes entregaram.';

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

/** Conferência do fundo antes de sair: só descreve o que o motor de caixa da rota já calculou. */
export function changeFundLines(fund: number, required: number, shortfall: number, money: (value: number) => string): { text: string; attention: boolean }[] {
  if (required <= 0) return fund > 0 ? [{ text: `${CASH_TERMS.fund}: R$ ${money(fund)} · nenhum troco previsto`, attention: false }] : [];
  return [
    { text: `${CASH_TERMS.fund}: R$ ${money(fund)} · troco previsto: R$ ${money(required)}`, attention: false },
    ...(shortfall > 0 ? [{ text: `Faltam R$ ${money(shortfall)} em espécie: reforce o fundo ou combine Pix`, attention: true }] : []),
  ];
}

/**
 * O que estaria em espécie ao voltar SE todo o troco saiu do fundo. O acerto não registra a origem do
 * troco, então isto é sempre um cenário declarado, nunca a devolução registrada. Fora dele (sem fundo,
 * sem troco ou troco maior que o fundo) não há total a consolidar.
 */
export function fundScenario(toReturn: number, fund: number, change: number): { balance: number; total: number } | null {
  const balance = Math.round(fund * 100) - Math.round(change * 100);
  if (fund <= 0 || change <= 0 || balance < 0) return null;
  return { balance: balance / 100, total: (Math.round(toReturn * 100) + balance) / 100 };
}

/**
 * Conferência do fundo no acerto. Não entra no cálculo: o acerto não registra como cada troco foi pago,
 * então a frase diz o que muda na devolução em cada caso, sem presumir.
 */
export function changeFundConference(fund: number, change: number, money: (value: number) => string, toReturn?: number): string {
  const difference = Math.round(fund * 100) - Math.round(change * 100);
  const amount = `R$ ${money(Math.abs(difference) / 100)}`;
  if (change <= 0) return 'Sem troco previsto. O fundo é conferido à parte, fora do acerto.';
  const scenario = toReturn === undefined ? null : fundScenario(toReturn, fund, change);
  const total = scenario ? ` Nesse caso, a estimativa é de R$ ${money(scenario.total)} em espécie ao todo.` : '';
  if (difference > 0) return `Se o troco sair do fundo, sobram ${amount} para devolver além do acerto.${total}`;
  if (difference === 0) return 'O troco é igual ao fundo. Se sair dele, não há sobra a devolver.';
  return `O troco passa do fundo em ${amount}. Pago por Pix, a devolução confere; se sair do dinheiro recebido, voltam ${amount} a menos.`;
}

/** O mesmo fato na tela, na mensagem e na imagem do acerto quando o troco passa do fundo. */
export const CHANGE_COVERAGE_PENDING = 'Forma de cobertura ainda não registrada.';
export function changeExcessNote(excess: number, money: (value: number) => string): string {
  return `O troco passou do fundo em R$ ${money(excess)}. ${CHANGE_COVERAGE_PENDING}`;
}
