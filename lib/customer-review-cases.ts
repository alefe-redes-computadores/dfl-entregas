/** §05: contador, lista e ações da revisão de cadastros saem daqui. Só leitura. */
import type { Customer, Delivery } from '@/types';
import { activeCustomer } from '@/lib/customer-identity-360';
import { customerDuplicateCandidates } from '@/lib/customer-duplicates';
import { customerDuplicateGroups, customerUnverifiedNameGroups } from '@/lib/customer-duplicate-groups';
import { customerAddresses, customerPhones } from '@/lib/customer-contact-book';

export type CustomerReviewCase = {
  key: string;
  /** 'identity' tem telefone em comum e pode ser unificado; 'address' ainda precisa de identificação. */
  kind: 'identity' | 'address';
  name: string;
  reason: string;
  members: { customer: Customer; orders: number; phoneEnd: string; addresses: number }[];
};

export function customerReviewCases(customers: Customer[], deliveries: Delivery[], dismissed: readonly string[] = []): CustomerReviewCase[] {
  const active = customers.filter(activeCustomer);
  const pairs = customerDuplicateCandidates(active, deliveries);
  const orders = new Map<string, number>();
  for (const delivery of deliveries) if (delivery.customer_id) orders.set(delivery.customer_id, (orders.get(delivery.customer_id) || 0) + 1);
  const hidden = new Set(dismissed);
  const member = (customer: Customer) => ({
    customer, orders: orders.get(customer.id) || 0,
    phoneEnd: (customerPhones(customer)[0]?.number || '').replace(/\D/g, '').slice(-4),
    addresses: customerAddresses(customer).length,
  });
  const oldestFirst = (list: Customer[]) => [...list].sort((a, b) => String(a.createdAt || '~').localeCompare(String(b.createdAt || '~')) || a.id.localeCompare(b.id));
  const identity: CustomerReviewCase[] = customerDuplicateGroups(pairs).map(group => ({
    key: 'identity:' + group.key, kind: 'identity', name: group.name,
    reason: group.candidates.every(item => item.score >= 99) ? 'Mesmo telefone informado, nome e endereço.' : 'Mesmo telefone informado e nomes semelhantes. Os endereços são diferentes.',
    members: oldestFirst(group.members.map(row => row.customer)).map(member),
  }));
  const address: CustomerReviewCase[] = customerUnverifiedNameGroups(active, pairs).map(group => ({
    key: 'address:' + group.members.map(customer => customer.id).sort().join('|'), kind: 'address', name: group.name,
    reason: 'Mesmo nome e endereço, sem telefone em comum.',
    members: oldestFirst(group.members).map(member),
  }));
  return [...identity, ...address].filter(item => !hidden.has(item.key));
}

/** "Revisar depois" só muda a ordem: o caso continua contado. */
export function reviewQueue(cases: CustomerReviewCase[], postponed: readonly string[]): CustomerReviewCase[] {
  const rank = (item: CustomerReviewCase) => postponed.indexOf(item.key);
  return [...cases].sort((a, b) => rank(a) - rank(b));
}

/** Decisões "são diferentes" guardadas neste aparelho: a mesma leitura para contador, tela e Início. */
export function readDismissedReviews(uid?: string | null): string[] {
  if (!uid || typeof window === 'undefined') return [];
  try { return JSON.parse(window.localStorage.getItem('dfl:duplicate-review:v1:' + uid) || '[]'); } catch { return []; }
}
