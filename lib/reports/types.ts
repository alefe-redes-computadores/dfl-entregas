import type { Customer, Delivery, Route, StockSupply } from '@/types';

export interface ReportScope { orders: number; ownDelivery: number; otherDelivery: number; cancelled: number; outside: number }

export type ReportPeriodKey = 'today' | 'yesterday' | '7d' | '14d' | '30d' | 'month' | 'lastMonth' | 'custom' | 'all';

export type ReportDelivery = Delivery & {
  reportDate: Date | null;
  reportDateKey: string | null;
  reportHour: number | null;
  route: Route | null;
  customer: Customer | null;
  neighborhood: string | null;
  originLabel: 'iFood' | '99Food' | 'Keeta' | 'Site' | 'Loja' | 'WhatsApp' | 'Origem não registrada';
  paymentLabel: string;
};

export interface ReportPeriod {
  key: ReportPeriodKey;
  label: string;
  start: Date | null;
  end: Date;
  previousStart: Date | null;
  previousEnd: Date | null;
}

export interface ReportBucket {
  key: string;
  label: string;
  count: number;
  revenue: number;
  average?: number;
  sampleSize?: number;
}

export interface DailyBucket extends ReportBucket {
  dateKey: string;
}

export interface RouteTimingRow {
  routeId: string;
  routeName: string;
  motoboyName: string;
  durationMinutes: number;
  deliveryCount: number;
}

export interface DataQualityIssue {
  key:
    | 'missing-date'
    | 'missing-origin'
    | 'missing-payment'
    | 'missing-neighborhood'
    | 'missing-route'
    | 'suspicious-route-time';
  label: string;
  count: number;
  description: string;
}


export interface StockSupplyReportModel {
  current: StockSupply[];
  previous: StockSupply[];
  metrics: {
    totalAmount: number;
    itemCount: number;
    averageSupply: number;
    count: number;
    spendVariation: number | null;
    supplierCoverageCount: number;
    purchaserCoverageCount: number;
    checkedCount: number;
  };
  dailySpend: DailyBucket[];
  byStatus: ReportBucket[];
  byPurchaser: ReportBucket[];
}

export interface ReportModel {
  period: ReportPeriod;
  deliveries: ReportDelivery[];
  /** Populações exatas das agregações, usadas também pelos detalhes. */
  commercialDeliveries: ReportDelivery[];
  customerDeliveries: ReportDelivery[];
  logisticsDeliveries: ReportDelivery[];
  previousDeliveries: ReportDelivery[];
  metrics: {
    totalDeliveries: number;
    scope: ReportScope;
    completedDeliveries: number;
    openDeliveries: number;
    closedWithoutCompletionDeliveries: number;
    /** Universo comercial, excluindo cancelamentos. */
    openOrders: number;
    orderPartition: { completed: number; open: number; closedWithoutCompletion: number };
    totalRevenue: number;
    totalCustomerCharge: number;
    totalIfoodSubsidy: number;
    totalRedeliveryFees?: number;
    deliveryFees?: import('@/lib/operation/delivery-fee').FeeSummary;
    totalRefunds?: number;
    sales: { current: { count: number; revenue: number }; previous: { count: number; revenue: number } };
    averageTicket: number;
    deliveryVariation: number | null;
    /** Origem de cada entrega DFL nos dois períodos, na mesma população do indicador. */
    deliveryOrigins: { current: { origin?: string }[]; previous: { origin?: string }[] };
    revenueVariation: number | null;
    validDateCount: number;
    ignoredDateCount: number;
    newCustomerCount: number;
  };
  dailyVolume: DailyBucket[];
  dailyRevenue: DailyBucket[];
  payments: ReportBucket[];
  origins: ReportBucket[];
  logisticsProviders: ReportBucket[];
  statuses: ReportBucket[];
  hours: ReportBucket[];
  weekdays: ReportBucket[];
  neighborhoods: ReportBucket[];
  motoboys: ReportBucket[];
  routeTimings: RouteTimingRow[];
  stock: StockSupplyReportModel;
  quality: DataQualityIssue[];
}

export type DrilldownKind =
  | 'daily'
  | 'payment'
  | 'origin'
  | 'logistics'
  | 'status'
  | 'hour'
  | 'weekday'
  | 'neighborhood'
  | 'motoboy'
  | 'route'
  | 'quality';

export interface DrilldownSelection {
  kind: DrilldownKind;
  key?: string;
  title: string;
  subtitle?: string;
}
