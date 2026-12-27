// Uma composição de acerto para o motoboy: a mesma na prévia, no recibo registrado e na imagem.
// Só formata o que recebe; não recalcula dinheiro. Campo zerado ou desconhecido não aparece.
import { formatOperationalDriverMessage } from '@/lib/operation/driver-message-policy';

export type SettlementEntry = { label: string; amount: number; direction: 'addition' | 'deduction' };
export type SettlementMessage = {
  name: string;
  date: string;
  /** Só a prévia tem título de pendência; recibo registrado não. */
  preview?: boolean;
  routes?: number;
  stops?: number;
  /** Só aparece quando há mais pedidos que paradas (agrupados). */
  orders?: number;
  collections?: number;
  dailyFee?: number;
  dailyFeeNote?: string;
  entries?: readonly SettlementEntry[];
  net?: number;
  recordedAmount?: number;
  excessDeductions?: number;
  priorStoreCredit?: number;
  priorRiderCredit?: number;
  priorDate?: string;
  cashReceived?: number;
  cashChange?: number;
  cashReturned?: number;
  cashKept?: number;
  cashNotes?: readonly string[];
  /** Diferença ainda em aberto e para que lado. */
  due?: { to: 'store' | 'rider'; amount: number };
  carried?: { from: 'store' | 'rider'; amount: number };
  settled?: boolean;
  notes?: readonly string[];
};

const money = (value: number) => 'R$ ' + value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const present = (value: number | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function settlementCountsLine(input: Pick<SettlementMessage, 'routes' | 'stops' | 'orders' | 'collections'>): string {
  return [
    present(input.routes) ? plural(input.routes, 'rota', 'rotas') : '',
    present(input.stops) ? plural(input.stops, 'parada', 'paradas') : '',
    present(input.orders) && input.orders !== input.stops ? plural(input.orders, 'pedido', 'pedidos') : '',
    present(input.collections) ? plural(input.collections, 'coleta', 'coletas') : '',
  ].filter(Boolean).join(' · ');
}

export function settlementMessageText(input: SettlementMessage): string {
  const [year, month, day] = input.date.split('-');
  const counts = settlementCountsLine(input);
  const entries = (input.entries ?? []).filter(entry => present(entry.amount));
  const composition = [
    present(input.dailyFee) ? `Diária: ${money(input.dailyFee)}` : '',
    present(input.dailyFee) && input.dailyFeeNote ? `_${input.dailyFeeNote}_` : '',
    ...entries.map(entry => `${entry.label}: ${entry.direction === 'addition' ? '+' : '−'} ${money(entry.amount)}`),
    present(input.priorStoreCredit) ? `Saldo anterior da loja${input.priorDate ? ` (${input.priorDate})` : ''}: ${money(input.priorStoreCredit)}` : '',
    present(input.priorRiderCredit) ? `Saldo anterior a receber${input.priorDate ? ` (${input.priorDate})` : ''}: ${money(input.priorRiderCredit)}` : '',
    present(input.excessDeductions) ? `Abatimentos além da diária: ${money(input.excessDeductions)}` : '',
  ].filter(Boolean);
  const cash = [
    present(input.cashReceived) ? `Recebido dos clientes: ${money(input.cashReceived)}` : '',
    present(input.cashChange) ? `Troco registrado: ${money(input.cashChange)}` : '',
    present(input.cashReturned) ? `Devolvido à loja: ${money(input.cashReturned)}` : '',
    present(input.cashKept) ? `Ficou com você: ${money(input.cashKept)}` : '',
    ...(input.cashNotes ?? []),
  ].filter(Boolean);
  const status = [
    input.due && present(input.due.amount) ? (input.due.to === 'store' ? `*Falta devolver à loja: ${money(input.due.amount)}*` : `*A loja ainda paga: ${money(input.due.amount)}*`) : '',
    input.carried && present(input.carried.amount) ? `Fica para o próximo acerto: ${money(input.carried.amount)} ${input.carried.from === 'store' ? 'da loja com você' : 'a seu favor'}` : '',
    input.settled ? '✓ Quitação registrada pela loja' : '',
  ].filter(Boolean);
  return formatOperationalDriverMessage([
    `🧾 *Acerto da diária – DFL*${input.preview ? ' · aguardando conferência' : ''}`,
    `${input.name} · ${day}/${month}/${year}`,
    counts,
    '',
    ...(composition.length ? ['*Composição do acerto*', ...composition, ''] : []),
    present(input.net) || input.net === 0 ? `*Valor líquido: ${money(input.net as number)}*` : present(input.recordedAmount) ? `*Valor registrado: ${money(input.recordedAmount)}*` : '',
    ...status,
    '',
    ...(cash.length ? ['*Conferência de caixa*', ...cash, ''] : []),
    ...(input.notes?.length ? [...input.notes, ''] : []),
    input.preview ? '_Prévia: nada foi registrado nem quitado._' : `_Obrigado pelo trabalho, ${input.name.split(' ')[0]}!_`,
  ]);
}
