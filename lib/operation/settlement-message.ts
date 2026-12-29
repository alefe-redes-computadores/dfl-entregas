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

/** Conversa com quem entregou: primeiro o que interessa, depois a conta, sem termo de sistema. */
export function settlementMessageText(input: SettlementMessage): string {
  const [year, month, day] = input.date.split('-');
  const counts = settlementCountsLine(input);
  const entries = (input.entries ?? []).filter(entry => present(entry.amount));
  const before = input.priorDate ? ` (${input.priorDate})` : '';
  const composition = [
    present(input.dailyFee) ? `• Diária: ${money(input.dailyFee)}` : '',
    present(input.dailyFee) && input.dailyFeeNote ? `  _${input.dailyFeeNote}_` : '',
    ...entries.map(entry => `• ${entry.label}: ${entry.direction === 'addition' ? '+' : '−'} ${money(entry.amount)}`),
    present(input.priorStoreCredit) ? `• Ficou de antes para a loja${before}: ${money(input.priorStoreCredit)}` : '',
    present(input.priorRiderCredit) ? `• Ficou de antes para você${before}: ${money(input.priorRiderCredit)}` : '',
    present(input.excessDeductions) ? `• Descontos que passaram da diária: ${money(input.excessDeductions)}` : '',
  ].filter(Boolean);
  const cash = [
    present(input.cashReceived) ? `• Você recebeu dos clientes: ${money(input.cashReceived)}` : '',
    present(input.cashChange) ? `• Troco dado: ${money(input.cashChange)}` : '',
    present(input.cashReturned) ? `• Você entregou na loja: ${money(input.cashReturned)}` : '',
    present(input.cashKept) ? `• Ficou com você: ${money(input.cashKept)}` : '',
    ...(input.cashNotes ?? []).map(note => `• ${note}`),
  ].filter(Boolean);
  const status = [
    input.due && present(input.due.amount) ? (input.due.to === 'store' ? `👉 *Falta você entregar na loja: ${money(input.due.amount)}*` : `👉 *A loja ainda vai te pagar: ${money(input.due.amount)}*`) : '',
    input.carried && present(input.carried.amount) ? `👉 Fica para o próximo acerto: ${money(input.carried.amount)} ${input.carried.from === 'store' ? 'que você deve à loja' : 'a seu favor'}` : '',
    input.settled ? '✅ Acerto quitado' : '',
  ].filter(Boolean);
  return formatOperationalDriverMessage([
    `Oi, ${input.name.trim()}! Segue seu acerto de *${day}/${month}/${year}* 👇`,
    counts ? `🛵 ${counts}` : '',
    '',
    present(input.net) || input.net === 0 ? `💰 *Sua diária: ${money(input.net as number)}*` : present(input.recordedAmount) ? `💰 *Valor anotado: ${money(input.recordedAmount)}*` : '',
    ...status,
    '',
    ...(composition.length ? ['*Como deu esse valor*', ...composition, ''] : []),
    ...(cash.length ? ['*Dinheiro das entregas*', ...cash, ''] : []),
    ...(input.notes?.length ? [...input.notes, ''] : []),
    input.preview ? '⏳ _Ainda é uma prévia: a loja vai conferir. Nada foi registrado nem quitado._' : 'Obrigado pelo trabalho! 🙌',
  ]);
}
