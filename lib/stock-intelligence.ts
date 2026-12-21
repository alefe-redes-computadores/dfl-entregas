import { shouldSuppressStockConsumptionIntelligence } from "./stock-semantic-confidence-v24-8";
// lib/stock-intelligence.ts
import type { StockMovement, StockProduct } from '@/types';
import { isOperationalStockConsumption, stockDayKey, stockObservedDays } from '@/lib/stock-movement-authority';
// Contrato legado preservado pela autoridade compartilhada:
// movement.type !== 'saida'; if (movement.supply_id) return false

export function practicalStockQuantity(unit: StockProduct['unit'], value: number) {
  const safe = Math.max(0, Number(value) || 0);
  if (unit === 'kg' || unit === 'l') return Math.ceil((safe - Number.EPSILON) * 10) / 10;
  return Math.ceil(safe - Number.EPSILON);
}
import { purchaseSuggestion, replenishmentTarget } from '@/lib/stock';

export type StockRecommendationConfidence = 'baixa' | 'media' | 'alta';

export interface StockRecommendation {
  productId: string;
  configuredQuantity: number;
  recommendedQuantity: number;
  targetQuantity: number;
  averageDailyConsumption: number;

  // Compatibilidade: continua sendo "dias até zerar", mas fica secundário.
  coverageDays: number | null;

  // Métrica operacional principal.
  daysUntilMinimum: number | null;
  minimumReached: boolean;
  leadTimeDays: number;
  reorderDue: boolean;

  consumptionEvents: number;
  distinctConsumptionDays: number;
  observedDays: number;
  confidence: StockRecommendationConfidence;
  usesHistory: boolean;
  dataQuality: 'ok' | 'sem_consumo' | 'sem_alerta' | 'revisar_unidade';
  explanation: string;
}

const DAY = 86_400_000;
const LOOKBACK_DAYS = 30;
const SAFETY_BUFFER_DAYS = 1.5;
const DEFAULT_LEAD_TIME_DAYS = 2;

const validDate = (value?: string) => {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
};

const PACKAGE_UNITS = new Set(['pct', 'cx', 'fardo']);

function hasSemanticUnitRisk(product: StockProduct): boolean {
  /*
   * Heurística conservadora: embalagem como unidade-base NÃO é erro sozinha.
   * O risco nasce quando uma apresentação ativa declara que outra embalagem
   * contém várias unidades dessa mesma base. Ex.: caixa -> 156 pacotes.
   * Nesse cenário o cérebro para de extrapolar consumo até revisão humana.
   */
  if (!PACKAGE_UNITS.has(product.unit)) return false;

  return (product.presentations || []).some(
    (presentation) =>
      presentation.active &&
      presentation.purchase_unit !== product.unit &&
      Number.isFinite(Number(presentation.conversion_quantity)) &&
      Number(presentation.conversion_quantity) > 1,
  );
}

const consumptionMovements = (
  movements: StockMovement[],
  productId: string,
  now: Date,
) => {
  const start = now.getTime() - LOOKBACK_DAYS * DAY;

  return movements
    .filter((movement) => {
      if (movement.product_id !== productId) return false;
      if (!isOperationalStockConsumption(movement)) return false;

      const date = validDate(movement.occurred_at);
      return Boolean(
        date &&
          date.getTime() >= start &&
          date.getTime() <= now.getTime(),
      );
    })
    .sort(
      (a, b) =>
        new Date(a.occurred_at).getTime() -
        new Date(b.occurred_at).getTime(),
    );
};

const rateForWindow = (
  events: StockMovement[],
  now: Date,
  days: number,
) => {
  const start = now.getTime() - days * DAY;
  const total = events
    .filter(
      (movement) =>
        new Date(movement.occurred_at).getTime() >= start,
    )
    .reduce((sum, movement) => sum + movement.quantity, 0);

  const first = events.find(
    (movement) => new Date(movement.occurred_at).getTime() >= start,
  );
  if (!first) return 0;
  const firstDate = validDate(first.occurred_at);
  // A primeira baixa isolada não pode representar consumo diário de uma semana.
  // Pelo menos sete dias-calendário de denominador, salvo janelas menores.
  return firstDate ? total / Math.max(Math.min(days, 7), stockObservedDays(firstDate, now, days)) : 0;
};

const weightedDailyRate = (
  events: StockMovement[],
  now: Date,
) => {
  // Mais peso ao comportamento recente, sem abandonar a tendência do mês.
  const r7 = rateForWindow(events, now, 7);
  const r14 = rateForWindow(events, now, 14);
  const r30 = rateForWindow(events, now, 30);

  return r7 * 0.55 + r14 * 0.3 + r30 * 0.15;
};

export function buildStockRecommendation(
  product: StockProduct,
  movements: StockMovement[],
  now = new Date(),
): StockRecommendation {
  const configuredQuantity = purchaseSuggestion(product);
  const configuredTarget = replenishmentTarget(product);
  const events = consumptionMovements(
    movements,
    product.id,
    now,
  );

  const minimumReached =
    product.current_quantity <= product.minimum_quantity;
  const semanticUnitRisk = hasSemanticUnitRisk(product);
  const leadTimeDays = Math.max(
    0,
    Number.isFinite(product.lead_time_days)
      ? Number(product.lead_time_days)
      : DEFAULT_LEAD_TIME_DAYS,
  );

  if (semanticUnitRisk) {
    return {
      productId: product.id,
      configuredQuantity,
      recommendedQuantity: configuredQuantity,
      targetQuantity: configuredTarget,
      averageDailyConsumption: 0,
      coverageDays: null,
      daysUntilMinimum: minimumReached ? 0 : null,
      minimumReached,
      leadTimeDays,
      reorderDue: minimumReached,
      consumptionEvents: events.length,
      distinctConsumptionDays: 0,
      observedDays: 0,
      confidence: 'baixa',
      usesHistory: false,
      dataQuality: 'revisar_unidade',
      explanation:
        'Consumo aguardando revisão da unidade. O histórico foi preservado, mas a inteligência não extrapola quantidade, custo ou cobertura enquanto unidade-base e apresentação comercial estiverem semanticamente ambíguas.',
    };
  }

  if (events.length === 0) {
    return {
      productId: product.id,
      configuredQuantity,
      recommendedQuantity: configuredQuantity,
      targetQuantity: configuredTarget,
      averageDailyConsumption: 0,
      coverageDays: null,
      daysUntilMinimum: minimumReached ? 0 : null,
      minimumReached,
      leadTimeDays,
      reorderDue: minimumReached,
      consumptionEvents: 0,
      distinctConsumptionDays: 0,
      observedDays: 0,
      confidence: 'baixa',
      usesHistory: false,
      dataQuality:
        product.minimum_quantity <= 0
          ? 'sem_alerta'
          : 'sem_consumo',
      explanation:
        product.minimum_quantity <= 0
          ? 'Sem nível mínimo configurado. A reposição usa apenas a meta cadastrada.'
          : minimumReached
            ? 'O estoque já atingiu o mínimo configurado. Sem saídas operacionais suficientes para estimar ritmo.'
            : 'Ainda sem saídas operacionais suficientes; mantendo a regra configurada.',
    };
  }

  const first = validDate(events[0]?.occurred_at)!;
  const observedDays = Math.max(
    1,
    Math.min(
      LOOKBACK_DAYS,
      Math.ceil(
        (now.getTime() - first.getTime()) / DAY,
      ) + 1,
    ),
  );

  const distinctConsumptionDays = new Set(
    events.map(
      (movement) =>
        stockDayKey(validDate(movement.occurred_at)!),
    ),
  ).size;

  const averageDailyConsumption =
    weightedDailyRate(events, now);

  const confidence: StockRecommendationConfidence =
    events.length >= 10 &&
    distinctConsumptionDays >= 7 &&
    observedDays >= 21
      ? 'alta'
      : events.length >= 4 &&
          distinctConsumptionDays >= 3 &&
          observedDays >= 10
        ? 'media'
        : 'baixa';

  const usesHistory =
    confidence !== 'baixa' &&
    distinctConsumptionDays >= 4 &&
    averageDailyConsumption > 0;

  /*
   * Histórico pode elevar a meta para que, ao comprar, exista uma pequena
   * margem acima do mínimo. Nunca reduz mínimo/meta configurados.
   */
  // Crescimento progressivo: máximo de dois dias observados sobre o mínimo,
  // e a margem passa a 1,5 dia. Metas manuais nunca são regravadas.
  const historyTarget = usesHistory
    ? product.minimum_quantity +
      Math.min(averageDailyConsumption * SAFETY_BUFFER_DAYS, Math.max(1, configuredTarget * 0.5))
    : 0;

  const targetQuantity = Math.max(
    configuredTarget,
    historyTarget,
  );

  const rawRecommendedQuantity = Math.max(
    0,
    targetQuantity - product.current_quantity,
  );
  // A análise mantém precisão; a ação exibida usa uma medida humana e comprável.
  const recommendedQuantity = practicalStockQuantity(product.unit, rawRecommendedQuantity);

  const coverageDays =
    averageDailyConsumption > 0
      ? product.current_quantity /
        averageDailyConsumption
      : null;

  const daysUntilMinimum =
    averageDailyConsumption <= 0
      ? null
      : minimumReached
        ? 0
        : Math.max(
            0,
            (product.current_quantity -
              product.minimum_quantity) /
              averageDailyConsumption,
          );

  const reorderDue =
    minimumReached ||
    (daysUntilMinimum !== null &&
      daysUntilMinimum <= leadTimeDays);

  const sampleText = `${events.length} saída${
    events.length === 1 ? '' : 's'
  } operacional${
    events.length === 1 ? '' : 'is'
  } em ${distinctConsumptionDays} dia${
    distinctConsumptionDays === 1 ? '' : 's'
  }`;

  return {
    productId: product.id,
    configuredQuantity,
    recommendedQuantity,
    targetQuantity,
    averageDailyConsumption,
    coverageDays,
    daysUntilMinimum,
    minimumReached,
    leadTimeDays,
    reorderDue,
    consumptionEvents: events.length,
    distinctConsumptionDays,
    observedDays,
    confidence,
    usesHistory,
    dataQuality:
      product.minimum_quantity <= 0
        ? 'sem_alerta'
        : 'ok',
    explanation: minimumReached
      ? `${sampleText}. O saldo já está no/abaixo do mínimo; a prioridade é recompor até a meta.`
      : reorderDue
        ? `${sampleText}. O mínimo deve ser alcançado em cerca de ${daysUntilMinimum?.toLocaleString(
            'pt-BR',
            { maximumFractionDigits: 1 },
          )} ${daysUntilMinimum === 1 ? 'dia' : 'dias'}, dentro do prazo de reposição de ${leadTimeDays.toLocaleString(
            'pt-BR',
            { maximumFractionDigits: 1 },
          )} ${leadTimeDays === 1 ? 'dia' : 'dias'}. Comprar agora reduz o risco de ruptura.`
      : usesHistory
        ? `${sampleText}. Consumo ponderado recente de ${averageDailyConsumption.toLocaleString(
            'pt-BR',
            { maximumFractionDigits: 2 },
          )}/dia; a leitura prioriza quando o saldo alcança o mínimo.`
        : `${sampleText}. Amostra ainda pequena; o consumo é exibido, mas a quantidade sugerida continua protegida pela regra configurada.`,
  };
}

export function buildStockRecommendations(
  products: StockProduct[],
  movements: StockMovement[],
  now = new Date(),
) {
  // Indexacao por produto: O(movimentos + produtos), em vez de percorrer
  // todo o historico para cada produto. Mantem a ordem original dos eventos.
  const movementsByProduct = new Map<string, StockMovement[]>();
  for (const movement of movements) {
    const bucket = movementsByProduct.get(movement.product_id);
    if (bucket) bucket.push(movement);
    else movementsByProduct.set(movement.product_id, [movement]);
  }
  return products.map((product) =>
    buildStockRecommendation(product, movementsByProduct.get(product.id) || [], now),
  );
}

export function stockIntelligenceSummary(
  products: StockProduct[],
  movements: StockMovement[],
  precomputed?: StockRecommendation[],
) {
  const recommendations = precomputed ?? buildStockRecommendations(products, movements);

  return {
    recommendations,
    historyBacked: recommendations.filter(
      (item) => item.usesHistory,
    ).length,
    withoutSafetyStock: products.filter(
      (item) => item.minimum_quantity <= 0,
    ).length,
    nearMinimum: recommendations.filter(
      (item) =>
        item.daysUntilMinimum !== null &&
        item.daysUntilMinimum <= item.leadTimeDays,
    ).length,
    minimumReached: recommendations.filter(
      (item) => item.minimumReached,
    ).length,
    // Compatibilidade com consumidores antigos.
    lowCoverage: recommendations.filter(
      (item) =>
        item.coverageDays !== null &&
        item.coverageDays < 2,
    ).length,
  };
}

export const isStockSemanticIntelligenceBlocked = (productId?: string | null) => shouldSuppressStockConsumptionIntelligence(productId);
