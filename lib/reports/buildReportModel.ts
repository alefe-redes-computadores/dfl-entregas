import { canonicalPersonLabels } from '@/lib/operation/text-identity';
import { deliveryFeeSummary } from '@/lib/operation/delivery-fee';
import type { Customer, Delivery, Route, StockSupply, Motoboy } from '@/types';
import { neighborhoodForReport, preferredNeighborhoodLabels } from '@/lib/operation/neighborhood-intelligence';
import { SUPPLY_STATUS_LABELS, supplyTotal } from '@/lib/stock-supply';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
import { isInternalOperationalCustomer, isInternalOperationalRoute } from '@/lib/operational-exclusions';
import { orderOperationalDate } from '@/lib/operation/contextual-orders';
import { excludedFromReports } from '@/lib/operation/report-eligibility';
import { countsInReports } from './eligibility';
import { reportOrderStatus } from './report-order-status';
import { isPlatformManagedPayment, deliveryCustomerCharge, deliveryEconomicValue, deliveryIfoodSubsidy, platformPaymentLabel } from '@/lib/delivery-finance';
import {
  deliveryOperationalTimestamp,
  trustedRouteDurationMinutes,
} from '@/lib/analytics/operational-records';
import {
  compareDateKeys,
  dateFromKey,
  enumerateDateKeys,
  formatReportDate,
  firstValidTimestamp,
  saoPauloDateKey,
  saoPauloHour,
  shiftDateKey,
  todayKey,
  weekdayIndexFromKey,
} from './time';
import type {
  DataQualityIssue,
  DailyBucket,
  ReportBucket,
  ReportDelivery,
  ReportModel,
  ReportPeriod,
  ReportPeriodKey,
  RouteTimingRow,
} from './types';

const PERIOD_DAYS: Partial<Record<ReportPeriodKey, number>> = {
  today: 1,
  '7d': 7,
  '14d': 14,
  '30d': 30,
};

const PERIOD_LABELS: Record<ReportPeriodKey, string> = {
  today: 'Hoje',
  yesterday: 'Ontem',
  month: 'Este mês',
  lastMonth: 'Mês anterior',
  custom: 'Período escolhido',
  '7d': 'Últimos 7 dias',
  '14d': 'Últimos 14 dias',
  '30d': 'Últimos 30 dias',
  all: 'Todo período',
};

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function money(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function normalizeOrigin(delivery: Delivery): ReportDelivery['originLabel'] {
  if (delivery.source_system === 'dfl_site') return 'Site';
  const raw = (delivery as Delivery & { origin?: string }).origin;
  if (raw === 'ifood') return 'iFood';
  if (raw === 'food99') return '99Food';
  if (raw === 'keeta') return 'Keeta';
  if (raw === 'loja') return delivery.manual_commercial_channel==='whatsapp'?'WhatsApp':'Loja';
  return 'Origem não registrada';
}

function normalizePayment(delivery: Delivery): string {
  if(isPlatformManagedPayment(delivery))return platformPaymentLabel(delivery);
  const raw = (delivery as Delivery & { payment_method?: string }).payment_method;
  const map: Record<string, string> = {
    dinheiro: 'Dinheiro',
    pix: 'Pix',
    cartao: 'Cartão',
    cartao_credito: 'Cartão de crédito',
    cartao_debito: 'Cartão de débito',
  };
  return raw ? (map[raw] ?? raw) : 'Não informado';
}

export function normalizeLogisticsProvider(delivery: Delivery): string {
  const mode = delivery.fulfillment_mode || 'delivery';
  if (mode === 'external_delivery') {
    if (delivery.logistics_provider === 'food99' || delivery.origin === 'food99') return '99Food';
    if (delivery.logistics_provider === 'keeta' || delivery.origin === 'keeta') return 'Keeta';
    if (delivery.logistics_provider === 'ifood' || delivery.origin === 'ifood') return 'iFood';
    return 'Plataforma externa';
  }
  if (mode === 'pickup') return 'Retirada pelo cliente';
  if (mode === 'counter') return 'Balcão / presencial';
  return 'DFL Entregas';
}

function normalizeNeighborhood(customer: Customer | null): string | null {
  // Alias seguros consolidados apenas em analise; o cadastro permanece original.
  return neighborhoodForReport(customer?.neighborhood);
}

const brDay = (key: string) => key.split('-').reverse().slice(0, 2).join('/');

/** Recortes de calendário (DS04); a janela anterior tem a mesma duração, para a comparação ser justa. */
function calendarRange(key: ReportPeriodKey, today: string, custom?: { startKey: string; endKey: string }) {
  const firstOfMonth = (day: string) => `${day.slice(0, 8)}01`;
  if (key === 'yesterday') {
    const day = shiftDateKey(today, -1), before = shiftDateKey(today, -2);
    return { startKey: day, endKey: day, previousStartKey: before, previousEndKey: before };
  }
  if (key === 'month') {
    const startKey = firstOfMonth(today);
    const lastPrevious = shiftDateKey(startKey, -1), previousStartKey = firstOfMonth(lastPrevious);
    const sameDay = `${lastPrevious.slice(0, 8)}${today.slice(8)}`;
    return { startKey, endKey: today, previousStartKey, previousEndKey: sameDay < lastPrevious ? sameDay : lastPrevious };
  }
  if (key === 'lastMonth') {
    const endKey = shiftDateKey(firstOfMonth(today), -1), startKey = firstOfMonth(endKey);
    const previousEndKey = shiftDateKey(startKey, -1);
    return { startKey, endKey, previousStartKey: firstOfMonth(previousEndKey), previousEndKey };
  }
  if (key === 'custom' && custom?.startKey && custom.endKey) {
    const [startKey, endKey] = [custom.startKey, custom.endKey].sort();
    let previousStartKey = shiftDateKey(startKey, -1);
    const previousEndKey = previousStartKey;
    for (let day = startKey; day < endKey; day = shiftDateKey(day, 1)) previousStartKey = shiftDateKey(previousStartKey, -1);
    return { startKey, endKey, previousStartKey, previousEndKey };
  }
  return null;
}

function buildPeriod(
  key: ReportPeriodKey,
  normalized: ReportDelivery[],
  custom?: { startKey: string; endKey: string },
): ReportPeriod {
  const endKey = todayKey();
  const days = PERIOD_DAYS[key];

  const range = calendarRange(key, endKey, custom);
  if (range) {
    return {
      key,
      label: key === 'custom' ? `${brDay(range.startKey)} a ${brDay(range.endKey)}` : PERIOD_LABELS[key],
      start: dateFromKey(range.startKey),
      end: dateFromKey(range.endKey),
      previousStart: dateFromKey(range.previousStartKey),
      previousEnd: dateFromKey(range.previousEndKey),
    };
  }

  if (days) {
    const startKey = shiftDateKey(endKey, -(days - 1));
    const previousEndKey = shiftDateKey(startKey, -1);
    const previousStartKey = shiftDateKey(previousEndKey, -(days - 1));

    return {
      key,
      label: PERIOD_LABELS[key],
      start: dateFromKey(startKey),
      end: dateFromKey(endKey),
      previousStart: dateFromKey(previousStartKey),
      previousEnd: dateFromKey(previousEndKey),
    };
  }

  // O período completo precisa só da data mais antiga, não ordenar todo
  // o histórico. Preserva a inclusão dos registros sem data no relatório.
  let firstDateKey: string | null = null;
  for (const item of normalized) {
    const key = item.reportDateKey;
    if (key && (!firstDateKey || compareDateKeys(key, firstDateKey) < 0)) {
      firstDateKey = key;
    }
  }

  return {
    key,
    label: PERIOD_LABELS[key],
    start: firstDateKey ? dateFromKey(firstDateKey) : null,
    end: dateFromKey(endKey),
    previousStart: null,
    previousEnd: null,
  };
}

function inPeriod(item: ReportDelivery, startKey: string | null, endKey: string): boolean {
  if (!item.reportDateKey) return false;
  if (!startKey) return true;
  return (
    compareDateKeys(item.reportDateKey, startKey) >= 0 &&
    compareDateKeys(item.reportDateKey, endKey) <= 0
  );
}

function variation(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

function aggregate(
  deliveries: ReportDelivery[],
  getKey: (delivery: ReportDelivery) => string | null,
  getLabel?: (key: string) => string,
): ReportBucket[] {
  const map = new Map<string, { count: number; revenue: number }>();

  deliveries.forEach((delivery) => {
    const key = getKey(delivery);
    if (!key) return;

    const current = map.get(key) ?? { count: 0, revenue: 0 };
    map.set(key, {
      count: current.count + 1,
      revenue: current.revenue + deliveryEconomicValue(delivery),
    });
  });

  return Array.from(map.entries()).map(([key, value]) => ({
    key,
    label: getLabel ? getLabel(key) : key,
    count: value.count,
    revenue: Number(value.revenue.toFixed(2)),
  }));
}

function buildDaily(
  deliveries: ReportDelivery[],
  period: ReportPeriod,
): DailyBucket[] {
  const valid = deliveries.filter(
    (delivery): delivery is ReportDelivery & { reportDateKey: string } =>
      Boolean(delivery.reportDateKey),
  );

  let dateKeys: string[] = [];

  if (period.start) {
    dateKeys = enumerateDateKeys(
      saoPauloDateKey(period.start),
      saoPauloDateKey(period.end),
    );
  } else {
    dateKeys = Array.from(
      new Set(valid.map((delivery) => delivery.reportDateKey)),
    ).sort(compareDateKeys);
  }

  const byDate = new Map<string, { count: number; revenue: number }>();
  valid.forEach((delivery) => {
    const current = byDate.get(delivery.reportDateKey) ?? {
      count: 0,
      revenue: 0,
    };
    byDate.set(delivery.reportDateKey, {
      count: current.count + 1,
      revenue: current.revenue + deliveryEconomicValue(delivery),
    });
  });

  return dateKeys.map((dateKey) => {
    const current = byDate.get(dateKey) ?? { count: 0, revenue: 0 };
    const date = dateFromKey(dateKey);
    return {
      key: dateKey,
      dateKey,
      label: formatReportDate(date),
      count: current.count,
      revenue: Number(current.revenue.toFixed(2)),
    };
  });
}

function buildWeekdays(
  deliveries: ReportDelivery[],
  period: ReportPeriod,
): ReportBucket[] {
  const counts = Array.from({ length: 7 }, () => ({
    count: 0,
    revenue: 0,
    occurrences: 0,
  }));

  deliveries.forEach((delivery) => {
    if (!delivery.reportDateKey) return;
    const index = weekdayIndexFromKey(delivery.reportDateKey);
    counts[index].count += 1;
    counts[index].revenue += deliveryEconomicValue(delivery);
  });

  let dateKeys: string[];
  if (period.start) {
    dateKeys = enumerateDateKeys(
      saoPauloDateKey(period.start),
      saoPauloDateKey(period.end),
    );
  } else {
    dateKeys = Array.from(
      new Set(
        deliveries
          .map((delivery) => delivery.reportDateKey)
          .filter((value): value is string => Boolean(value)),
      ),
    );
  }

  dateKeys.forEach((dateKey) => {
    counts[weekdayIndexFromKey(dateKey)].occurrences += 1;
  });

  return counts.map((item, index) => ({
    key: String(index),
    label: WEEKDAY_LABELS[index],
    count: item.count,
    revenue: Number(item.revenue.toFixed(2)),
    average:
      item.occurrences > 0
        ? Number((item.count / item.occurrences).toFixed(2))
        : 0,
    sampleSize: item.occurrences,
  }));
}

function buildRouteTimings(
  routes: Route[],
  deliveries: ReportDelivery[],
): { trusted: RouteTimingRow[]; suspicious: number } {
  // Um índice único evita varrer TODAS as entregas para cada rota fechada.
  // Contamos inclusive IDs repetidos da coleção, exatamente como o filtro
  // histórico (não deduplicar pedidos nem inventar entregas concluídas).
  const deliveryCountByRoute = new Map<string, number>();
  for (const delivery of deliveries) {
    if (!delivery.route_id) continue;
    deliveryCountByRoute.set(
      delivery.route_id,
      (deliveryCountByRoute.get(delivery.route_id) ?? 0) + 1,
    );
  }
  const trusted: RouteTimingRow[] = [];
  let suspicious = 0;

  routes.forEach((route) => {
    if (!deliveryCountByRoute.has(route.id)) return;
    if (route.status !== 'fechada') return;

    const durationMinutes =
      trustedRouteDurationMinutes(route);

    if (durationMinutes == null) {
      suspicious += 1;
      return;
    }

    trusted.push({
      routeId: route.id,
      routeName: route.name || route.id,
      motoboyName: route.motoboy_name || 'Não atribuído',
      durationMinutes: Number(durationMinutes.toFixed(1)),
      deliveryCount: deliveryCountByRoute.get(route.id) ?? 0,
    });
  });

  return { trusted, suspicious };
}

function supplyTimestamp(supply: StockSupply): Date | null {
  return firstValidTimestamp(supply.occurred_at, supply.created_at);
}

function supplyInPeriod(
  supply: StockSupply,
  start: Date | null,
  end: Date,
): boolean {
  const timestamp = supplyTimestamp(supply);
  if (!timestamp) return false;
  if (!start) return true;

  const key = saoPauloDateKey(timestamp);
  return (
    compareDateKeys(key, saoPauloDateKey(start)) >= 0 &&
    compareDateKeys(key, saoPauloDateKey(end)) <= 0
  );
}

function buildSupplyDaily(
  supplies: StockSupply[],
  period: ReportPeriod,
): DailyBucket[] {
  const valid = supplies
    .map((supply) => ({ supply, timestamp: supplyTimestamp(supply) }))
    .filter(
      (item): item is { supply: StockSupply; timestamp: Date } =>
        Boolean(item.timestamp),
    );

  let dateKeys: string[] = [];

  if (period.key !== 'all' && period.start) {
    dateKeys = enumerateDateKeys(
      saoPauloDateKey(period.start),
      saoPauloDateKey(period.end),
    );
  } else {
    dateKeys = Array.from(
      new Set(valid.map((item) => saoPauloDateKey(item.timestamp))),
    ).sort(compareDateKeys);
  }

  const byDate = new Map<string, { count: number; revenue: number }>();

  valid.forEach(({ supply, timestamp }) => {
    const key = saoPauloDateKey(timestamp);
    const current = byDate.get(key) ?? { count: 0, revenue: 0 };
    byDate.set(key, {
      count: current.count + 1,
      revenue: current.revenue + supplyTotal(supply),
    });
  });

  return dateKeys.map((dateKey) => {
    const current = byDate.get(dateKey) ?? { count: 0, revenue: 0 };

    return {
      key: dateKey,
      dateKey,
      label: formatReportDate(dateFromKey(dateKey)),
      count: current.count,
      revenue: Number(current.revenue.toFixed(2)),
    };
  });
}

function buildStockReport(
  supplies: StockSupply[],
  period: ReportPeriod,
  ownerUid?: string,
): ReportModel['stock'] {
  const current =
    period.key === 'all'
      ? supplies
      : supplies.filter((item) =>
          supplyInPeriod(item, period.start, period.end),
        );

  const previous =
    period.previousStart && period.previousEnd
      ? supplies.filter((item) =>
          supplyInPeriod(item, period.previousStart, period.previousEnd as Date),
        )
      : [];

  const totalAmount = current.reduce(
    (sum, item) => sum + supplyTotal(item),
    0,
  );
  const previousAmount = previous.reduce(
    (sum, item) => sum + supplyTotal(item),
    0,
  );
  const itemCount = current.reduce((sum, item) => sum + item.items.length, 0);
  const statusMap = new Map<string, { count: number; revenue: number }>();
  current.forEach((item) => {
    const key = item.status;
    const bucket = statusMap.get(key) ?? { count: 0, revenue: 0 };
    statusMap.set(key, {
      count: bucket.count + 1,
      revenue: bucket.revenue + supplyTotal(item),
    });
  });

  const purchaserMap = new Map<string, { count: number; revenue: number }>();
  const purchaserLabel = canonicalPersonLabels(current.map(item => ({ id: item.purchaser_id, name: item.purchaser_name })));
  current.forEach((item) => {
    if (ownerUid && item.purchaser_id === ownerUid) return; // Exclude only verified owner from buyer ranking.
    const key = purchaserLabel(item.purchaser_id, item.purchaser_name) || 'Comprador não informado';
    const bucket = purchaserMap.get(key) ?? { count: 0, revenue: 0 };
    purchaserMap.set(key, {
      count: bucket.count + 1,
      revenue: bucket.revenue + supplyTotal(item),
    });
  });

  return {
    current,
    previous,
    metrics: {
      totalAmount: Number(totalAmount.toFixed(2)),
      itemCount,
      averageSupply:
        current.length > 0
          ? Number((totalAmount / current.length).toFixed(2))
          : 0,
      count: current.length,
      spendVariation:
        period.key === 'all' ? null : variation(totalAmount, previousAmount),
      supplierCoverageCount: current.filter((item) => Boolean(item.supplier?.trim())).length,
      purchaserCoverageCount: current.filter((item) => Boolean(item.purchaser_name)).length,
      checkedCount: current.filter((item) => item.status === 'conferido').length,
    },
    dailySpend: buildSupplyDaily(current, period),
    byStatus: Array.from(statusMap.entries())
      .map(([key, bucket]) => ({
        key,
        label: SUPPLY_STATUS_LABELS[key as keyof typeof SUPPLY_STATUS_LABELS] || key,
        count: bucket.count,
        revenue: Number(bucket.revenue.toFixed(2)),
      }))
      .sort((a, b) => b.revenue - a.revenue),
    byPurchaser: Array.from(purchaserMap.entries())
      .map(([key, bucket]) => ({
        key,
        label: key,
        count: bucket.count,
        revenue: Number(bucket.revenue.toFixed(2)),
      }))
      .sort((a, b) => b.revenue - a.revenue),
  };
}

function buildQuality(
  deliveries: ReportDelivery[],
  suspiciousRoutes: number,
  undatedCount?: number,
): DataQualityIssue[] {
  const missingDate = undatedCount ?? deliveries.filter((delivery) => !delivery.reportDate).length;
  const missingOrigin = deliveries.filter(
    (delivery) => delivery.originLabel === 'Origem não registrada',
  ).length;
  const missingPayment = deliveries.filter(
    (delivery) => delivery.paymentLabel === 'Não informado',
  ).length;
  const missingNeighborhood = deliveries.filter(
    (delivery) => !delivery.neighborhood,
  ).length;
  const missingRoute = deliveries.filter((delivery) => isDeliveryFulfillment(delivery) && !delivery.route && reportOrderStatus(delivery) !== 'Cancelado').length;

  return [
    {
      key: 'missing-date',
      label: 'Pedidos sem data de criação',
      count: missingDate,
      description:
        'Não entram em métricas temporais. Continuam preservados no banco; nenhuma data é inventada.',
    },
    {
      key: 'missing-origin',
      label: 'Pedidos sem origem anotada',
      count: missingOrigin,
      description:
        'Não são convertidos silenciosamente para iFood ou Loja.',
    },
    {
      key: 'missing-payment',
      label: 'Pedidos sem forma de pagamento',
      count: missingPayment,
      description: 'Ficam visíveis como não informados no relatório financeiro.',
    },
    {
      key: 'missing-neighborhood',
      label: 'Bairros que não estão no cadastro',
      count: missingNeighborhood,
      description:
        'O relatório não tenta descobrir o bairro usando o último hífen do endereço.',
    },
    {
      key: 'missing-route',
      label: 'Entregas fora de rota',
      count: missingRoute,
      description:
        'Conta em volume e financeiro quando os demais dados são válidos, mas não em análises de rota.',
    },
    {
      key: 'suspicious-route-time',
      label: 'Rotas com horário que não fecha',
      count: suspiciousRoutes,
      description:
        'Continua contando em volume e faturamento, mas não entra em duração ou eficiência temporal.',
    },
  ];
}

export function buildReportModel(input: {
  deliveries: Delivery[];
  routes: Route[];
  customers: Customer[];
  motoboys?: Motoboy[];
  ownerUid?: string;
  stockSupplies: StockSupply[];
  periodKey: ReportPeriodKey;
  customRange?: { startKey: string; endKey: string };
}): ReportModel {
  const routeMap = new Map(input.routes.map((route) => [route.id, route]));
  const customerMap = new Map(
    input.customers.map((customer) => [customer.id, customer]),
  );

  const mapped: ReportDelivery[] = input.deliveries
    .map((delivery) => {
      const reportDate = deliveryOperationalTimestamp(delivery);
      const customer = customerMap.get(delivery.customer_id) ?? null;
      const route = routeMap.get(delivery.route_id) ?? null;

      return {
        ...delivery,
        reportDate,
        // Mesmo dia operacional da tela Pedidos (a rota manda na data do pedido roteirizado),
        // para os dois números fecharem no mesmo período.
        reportDateKey: orderOperationalDate(delivery, routeMap) || null,
        reportHour: reportDate ? saoPauloHour(reportDate) : null,
        route,
        customer,
        neighborhood: normalizeNeighborhood(customer),
        originLabel: normalizeOrigin(delivery),
        paymentLabel: normalizePayment(delivery),
      };
    });
  const normalized: ReportDelivery[] = mapped.filter((delivery) => countsInReports(delivery, delivery.customer));

  // Grafias equivalentes do mesmo bairro formam uma só barra.
  const territory = preferredNeighborhoodLabels(normalized.map(delivery => delivery.neighborhood));
  for (const delivery of normalized) delivery.neighborhood = territory(delivery.neighborhood);
  // Mesma pessoa escrita de formas diferentes (ou renomeada) é uma só barra, filtro e detalhe.
  const motoboyLabel = canonicalPersonLabels(input.routes.map(route => ({ id: route.motoboy_id, name: route.motoboy_name })));
  for (const delivery of normalized) {
    if (delivery.route?.motoboy_name?.trim()) delivery.route = { ...delivery.route, motoboy_name: motoboyLabel(delivery.route.motoboy_id, delivery.route.motoboy_name) };
  }
  const period = buildPeriod(input.periodKey, normalized, input.customRange);
  const undatedCount = normalized.filter((delivery) => !delivery.reportDate).length;

  // Itens sem data não são incluídos em filtros temporais. Em "Todo período",
  // eles continuam nas métricas não temporais para que não desapareçam.
  // São Paulo é calculado uma vez por janela, não duas vezes por entrega.
  const periodStartKey = period.start ? saoPauloDateKey(period.start) : null;
  const periodEndKey = saoPauloDateKey(period.end);
  const previousStartKey = period.previousStart ? saoPauloDateKey(period.previousStart) : null;
  const previousEndKey = period.previousEnd ? saoPauloDateKey(period.previousEnd) : null;
  const current =
    input.periodKey === 'all'
      ? normalized
      : normalized.filter((delivery) =>
          inPeriod(delivery, periodStartKey, periodEndKey),
        );

  const previous =
    previousStartKey && previousEndKey
      ? normalized.filter((delivery) =>
          inPeriod(delivery, previousStartKey, previousEndKey),
        )
      : [];

  // Pedido cancelado no Site não é venda nem entrega: fica só no recorte de situação (statuses),
  // igual ao acerto do motoboy (activeRouteDeliveries/isCancelledSiteDelivery).
  const notCancelled = (delivery: ReportDelivery) => reportOrderStatus(delivery) !== 'Cancelado';
  const sales = current.filter(notCancelled);
  const previousSales = previous.filter(notCancelled);
  // totalRevenue preserva o nome do contrato de ReportModel por
  // compatibilidade, mas representa VALOR ECONÔMICO DOS PEDIDOS.
  const currentRevenue = sales.reduce(
    (sum, delivery) => sum + deliveryEconomicValue(delivery),
    0,
  );
  const previousRevenue = previousSales.reduce(
    (sum, delivery) => sum + deliveryEconomicValue(delivery),
    0,
  );
  const currentCustomerCharge = sales.reduce(
    (sum, delivery) => sum + deliveryCustomerCharge(delivery),
    0,
  );
  const currentIfoodSubsidy = sales.reduce(
    (sum, delivery) => sum + deliveryIfoodSubsidy(delivery),
    0,
  );

  const daily = buildDaily(
    sales.filter((delivery) => Boolean(delivery.reportDate)),
    period,
  );

  const payments = aggregate(sales, (delivery) => delivery.paymentLabel).sort(
    (a, b) => b.count - a.count,
  );
  const origins = aggregate(sales, (delivery) => delivery.originLabel).sort(
    (a, b) => b.count - a.count,
  );
  const statuses = aggregate(current, (delivery) => reportOrderStatus(delivery)).sort((a,b) => b.count - a.count);
  const logisticsProviders = aggregate(sales, normalizeLogisticsProvider).sort(
    (a, b) => b.count - a.count,
  );
  const hours = aggregate(
    sales,
    (delivery) =>
      delivery.reportHour == null ? null : String(delivery.reportHour),
    (key) => `${String(Number(key)).padStart(2, '0')}h`,
  ).sort((a, b) => Number(a.key) - Number(b.key));

  const weekdays = buildWeekdays(sales, period);

  // Universo logístico DFL: separado de vendas comerciais e de rotas internas.
  const dflLogisticsCurrent = sales.filter((delivery) => isDeliveryFulfillment(delivery) && (!delivery.route || !isInternalOperationalRoute(delivery.route, input.motoboys || [])));
  const dflLogisticsPrevious = previousSales.filter((delivery) => isDeliveryFulfillment(delivery) && (!delivery.route || !isInternalOperationalRoute(delivery.route, input.motoboys || [])));

  // O conjunto `normalized` já remove perfis internos antes de qualquer
  // agregação. Estes aliases deixam explícito que os recortes abaixo usam
  // exatamente a mesma população limpa das métricas gerais/financeiras.
  const customerOperationalCurrent = sales.filter(
    (delivery) =>
      !excludedFromReports(delivery, delivery.customer) &&
      delivery.exclude_customer_metrics !== true &&
      !isInternalOperationalCustomer(delivery.customer),
  );
  const motoboyOperationalCurrent = dflLogisticsCurrent;

  const neighborhoods = aggregate(
    customerOperationalCurrent,
    (delivery) => delivery.neighborhood,
  ).sort((a, b) => b.count - a.count);

  const motoboys = aggregate(
    motoboyOperationalCurrent,
    (delivery) => delivery.route?.motoboy_name?.trim() || 'Não atribuído',
  ).sort((a, b) => b.count - a.count);

  const operationalRoutes = input.routes.filter(
    (route) => !isInternalOperationalRoute(route, input.motoboys || []),
  );
  const routeTiming = buildRouteTimings(operationalRoutes, motoboyOperationalCurrent);
  const stock = buildStockReport(input.stockSupplies, period, input.ownerUid);
  const firstEligibleOrder = new Map<string, string>();
  normalized.forEach((delivery) => {
    if (!delivery.customer_id || delivery.exclude_customer_metrics || !delivery.reportDateKey || isInternalOperationalCustomer(delivery.customer)) return;
    const previousKey = firstEligibleOrder.get(delivery.customer_id);
    if (!previousKey || compareDateKeys(delivery.reportDateKey, previousKey) < 0) firstEligibleOrder.set(delivery.customer_id, delivery.reportDateKey);
  });
  const currentCustomerIds = new Set(customerOperationalCurrent.map((delivery) => delivery.customer_id).filter(Boolean));
  const newCustomerCount = Array.from(currentCustomerIds).filter((customerId) => {
    const key = firstEligibleOrder.get(customerId);
    if (!key) return false;
    if (!period.start) return true;
    return compareDateKeys(key, saoPauloDateKey(period.start)) >= 0 && compareDateKeys(key, saoPauloDateKey(period.end)) <= 0;
  }).length;

  const partition = (rows: ReportDelivery[]) => {
    const counts = { completed: 0, open: 0, closedWithoutCompletion: 0 };
    for (const row of rows) {
      const status = reportOrderStatus(row);
      if (status === "Concluído") counts.completed++;
      else if (status === "Pendente") counts.open++;
      else if (status === "Encerrado") counts.closedWithoutCompletion++;
    }
    return counts;
  };
  const logistics = partition(dflLogisticsCurrent);
  const commercial = partition(sales);

  return {
    period,
    deliveries: current,
    commercialDeliveries: sales,
    customerDeliveries: customerOperationalCurrent,
    logisticsDeliveries: motoboyOperationalCurrent,
    previousDeliveries: previous,
    metrics: {
      // Entrega significa logística executada pela DFL. Pedidos entregues pela
      // plataforma continuam em receita/origem/clientes, mas não inflam motoboy.
      totalDeliveries: dflLogisticsCurrent.length,
      scope: {
        orders: sales.length,
        ownDelivery: dflLogisticsCurrent.length,
        otherDelivery: sales.length - dflLogisticsCurrent.length,
        cancelled: current.length - sales.length,
        outside: mapped.filter((delivery) => !countsInReports(delivery, delivery.customer) && notCancelled(delivery) &&
          (input.periodKey === 'all' || inPeriod(delivery, periodStartKey, periodEndKey))).length,
      },
      completedDeliveries: logistics.completed,
      openDeliveries: logistics.open,
      closedWithoutCompletionDeliveries: logistics.closedWithoutCompletion,
      openOrders: commercial.open,
      orderPartition: commercial,
      totalRevenue: Number(currentRevenue.toFixed(2)),
      totalCustomerCharge: Number(currentCustomerCharge.toFixed(2)),
      totalIfoodSubsidy: Number(currentIfoodSubsidy.toFixed(2)),
      // Taxa de entrega informada: parte do valor dos pedidos, nunca somada a ele.
      deliveryFees: deliveryFeeSummary(sales),
      // Taxa de nova tentativa efetivamente recebida: fica fora do valor dos pedidos.
      totalRedeliveryFees: sales.reduce((sum, delivery) =>
        sum + (delivery.redelivery_fee_receipts || []).reduce((cents, receipt) => cents + receipt.amount_cents, 0), 0) / 100,
      // Reembolso registrado ao encerrar um retorno: informado à parte, sem cancelar a venda (D04).
      totalRefunds: current.reduce((sum, delivery) => sum + (delivery.redelivery_closure?.refund?.amount_cents || 0), 0) / 100,
      // Contagem e valor das duas janelas, sobre a mesma população do total.
      sales: {
        current: { count: sales.length, revenue: Number(currentRevenue.toFixed(2)) },
        previous: { count: previousSales.length, revenue: Number(previousRevenue.toFixed(2)) },
      },
      averageTicket:
        sales.length > 0
          ? Number((currentRevenue / sales.length).toFixed(2))
          : 0,
      deliveryVariation:
        period.key === 'all'
          ? null
          : variation(dflLogisticsCurrent.length, dflLogisticsPrevious.length),
      deliveryOrigins: {
        current: dflLogisticsCurrent.map((delivery) => ({ origin: delivery.origin })),
        previous: dflLogisticsPrevious.map((delivery) => ({ origin: delivery.origin })),
      },
      revenueVariation:
        period.key === 'all'
          ? null
          : variation(currentRevenue, previousRevenue),
      validDateCount: current.filter((delivery) => delivery.reportDate).length,
      // Janela de período já descarta pedidos sem data: a contagem vem da população limpa inteira.
      ignoredDateCount: undatedCount,
      newCustomerCount,
    },
    dailyVolume: daily,
    dailyRevenue: daily,
    payments,
    origins,
    logisticsProviders,
    statuses,
    hours,
    weekdays,
    neighborhoods,
    motoboys,
    routeTimings: routeTiming.trusted,
    stock,
    quality: buildQuality(customerOperationalCurrent, routeTiming.suspicious, undatedCount),
  };
}
