/**
 * R299 P4 — Situação operacional exibida nos relatórios.
 * Puro e sem leituras remotas. Conclusão NÃO confirma pagamento.
 */
import type { Delivery } from '@/types';

export type ReportOrderStatus = 'Pendente' | 'Concluído' | 'Cancelado' | 'Encerrado';

export function reportOrderStatus(
  order: Pick<Delivery, 'source_system' | 'site_order_status' | 'completed' | 'order_cancellation' | 'operational_dismissed_at'>,
): ReportOrderStatus {
  const siteStatus = String(order.site_order_status || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (order.order_cancellation) return 'Cancelado';
  if (order.source_system === 'dfl_site' &&
      ['cancelado', 'cancelada', 'cancelled', 'canceled'].includes(siteStatus)) return 'Cancelado';
  if (order.completed === true) return 'Concluído';
  // Retirado da operação sem conclusão: não está pendente (o cartão "em aberto" também não conta).
  return order.operational_dismissed_at ? 'Encerrado' : 'Pendente';
}
