/** Valor para leitura, sem o "R$": milhar com ponto e centavos com vírgula. Rascunhos de campos continuam sem milhar. */
export const amountBR = (value: number): string =>
  value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
