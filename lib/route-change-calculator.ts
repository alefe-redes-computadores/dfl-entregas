/** O4 (EN20) — calculadora de troco do caixa do motoboy. Não altera o troco inicial registrado da rota. Centavos internos. */
export type ChangeCalculatorInput = { initialCash: number; orderAmount: number; receivedCash: number };
export type ChangeCalculatorResult = {
  changeDue: number;          // troco a devolver = recebido − pedido (≥ 0)
  shortage: number;           // falta para fornecer o troco com o saldo inicial informado (≥ 0)
  changeGiven: number;        // troco efetivamente devolvido com o caixa disponível
  cashAfter: number;          // saldo após pagamento integral e troco devolvido
};
const cents = (v: number) => (Number.isFinite(v) && v > 0 ? Math.round(v * 100) : 0);
export function calculateChange(input: ChangeCalculatorInput): ChangeCalculatorResult {
  const initial = cents(input.initialCash), order = cents(input.orderAmount), received = cents(input.receivedCash);
  const changeDue = Math.max(0, received - order);
  const shortage = Math.max(0, changeDue - initial);
  const available = initial + received;
  const changeGiven = Math.min(changeDue, available);
  const cashAfter = available - changeGiven;
  return { changeDue: changeDue / 100, shortage: shortage / 100, changeGiven: changeGiven / 100, cashAfter: cashAfter / 100 };
}
