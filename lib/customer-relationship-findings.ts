/** "O que o Ligeiro identificou": somente fatos registrados nos pedidos; sem registro, sem frase. */
import type { Delivery } from '@/types';
import { deliveryAttemptLabel, deliveryAttemptSummary } from '@/lib/delivery-attempts';
import { customerRelationshipScore } from '@/lib/customer-relationship-score';

export type RelationshipFinding = { kind: 'frequency' | 'preference' | 'delivery' | 'agreement'; title: string; text: string };

const MS_DAY = 86_400_000;
const weekdays = ['aos domingos', 'às segundas', 'às terças', 'às quartas', 'às quintas', 'às sextas', 'aos sábados'];
const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekday = (date: Date) => names.indexOf(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(date));
const times = (count: number) => count === 1 ? '1 pedido' : `${count} pedidos`;

export function relationshipHeadline(deliveries: readonly Delivery[], now = new Date()): { title: string; text: string } {
  const value = customerRelationshipScore(deliveries, now);
  if (!value.completedOrders) return { title: 'Em formação', text: 'Ainda não há compra concluída para descrever o relacionamento.' };
  const recent = completed(deliveries).filter(item => now.getTime() - Date.parse(item.created_at || '') <= 60 * MS_DAY).length;
  const title = value.tier === 'inativo' ? 'Sem comprar há mais de 6 meses' : value.completedOrders >= 5 && recent >= 2 ? 'Cliente recorrente' : recent ? 'Cliente em aproximação' : 'Sem compra recente';
  return { title, text: recent ? `Realizou ${times(recent)} nos últimos 60 dias.` : `Última compra há ${value.daysSinceLastPurchase ?? '—'} dias.` };
}

function completed(deliveries: readonly Delivery[]): Delivery[] {
  const seen = new Set<string>();
  return deliveries.filter(item => {
    if (!item.completed || item.developer_test || item.exclude_from_reports || item.exclude_customer_metrics || !item.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export function relationshipFindings(deliveries: readonly Delivery[], now = new Date()): RelationshipFinding[] {
  const orders = completed(deliveries), result: RelationshipFinding[] = [];
  const days = orders.map(item => Date.parse(item.created_at || '')).filter(Number.isFinite).map(time => weekday(new Date(time)));
  if (days.length >= 4) {
    const weekend = days.filter(day => day === 0 || day === 5 || day === 6).length;
    const counts = names.map((_, day) => days.filter(item => item === day).length);
    const best = counts.indexOf(Math.max(...counts));
    if (weekend / days.length >= 0.7) result.push({ kind: 'frequency', title: 'Frequência de compra', text: 'Costuma realizar pedidos de sexta a domingo.' });
    else if (counts[best] / days.length >= 0.4) result.push({ kind: 'frequency', title: 'Frequência de compra', text: `Costuma realizar pedidos ${weekdays[best]}.` });
  }
  // Produto conta uma vez por pedido: um combo grande não vira hábito.
  const products = new Map<string, number>();
  for (const order of orders) for (const name of new Set((order.site_order_items ?? []).map(item => item.name.trim()).filter(Boolean))) products.set(name, (products.get(name) ?? 0) + 1);
  const ranked = [...products].sort((a, b) => b[1] - a[1]);
  if (ranked[0]?.[1] >= 2 && ranked[0][1] > (ranked[1]?.[1] ?? 0)) result.push({ kind: 'preference', title: 'Preferências', text: `${ranked[0][0]} é o produto mais pedido (em ${times(ranked[0][1])}).` });
  const attempts = deliveries.flatMap(item => deliveryAttemptSummary(item.delivery_attempts).history).sort((a, b) => b.at.localeCompare(a.at));
  if (attempts.length) result.push({ kind: 'delivery', title: 'Ocorrência de entrega', text: `${attempts.length === 1 ? 'Uma entrega precisou de nova tentativa' : `${attempts.length} tentativas não concluídas`}. ${attempts.length === 1 ? 'Motivo registrado' : 'Motivo mais recente'}: ${deliveryAttemptLabel(attempts[0].reason).toLowerCase()}.` });
  const { onTime, late } = customerRelationshipScore(deliveries, now).agreements;
  if (onTime + late) result.push({ kind: 'agreement', title: 'Pagamentos combinados', text: late === 0 ? 'Todos os recebimentos vencidos foram quitados no prazo.' : `${late} de ${onTime + late} passaram da data combinada; ${onTime} no prazo.` });
  return result;
}
