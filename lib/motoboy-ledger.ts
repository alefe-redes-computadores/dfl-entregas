import type {
  Delivery,
  Motoboy,
  MotoboyPaymentRule,
  OperationalExpense,
  Route,
  StockSupply,
} from '@/types';
import { activeRouteDeliveries } from '@/lib/route-closure-eligibility';
import {
  getMotoboyRoutes,
  operationalDateKey,
  routeOperationalDate,
} from '@/lib/motoboy-analytics';
import {settlementReceiptDate} from '@/lib/motoboy-settlement-authority';

export function describePaymentRule(
  rule?: MotoboyPaymentRule,
): string {
  if (!rule) return 'Pagamento ainda não configurado';

  const money = (value: number) =>
    value.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    });

  if (rule.type === 'fixed') {
    return `${money(rule.fixed_amount || 0)} por diária`;
  }

  if (rule.type === 'per_delivery') {
    return `${money(rule.delivery_fee || 0)} por entrega concluída`;
  }

  return `${money(rule.fixed_amount || 0)} até ${rule.threshold || 0} ${(rule.threshold || 0)===1?'entrega':'entregas'} · + ${money(rule.extra_fee || 0)} por entrega adicional`;
}

/*
 * Compatibilidade financeira de legado.
 *
 * Regra atual:
 *   source_kind === 'motoboy_settlement'
 *
 * Registros antigos podem ter sido gravados antes desse marcador.
 * Não reescrevemos o Firestore e não consideramos qualquer despesa
 * vinculada ao motoboy como pagamento.
 *
 * Só aceitamos como acerto legado quando há evidência explícita:
 * - source_id canônico motoboy:<id>:<data>; ou
 * - lançamento do tipo motoboy com descrição/observação de
 *   diária, acerto ou pagamento do entregador.
 */
const LEGACY_SETTLEMENT_TEXT =
  /\b(?:di[aá]ria|acerto|pagamento\s+(?:de|do|ao)\s+(?:motoboy|entregador)|pagamento\s+motoboy)\b/i;

export function isMotoboySettlementExpense(
  expense: OperationalExpense,
  motoboyId: string,
): boolean {
  if (expense.motoboy_id !== motoboyId) return false;

  if (expense.source_kind === 'motoboy_settlement') {
    return true;
  }

  if (
    expense.source_id?.startsWith(`motoboy:${motoboyId}:`)
  ) {
    return true;
  }

  if (expense.type !== 'motoboy') {
    return false;
  }

  const evidence = [
    expense.description,
    expense.observation,
  ]
    .filter(Boolean)
    .join(' ');

  return LEGACY_SETTLEMENT_TEXT.test(evidence);
}

export function buildMotoboyLedger(input: {
  motoboy: Motoboy;
  routes: Route[];
  deliveries: Delivery[];
  expenses: OperationalExpense[];
  stockSupplies?: StockSupply[];
}) {
  const linkedRoutes = getMotoboyRoutes(input.motoboy, input.routes);
  const routeIds = new Set(linkedRoutes.map((route) => route.id));
  const routesById = new Map(linkedRoutes.map((route) => [route.id, route] as const));
  const linkedDeliveries = input.deliveries.filter((delivery) =>
    routeIds.has(delivery.route_id),
  );

  const settlementExpenses = input.expenses
    .filter((expense) =>
      isMotoboySettlementExpense(
        expense,
        input.motoboy.id,
      ),
    )
    .sort(
      (a, b) =>
        settlementReceiptDate(b).localeCompare(settlementReceiptDate(a)) ||
        new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime(),
    );

  const latestSettlement = settlementExpenses[0];
  const carriedBalance = latestSettlement?.settlement_carry_forward === true
    ? {
        amount:
          latestSettlement.settlement_direction === 'store_credit'
            ? Number(latestSettlement.settlement_store_credit || 0)
            : latestSettlement.settlement_direction === 'motoboy_credit'
              ? Number(latestSettlement.settlement_motoboy_credit || 0)
              : 0,
        direction: latestSettlement.settlement_direction || 'settled',
        source: latestSettlement,
      }
    : null;

  const otherExpenses = input.expenses
    .filter(
      (expense) =>
        expense.motoboy_id === input.motoboy.id &&
        !isMotoboySettlementExpense(
          expense,
          input.motoboy.id,
        ),
    )
    .sort(
      (a, b) =>
        new Date(b.occurred_at).getTime() -
        new Date(a.occurred_at).getTime(),
    );

  const settlementsByDay = new Map<string, OperationalExpense>();
  settlementExpenses.forEach((expense) => {
    const key = settlementReceiptDate(expense);
    if (!key) return;
    if (!settlementsByDay.has(key)) settlementsByDay.set(key, expense);
  });

  const otherExpenseByDay = new Map<string, number>();
  otherExpenses.forEach((expense) => {
    const key = operationalDateKey(expense.occurred_at);
    otherExpenseByDay.set(
      key,
      (otherExpenseByDay.get(key) || 0) + expense.amount,
    );
  });

  const days = new Map<
    string,
    {
      key: string;
      routes: Route[];
      deliveries: Delivery[];
      settlement?: OperationalExpense;
      otherExpenses: number;
      collections: StockSupply[];
    }
  >();

  linkedRoutes.forEach((route) => {
    const value = routeOperationalDate(route);
    if (!value) return;

    const key = operationalDateKey(value);
    const current = days.get(key) || {
      key,
      routes: [],
      deliveries: [],
      collections: [],
      settlement: settlementsByDay.get(key),
      otherExpenses: otherExpenseByDay.get(key) || 0,
    };

    current.routes.push(route);
    days.set(key, current);
  });

  linkedDeliveries.forEach((delivery) => {
    const route = routesById.get(delivery.route_id);
    const value = route ? routeOperationalDate(route) : undefined;
    if (!value) return;

    const key = operationalDateKey(value);
    const current = days.get(key);
    if (!current) return;

    current.deliveries.push(delivery);
  });

  settlementExpenses.forEach((expense) => {
    const key = settlementReceiptDate(expense);
    if (!key||days.has(key)) return;

    days.set(key, {
      key,
      routes: [],
      deliveries: [],
      collections: [],
      settlement: expense,
      otherExpenses: otherExpenseByDay.get(key) || 0,
    });
  });

  const distinctCollections=new Map((input.stockSupplies||[]).filter(s=>s.freight_kind==='motoboy'&&s.freight_motoboy_id===input.motoboy.id).map(s=>[s.id,s]));
  for(const supply of distinctCollections.values()){
    const key=supply.freight_operational_date||(Number.isFinite(Date.parse(supply.occurred_at))?operationalDateKey(supply.occurred_at):'');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(key))continue;
    const current=days.get(key)||{key,routes:[],deliveries:[],collections:[],settlement:settlementsByDay.get(key),otherExpenses:otherExpenseByDay.get(key)||0};
    current.collections.push(supply);days.set(key,current);
  }
  const sortedDays = [...days.values()].sort((a, b) =>
    b.key.localeCompare(a.key),
  );

  return {
    linkedRoutes,
    linkedDeliveries,
    completedDeliveries: activeRouteDeliveries(linkedDeliveries).filter(
      (delivery) => delivery.completed,
    ),
    receivedCollections:[...distinctCollections.values()].filter(s=>s.status==='recebido'||s.status==='conferido'),
    settlementExpenses,
    otherExpenses,
    days: sortedDays,
    lastSettlement: latestSettlement,
    carriedBalance: carriedBalance?.amount ? carriedBalance : null,
  };
}
