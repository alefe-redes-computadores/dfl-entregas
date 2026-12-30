/** Ligeiro responde perguntas do dia com os mesmos dados e autoridades das telas. Só leitura; nada é estimado. */
import type { Customer, Delivery, Route, StockSupplier, StockSupply } from '@/types';
import { normalizeOperationSearch } from '@/lib/operation/searchR99';
import { orderOperationalDate } from '@/lib/operation/contextual-orders';
import { needsRedeliveryDecision } from '@/lib/operation/redelivery-closure';
import { outstandingCents } from '@/lib/operation/day-indicators';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isSyntheticOperationalRoute, routeStartedAt } from '@/lib/operational-time';
import { excludedFromReports } from '@/lib/operation/report-eligibility';
import { countsInReports } from '@/lib/reports/eligibility';
import { deliveryCommercialNumber } from '@/lib/delivery-presentation';

export type LigeiroAnswerRow = { id: string; title: string; detail: string; href: string };
export type LigeiroAnswer = { title: string; headline: string; rows: LigeiroAnswerRow[]; href: string; action: string };
export type LigeiroAnswerData = {
  deliveries: readonly Delivery[]; routes: readonly Route[];
  customers?: readonly Customer[];
  supplies?: readonly StockSupply[]; suppliers?: readonly StockSupplier[];
  attention?: readonly { signal: { id: string; title: string; message: string }; href: string }[];
  dateKey: string;
};

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const orderLabel = (d: Delivery) => d.customer_name || `Pedido ${deliveryCommercialNumber(d) || d.order_id || ''}`.trim();
const orderHref = (d: Delivery) => `/entregas/details?id=${encodeURIComponent(d.id)}`;
const CHANNELS: [RegExp, string, string][] = [[/\bifood\b/, 'ifood', 'iFood'], [/\b99\s*(food)?\b/, 'food99', '99Food'], [/\bkeeta\b/, 'keeta', 'Keeta'], [/\b(loja|whatsapp|site)\b/, 'loja', 'Loja']];

function shiftDay(key: string, days: number) {
  const date = new Date(`${key}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + days); return date.toISOString().slice(0, 10);
}

function openRoutesAnswer(data: LigeiroAnswerData): LigeiroAnswer {
  const open = data.routes.filter(route => route.status === 'aberta' && !isSyntheticOperationalRoute(route));
  const out = open.filter(route => routeStartedAt(route)).length;
  return {
    title: 'Rotas abertas',
    headline: open.length ? `${plural(open.length, 'rota aberta', 'rotas abertas')}: ${open.length - out} em montagem e ${out} na rua, contando todos os dias.` : 'Nenhuma rota aberta agora.',
    rows: open.slice(0, 6).map(route => ({ id: route.id, title: route.name,
      detail: `${route.motoboy_name || 'Sem motoboy'} · ${routeStartedAt(route) ? 'na rua' : 'em montagem'} · ${plural(data.deliveries.filter(d => d.route_id === route.id && !d.completed && !isCancelledSiteDelivery(d)).length, 'pedido a entregar', 'pedidos a entregar')}`,
      href: `/rotas/details?id=${encodeURIComponent(route.id)}` })),
    href: '/rotas', action: 'Ver rotas',
  };
}

function returnsAnswer(data: LigeiroAnswerData): LigeiroAnswer {
  const pending = data.deliveries.filter(needsRedeliveryDecision);
  return {
    title: 'Retornos e novas tentativas',
    headline: pending.length ? `${plural(pending.length, 'pedido voltou à loja e espera', 'pedidos voltaram à loja e esperam')} uma decisão.` : 'Nenhum retorno pendente.',
    rows: pending.slice(0, 6).map(d => ({ id: d.id, title: orderLabel(d), detail: d.address_string || 'Endereço não informado', href: '/entregas/retornos' })),
    href: '/entregas/retornos', action: 'Abrir retornos',
  };
}

function receivableAnswer(data: LigeiroAnswerData): LigeiroAnswer {
  const routes = new Map(data.routes.map(route => [route.id, route]));
  const pending = data.deliveries.filter(d => orderOperationalDate(d, routes) === data.dateKey && !isCancelledSiteDelivery(d) && !excludedFromReports(d) && outstandingCents(d) > 0);
  const total = pending.reduce((sum, d) => sum + outstandingCents(d), 0) / 100;
  return {
    title: 'Falta receber no dia',
    headline: pending.length ? `${money(total)} em ${plural(pending.length, 'pedido', 'pedidos')}.` : 'Nada a receber nos pedidos deste dia.',
    rows: pending.slice(0, 6).map(d => ({ id: d.id, title: orderLabel(d), detail: `${money(outstandingCents(d) / 100)} · ${d.completed ? 'entregue, a conferir' : 'a cobrar na entrega'}`, href: orderHref(d) })),
    href: `/entregas?date=${data.dateKey}&payment=pending`, action: 'Ver pagamentos',
  };
}

function attentionAnswer(data: LigeiroAnswerData): LigeiroAnswer {
  const items = data.attention ?? [];
  return {
    title: 'Precisa de atenção',
    headline: items.length ? `${plural(items.length, 'ponto pede', 'pontos pedem')} ação agora.` : 'Nada pedindo ação agora.',
    rows: items.slice(0, 6).map(({ signal, href }) => ({ id: signal.id, title: signal.title, detail: signal.message, href })),
    href: `/entregas?date=${data.dateKey}&status=pendentes`, action: 'Ver pendentes',
  };
}

function channelAnswer(data: LigeiroAnswerData, channel: string, label: string): LigeiroAnswer {
  const routes = new Map(data.routes.map(route => [route.id, route]));
  // A resposta abre o Relatório: conta o mesmo universo que ele.
  const customers = new Map((data.customers ?? []).map(customer => [customer.id, customer]));
  const count = (from: string, to: string) => data.deliveries.filter(d => {
    if ((d.origin || '') !== channel || isCancelledSiteDelivery(d) || !countsInReports(d, customers.get(d.customer_id))) return false;
    const day = orderOperationalDate(d, routes); return day >= from && day <= to;
  });
  const current = count(shiftDay(data.dateKey, -6), data.dateKey);
  const previous = count(shiftDay(data.dateKey, -13), shiftDay(data.dateKey, -7));
  const change = current.length - previous.length;
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = shiftDay(data.dateKey, index - 6), before = shiftDay(day, -7);
    return { day, now: count(day, day).length, then: count(before, before).length };
  }).filter(item => item.now < item.then).sort((a, b) => (b.then - b.now) - (a.then - a.now)).slice(0, 3);
  return {
    title: `${label}: últimos 7 dias`,
    headline: `${plural(current.length, 'pedido', 'pedidos')}, contra ${previous.length} nos 7 dias anteriores (${change > 0 ? '+' : ''}${change}).` +
      (change < 0 ? ' Os registros mostram onde caiu, não o motivo.' : ' Não houve queda neste período.'),
    rows: change < 0 ? days.map(item => ({ id: item.day, title: new Date(`${item.day}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: 'UTC' }),
      detail: `${item.now} agora · ${item.then} na semana anterior`, href: `/entregas?date=${item.day}` })) : [],
    href: '/relatorios?periodo=7d', action: 'Abrir relatório',
  };
}

function supplierAnswer(data: LigeiroAnswerData): LigeiroAnswer {
  const names = new Map((data.suppliers ?? []).map(supplier => [supplier.id, supplier.name]));
  const history = new Map<string, { supplier: string; product: string; price: number; previous?: number; supplyId: string }>();
  const ordered = [...(data.supplies ?? [])].filter(s => s.status === 'recebido' || s.status === 'conferido')
    .sort((a, b) => String(a.occurred_at ?? '').localeCompare(String(b.occurred_at ?? '')));
  for (const supply of ordered) {
    const supplier = names.get(supply.supplier_id || '') || supply.supplier?.trim();
    if (!supplier) continue;
    for (const item of supply.items) {
      const price = Number(item.purchase_unit_price ?? item.unit_price);
      if (!(price > 0)) continue;
      const unit = item.purchase_unit_price ? item.purchase_unit || item.unit : item.unit;
      const key = `${supplier}|${item.stock_product_id || normalizeOperationSearch(item.name)}|${item.presentation_id || ''}|${unit}`;
      const before = history.get(key);
      history.set(key, { supplier, product: item.name, price, previous: before?.price, supplyId: supply.id });
    }
  }
  const raised = [...history.values()].filter(row => row.previous !== undefined && row.price > row.previous + 0.004)
    .sort((a, b) => b.price / b.previous! - a.price / a.previous!);
  return {
    title: 'Aumento de preço por fornecedor',
    headline: raised.length ? `${raised[0].supplier} teve o maior aumento: ${raised[0].product}.` : 'Nenhum aumento entre as duas últimas compras comparáveis.',
    rows: raised.slice(0, 6).map(row => ({ id: `${row.supplier}:${row.product}`, title: `${row.product} · ${row.supplier}`,
      detail: `${money(row.previous!)} → ${money(row.price)} (+${Math.round((row.price / row.previous! - 1) * 100)}%)`, href: `/abastecimentos/detalhes?id=${encodeURIComponent(row.supplyId)}` })),
    href: '/estoque/precos', action: 'Ver preços',
  };
}

/** Só responde quando a frase é uma pergunta reconhecida; busca por nome ou número segue normal. */
export function ligeiroAnswer(input: string, data: LigeiroAnswerData): LigeiroAnswer | null {
  const q = normalizeOperationSearch(input);
  if (!q) return null;
  const channel = CHANNELS.find(([pattern]) => pattern.test(q));
  if (channel && /\b(cai|caiu|caindo|queda|menos|diminui\w*)\b/.test(q)) return channelAnswer(data, channel[1], channel[2]);
  if (/\bfornecedor\w*\b/.test(q) && /\b(aument\w*|subiu|subiram|mais caro|encarec\w*)\b/.test(q)) return supplierAnswer(data);
  if (/\b(retorno\w*|retentativa\w*|nova tentativa|voltou|voltaram)\b/.test(q)) return returnsAnswer(data);
  if (/\brotas?\b/.test(q) && /\b(aberta\w*|na rua|montagem|montando|andamento|quais|quantas)\b/.test(q)) return openRoutesAnswer(data);
  if (/\b(falta receber|a receber|para receber|falta cobrar|a cobrar)\b/.test(q)) return receivableAnswer(data);
  if (/\b(atencao|urgente\w*|problema\w*)\b/.test(q)) return attentionAnswer(data);
  return null;
}
