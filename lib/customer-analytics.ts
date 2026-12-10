// lib/customer-analytics.ts
import type { Customer, Delivery } from '@/types';
import { deliveryCustomerCharge } from '@/lib/delivery-finance';
import { deliveryDate } from '@/lib/operational-time';
import { verifiedInternalCustomer, isOwnerCustomerForAnalytics } from '@/lib/internal-owner-identity';
import { customerPhones, customerAddresses } from '@/lib/customer-contact-book';

export interface CustomerStats {
  deliveries: Delivery[];
  orderCount: number;
  completedCount: number;
  pendingCount: number;
  totalValue: number;
  averageTicket: number;
  lastOrderAt?: string;
}

export const normalizeCustomerName = (value?: string) => (value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLocaleLowerCase('pt-BR');

/** Unified, conservative owner rule: never infer from a matching first name. */
export function isOperationalCustomer(customer: Customer): boolean {
  return verifiedInternalCustomer(customer) || isOwnerCustomerForAnalytics(customer);
}

export const getDeliveryCreatedAt = (delivery: Delivery) => deliveryDate(delivery) || undefined;

export function deliveryBelongsToCustomer(delivery: Delivery, customer: Customer, universe: readonly Customer[] = [customer]): boolean {
  if (delivery.customer_id) return delivery.customer_id === customer.id;
  // Legacy rows without an ID require concordant name, phone and address.
  const matchingName = normalizeCustomerName(delivery.customer_name) === normalizeCustomerName(customer.name);
  if (customer.merged_into || !matchingName || !delivery.phone || !delivery.address_string) return false;
  const candidates=universe.filter(c=>!c.merged_into&&normalizeCustomerName(c.name)===normalizeCustomerName(delivery.customer_name));
  if(candidates.length!==1||candidates[0].id!==customer.id)return false;
  const phone = String(delivery.phone).replace(/\D/g, '');
  const address = String(delivery.address_string).toLocaleLowerCase('pt-BR').trim();
  return phone.length>=10&&address.length>=10&&customerPhones(customer).some(item=>item.number.replace(/\D/g,'')===phone) &&
    customerAddresses(customer).some(item=>item.address.toLocaleLowerCase('pt-BR').trim()===address);
}

/** Same projection for the card, details and metric drill-down. Callers with
 * access to the registry must supply it so legacy homonyms stay unassigned. */
export function getCustomerStats(customer: Customer, deliveries: Delivery[], universe: Customer[] = [customer]): CustomerStats {
  return buildCustomerStatsIndex(universe,deliveries).get(customer.id) || {
    deliveries:[],orderCount:0,completedCount:0,pendingCount:0,totalValue:0,averageTicket:0,
  };
}

/**
 * Projeção local para a tela Clientes: uma passagem pelos pedidos e uma
 * ordenação por cliente, sem N buscas completas no histórico a cada render.
 * ID explícito tem prioridade; sem ID exige nome único, telefone e endereço.
 * Aliases não são candidatos a novos vínculos, nem pedidos de teste a métricas.
 * Não grava nada e não consulta Firestore.
 */
export function buildCustomerStatsIndex(customers: Customer[], deliveries: Delivery[]): Map<string, CustomerStats> {
  const byName = new Map<string, string[]>();
  const customerById = new Map(customers.map(item=>[item.id,item]));
  const linked = new Map<string, Delivery[]>();
  const knownIds = new Set(customers.map(customer => customer.id));

  for (const customer of customers) {
    linked.set(customer.id, []);
    if(customer.merged_into)continue;
    const key = normalizeCustomerName(customer.name);
    if (!key) continue;
    const bucket = byName.get(key) || [];
    bucket.push(customer.id);
    byName.set(key, bucket);
  }

  const seen=new Set<string>();
  for (const delivery of deliveries) {
    if(!delivery.id||seen.has(delivery.id))continue;
    if (delivery.exclude_customer_metrics === true || delivery.developer_test === true || delivery.exclude_from_reports === true || delivery.owner_order_context === 'owner_test' || delivery.owner_order_context === 'owner_provisional' || customerById.get(delivery.customer_id)?.exclude_from_analytics === true || (delivery.customer_id && isOperationalCustomer(customerById.get(delivery.customer_id)!))) continue;
    seen.add(delivery.id);
    if (delivery.customer_id) {
      if (knownIds.has(delivery.customer_id)&&!customerById.get(delivery.customer_id)?.merged_into) linked.get(delivery.customer_id)?.push(delivery);
      continue;
    }
    const name = normalizeCustomerName(delivery.customer_name);
    if (!name) continue;
    const candidateIds=byName.get(name)||[];
    if (candidateIds.length !== 1) continue; // Homonyms remain unassigned.
    const candidate=customerById.get(candidateIds[0]);
    if (!candidate || isOperationalCustomer(candidate)||candidate.exclude_from_analytics===true) continue;
    const phone=String(delivery.phone||'').replace(/\D/g,'');
    const address=String(delivery.address_string||'').toLocaleLowerCase('pt-BR').trim();
    const verifiedPhone=phone.length>=10&&customerPhones(candidate).some(item=>item.number.replace(/\D/g,'')===phone);
    const verifiedAddress=address.length>=10&&customerAddresses(candidate).some(item=>item.address.toLocaleLowerCase('pt-BR').trim()===address);
    if (verifiedPhone && verifiedAddress) linked.get(candidate.id)?.push(delivery);
  }

  const stats = new Map<string, CustomerStats>();
  for (const customer of customers) {
    const orders = isOperationalCustomer(customer)||customer.merged_into||customer.exclude_from_analytics===true ? [] : (linked.get(customer.id) || []);
    orders.sort((a, b) => new Date(getDeliveryCreatedAt(b) || 0).getTime() - new Date(getDeliveryCreatedAt(a) || 0).getTime());
    let completedCount = 0;
    let totalValue = 0;
    for (const order of orders) {
      if (order.completed) completedCount += 1;
      totalValue += deliveryCustomerCharge(order);
    }
    stats.set(customer.id, {
      deliveries: orders,
      orderCount: orders.length,
      completedCount,
      pendingCount: orders.length - completedCount,
      totalValue,
      averageTicket: orders.length ? totalValue / orders.length : 0,
      lastOrderAt: orders[0] ? getDeliveryCreatedAt(orders[0]) : undefined,
    });
  }
  return stats;
}
