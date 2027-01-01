import type { Customer } from '@/types';
import { customerAddresses, customerPhones } from '@/lib/customer-contact-book';
import { customerNameSimilarity, knownByName, normalizeCustomerName, sameCustomerIdentityAddress } from '@/lib/customer-identity';
import { explicitBrazilPhone } from '@/lib/phone';

/** Reconhecimento ANTES de criar cadastro. Só sugere: quem vincula é o dono. */
export interface CustomerRecognition {
  customer: Customer;
  samePhone: boolean;
  sameAddress: boolean;
  nameDiffers: boolean;
}

const sharedLine = /(proxy|mascarad|virtual|intermedi|central|tempor.r|compartilh)/i;
const phonesOf = (customer: Customer) => new Set(customerPhones(customer)
  .filter(item => !sharedLine.test(item.label || ''))
  .map(item => explicitBrazilPhone(item.number)).filter(Boolean));

export function recognizeCustomers(
  customers: readonly Customer[],
  input: { name?: string; phone?: string; address?: string },
): CustomerRecognition[] {
  if (!normalizeCustomerName(input.name)) return [];
  const phone = explicitBrazilPhone(input.phone);
  const address = String(input.address || '').trim();
  if (!phone && !address) return [];
  const found = customers.flatMap((customer): CustomerRecognition[] => {
    if (customer.merged_into || customer.internal_owner_verified || customer.exclude_from_analytics || customer.exclude_from_rankings) return [];
    const phones = phonesOf(customer);
    const samePhone = Boolean(phone) && phones.has(phone);
    const sameAddress = Boolean(address) && customerAddresses(customer).some(item => sameCustomerIdentityAddress(item.address, address));
    if (!samePhone && !sameAddress) return [];
    // Sem o mesmo telefone, o endereço só vale com nome parecido e sem telefone conflitante.
    const known = knownByName(customer, input.name);
    if (!samePhone && ((phone && phones.size > 0) || !(known || customerNameSimilarity(customer.name, input.name) >= 0.5))) return [];
    return [{ customer, samePhone, sameAddress, nameDiffers: normalizeCustomerName(customer.name) !== normalizeCustomerName(input.name) }];
  });
  const weight = (row: CustomerRecognition) => (row.samePhone ? 4 : 0) + (row.sameAddress ? 2 : 0) + (row.nameDiffers ? 0 : 1);
  return found.sort((a, b) => weight(b) - weight(a) || (b.customer.orderCount || 0) - (a.customer.orderCount || 0) || a.customer.id.localeCompare(b.customer.id));
}
