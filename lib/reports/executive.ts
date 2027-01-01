import { allocateWholePercentages } from './percentage-allocation';
import type { Delivery } from '@/types';
import type { ReportModel } from './types';
import type { ReportLine } from './text-report-pdf';
import { teamPerformance, weekHourHeatmap } from './analytics';
import { reportOrderStatus } from './report-order-status';
import { deliveryEconomicValue, isPlatformManagedPayment } from '@/lib/delivery-finance';

/** RI02/RI05: relatório executivo do Ligeiro — só fatos do período; o que falta é declarado, nunca vira zero. */
export type ExecutiveRow = { label: string; value: string; ratio?: number };
export type ExecutiveSection = { title: string; rows: ExecutiveRow[] };
export type ExecutiveFinding = { fact: string; action?: string };
export type ExecutiveReport = { periodLabel: string; headline: string; metrics?: ReadonlyArray<{ label: string; value: string; note?: string }>; findings: ExecutiveFinding[]; sections: ExecutiveSection[]; limitations: string[] };

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const percent = (part: number, total: number) => (total ? `${Math.round((part / total) * 100)}%` : '');

export function buildExecutiveReport(input: {
  model: ReportModel; periodLabel: string; money: (value: number) => string;
  /** Explicações já comprovadas pelo Ligeiro (origens, faturamento, taxas). */
  causes?: (string | null | undefined)[];
}): ExecutiveReport {
  const { model, money } = input;
  const sales = model.deliveries.filter(item => reportOrderStatus(item) !== 'Cancelado');
  const share = (count: number) => (sales.length ? count / sales.length : 0);
  const findings: ExecutiveFinding[] = [];
  const limitations: string[] = [];
  const sections: ExecutiveSection[] = [];

  const variation = model.metrics.revenueVariation;
  const headline = !sales.length ? 'Nenhum pedido neste período.'
    : `${plural(sales.length, 'pedido', 'pedidos')} somando ${money(model.metrics.totalRevenue)}${variation == null ? '' : variation === 0 ? ', estável em relação ao período anterior' : `, ${Math.abs(Math.round(variation))}% ${variation > 0 ? 'acima' : 'abaixo'} do período anterior`}.`;
  if (variation == null) limitations.push('Não há um período anterior parecido para comparar.');
  for (const cause of input.causes || []) if (cause) findings.push({ fact: cause });

  if (sales.length) {
    const logisticsPct = allocateWholePercentages(model.logisticsProviders.map(item => ({ key: item.label, value: item.count })));
    sections.push({ title: 'Logística', rows: model.logisticsProviders.map(item => ({ label: item.label, value: `${item.count} · ${logisticsPct.get(item.label) ?? 0}%`, ratio: share(item.count) })) });

    const receipts = { platform: [] as Delivery[], store: [] as Delivery[], pending: [] as Delivery[], later: [] as Delivery[] };
    for (const item of sales) receipts[isPlatformManagedPayment(item) ? 'platform' : item.is_paid === true ? 'store' : item.deferred_payment ? 'later' : 'pending'].push(item);
    sections.push({ title: 'Recebimentos', rows: ([['Recebido pela loja', receipts.store], ['Pago à plataforma', receipts.platform], ['Falta receber', receipts.pending], ['Combinado para receber depois', receipts.later]] as const)
      .filter(([, list]) => list.length).map(([label, list]) => ({ label, value: `${money(list.reduce((sum, item) => sum + deliveryEconomicValue(item), 0))} · ${list.length}`, ratio: share(list.length) })) });
    if (receipts.pending.length) findings.push({ fact: `Falta registrar o recebimento de ${plural(receipts.pending.length, 'pedido', 'pedidos')} deste período.`, action: 'Confira as cobranças em Pedidos.' });
    if (receipts.platform.length) limitations.push('O que foi pago à plataforma ainda pode não ter sido repassado à loja.');
  }

  const fees = model.metrics.deliveryFees;
  if (fees?.orders) {
    sections.push({ title: 'Taxas de entrega', rows: [
      { label: 'Total informado', value: fees.known ? money(fees.total) : 'Não informado' },
      { label: 'Pedidos com taxa informada', value: `${fees.known} de ${fees.orders}`, ratio: fees.known / fees.orders },
    ] });
    if (fees.known < fees.orders) limitations.push(`O total de taxas está incompleto: ${plural(fees.orders - fees.known, 'pedido está sem a taxa anotada', 'pedidos estão sem a taxa anotada')}.`);
  }

  const attempted = sales.filter(item => item.delivery_attempts?.length);
  if (attempted.length) {
    const recovered = attempted.filter(item => item.completed === true).length;
    sections.push({ title: 'Retentativas', rows: [
      { label: 'Pedidos com tentativa sem sucesso', value: String(attempted.length) },
      { label: 'Recuperados', value: `${recovered} · ${percent(recovered, attempted.length)}`, ratio: recovered / attempted.length },
      ...(model.metrics.totalRedeliveryFees ? [{ label: 'Taxas de nova entrega recebidas', value: money(model.metrics.totalRedeliveryFees) }] : []),
      ...(model.metrics.totalRefunds ? [{ label: 'Reembolsos registrados', value: money(model.metrics.totalRefunds) }] : []),
    ] });
    if (recovered < attempted.length) findings.push({ fact: `${plural(attempted.length - recovered, 'entrega com tentativa ainda não foi concluída', 'entregas com tentativa ainda não foram concluídas')}.`, action: 'Resolva em Retornos à loja.' });
  }

  const perCustomer = new Map<string, number>();
  for (const item of sales) if (item.customer_id) perCustomer.set(item.customer_id, (perCustomer.get(item.customer_id) || 0) + 1);
  if (perCustomer.size) {
    const recurring = [...perCustomer.values()].filter(count => count > 1).length;
    sections.push({ title: 'Clientes', rows: [
      { label: 'Clientes no período', value: String(perCustomer.size) },
      { label: 'Pediram mais de uma vez no período', value: `${recurring} · ${percent(recurring, perCustomer.size)}`, ratio: recurring / perCustomer.size },
      { label: 'Fizeram o primeiro pedido', value: String(model.metrics.newCustomerCount) },
    ] });
  }

  const team = teamPerformance(model.deliveries, model.routeTimings);
  if (team.length) {
    const top = Math.max(...team.map(row => row.deliveries));
    sections.push({ title: 'Equipe de entrega', rows: team.map(row => ({ label: row.name, value: `${plural(row.deliveries, 'entrega', 'entregas')}${row.averageRouteMinutes == null ? '' : ` · rota média ${row.averageRouteMinutes} min`}`, ratio: row.deliveries / top })) });
    limitations.push('As entregas e os tempos de cada motoboy não levam em conta a distância nem as condições da rota.');
  }

  const heat = weekHourHeatmap(model.deliveries);
  if (heat.peak) findings.push({ fact: `O maior movimento ficou ${heat.peak.label} (${heat.peak.count} dos ${heat.total} registrados).`, action: 'Prepare equipe e produção antes dessa faixa.' });

  for (const issue of model.quality) if (issue.count > 0) limitations.push(`${issue.label}: ${issue.count}.`);
  if (model.metrics.ignoredDateCount > 0) limitations.push(`${plural(model.metrics.ignoredDateCount, 'pedido sem data confiável ficou', 'pedidos sem data confiável ficaram')} fora do período.`);
  limitations.push('Este relatório não mede se o cliente recebeu ou leu as mensagens.');

  const metrics = sales.length ? [
    { label: 'Valor dos pedidos', value: money(model.metrics.totalRevenue), note: variation == null ? undefined : variation === 0 ? 'Estável' : `${Math.abs(Math.round(variation))}% ${variation > 0 ? 'acima' : 'abaixo'} do período anterior` },
    { label: 'Pedidos', value: String(sales.length) },
    { label: 'Valor médio', value: money(model.metrics.totalRevenue / sales.length) },
  ] : undefined;

  return { periodLabel: input.periodLabel, headline, metrics, findings, sections, limitations };
}

export function executiveReportLines(report: ExecutiveReport, generatedAt: string): ReportLine[] {
  return [
    { text: `Período: ${report.periodLabel} · gerado em ${generatedAt}`, muted: true },
    // Os quadros já dizem a frase de abertura; sem pedidos, a frase explica o vazio.
    report.metrics ? { text: '', metrics: report.metrics } : { text: report.headline, strong: true },
    ...(report.findings.length ? [{ text: 'O que o Ligeiro percebeu', heading: true }] : []),
    ...report.findings.map(item => ({ text: item.fact, detail: item.action, bullet: true })),
    ...report.sections.flatMap(section => [{ text: section.title, heading: true }, ...section.rows.map(row => ({ text: row.label, right: row.value, bar: row.ratio }))]),
    { text: 'Como ler estes números', heading: true },
    ...report.limitations.map(text => ({ text, muted: true })),
  ];
}
