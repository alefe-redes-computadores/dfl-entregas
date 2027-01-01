/** Quem entra nos Relatórios: uma só regra para o Relatório e para o aviso do Início. Só leitura. */
import type { Customer, Delivery } from '@/types';
import { excludedFromReports } from '@/lib/operation/report-eligibility';
import { isInternalOperationalCustomer } from '@/lib/operational-exclusions';

export function countsInReports(delivery: Delivery, customer?: Customer | null): boolean {
  return delivery.developer_test !== true &&
    !excludedFromReports(delivery, customer) && // exclusão de indicadores, não do ledger
    delivery.owner_order_context !== 'owner_test' &&
    // O cadastro pessoal do proprietário não infla volume nem faturamento; provisório e retirada na loja podem ser vendas reais.
    (!isInternalOperationalCustomer(customer) ||
      delivery.owner_order_context === 'owner_provisional' ||
      delivery.owner_order_context === 'store_pickup');
}
