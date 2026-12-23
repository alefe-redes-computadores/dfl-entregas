import type { Delivery } from '@/types';
import { addressWithComplement, canonicalizeOperationalAddress } from '@/lib/operational-address';

export type DeliveryChannel = 'ifood' | 'food99' | 'keeta' | 'site' | 'store' | 'whatsapp' | 'unknown';
export function deliveryChannel(delivery: Pick<Delivery, 'origin' | 'source_system' | 'manual_commercial_channel'>): DeliveryChannel {
  if (delivery.source_system === 'dfl_site') return 'site';
  if (delivery.origin === 'food99') return 'food99';
  if (delivery.origin === 'keeta') return 'keeta';
  if (delivery.origin === 'ifood') return 'ifood';
  if (delivery.origin === 'loja') return delivery.manual_commercial_channel==='whatsapp'?'whatsapp':'store';
  // O legado sem origem comercial comprovada não deve receber marca por suposição.
  return 'unknown';
}
export function deliveryOrderNumber(delivery: Pick<Delivery, 'source_system' | 'external_order_id' | 'order_id' | 'ifood_id'> & { id?: string }) {
  const externalId = delivery.external_order_id?.trim() || '';
  if (delivery.source_system === 'dfl_site' && externalId) {
    // O DFL Site usa os 8 últimos caracteres como referência comercial
    // em WhatsApp, histórico e diagnóstico. O UUID completo fica interno.
    return externalId.slice(-8).toUpperCase();
  }
  return delivery.order_id?.trim() || delivery.ifood_id?.trim() || (externalId ? externalId.slice(-8).toUpperCase() : '') || (delivery.id?.trim() || '').slice(-8).toUpperCase();
}
/** DE08: número comercial do canal. Nunca usa ID técnico nem o identificador interno. */
export function deliveryCommercialNumber(delivery: Pick<Delivery, 'source_system' | 'external_order_id' | 'order_id'>): string {
  if (delivery.source_system === 'dfl_site' && delivery.external_order_id?.trim()) return delivery.external_order_id.trim().slice(-8).toUpperCase();
  return delivery.order_id?.trim() || '';
}
export function deliveryReferenceLabel(delivery: Pick<Delivery, 'source_system' | 'origin' | 'order_id' | 'ifood_id' | 'external_order_id'> & { id?: string }): string {
  const value = deliveryOrderNumber(delivery);
  if (!value) return 'Pedido sem referência comercial';
  if (delivery.source_system === 'dfl_site') return `Pedido do Site #${value}`;
  if (!delivery.order_id?.trim() && !delivery.ifood_id?.trim() && !delivery.external_order_id?.trim() && delivery.id?.trim()) return `Registro DFL #${value}`;
  if (!delivery.order_id?.trim() && delivery.ifood_id?.trim()) return `ID iFood ${value}`;
  return `Pedido #${value}`;
}
export function deliveryChannelLabel(delivery: Pick<Delivery, 'origin' | 'source_system' | 'manual_commercial_channel'>) { const channel = deliveryChannel(delivery); return channel === 'site' ? 'Pedido do Site' : channel === 'ifood' ? 'Pedido iFood' : channel === 'food99' ? 'Pedido 99Food' : channel === 'keeta' ? 'Pedido Keeta' : channel === 'whatsapp' ? 'Pedido WhatsApp' : channel === 'store' ? 'Pedido da loja' : 'Origem não informada'; }
export function formatBrazilianPhone(value?: string) { let digits = String(value || '').replace(/\D/g, ''); if (digits.startsWith('55') && digits.length > 11) digits = digits.slice(2); if (digits.length === 11) return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`; if (digits.length === 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`; return value?.trim() || ''; }
export function operationalAddressLabel(value?: string, neighborhood?: string) {
  const shown = canonicalizeOperationalAddress(value, neighborhood).address;
  return shown ? addressWithComplement(shown, value) : String(value || '').trim();
}
export function operationalMapsUrl(delivery: Pick<Delivery, 'maps_link' | 'address_string'>) { if (delivery.maps_link?.trim()) return delivery.maps_link.trim(); const clean = canonicalizeOperationalAddress(delivery.address_string).address || delivery.address_string; const query = /patos de minas/i.test(clean) ? clean : `${clean}, Patos de Minas - MG`; return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`; }
export function siteStatusLabel(value?: string) { const normalized = String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); if (!normalized) return 'Recebido'; if (normalized.includes('cancel')) return 'Cancelado'; if (normalized.includes('final') || normalized.includes('conclu')) return 'Finalizado no Site'; if (normalized.includes('entrega') || normalized.includes('saiu')) return 'Saiu para entrega'; if (normalized.includes('pronto')) return 'Pedido pronto'; if (normalized.includes('prepar')) return 'Em preparo'; if (normalized.includes('aceit') || normalized.includes('confirm')) return 'Aceito pela loja'; if (normalized.includes('pend')) return 'Aguardando confirmação'; return value!.trim(); }

/** Não exibe identificador técnico de marketplace como nome de pessoa.
 * A correção é exclusivamente visual; o registro e os vínculos não mudam. */
export function deliveryCustomerDisplayName(delivery:Pick<Delivery,'id'|'customer_name'|'customer_id'|'order_id'|'ifood_id'|'external_order_id'|'origin'|'source_system'>, linkedName?:string):string {
  const identifiers=[delivery.id,delivery.customer_id,delivery.order_id,delivery.ifood_id,delivery.external_order_id].filter(Boolean).map(value=>String(value).trim().toLowerCase());
  for(const name of [linkedName,delivery.customer_name]){
    const candidate=String(name||'').trim();
    if(candidate&&!identifiers.includes(candidate.toLowerCase())&&!/^p0d\d{6,}$/i.test(candidate))return candidate;
  }
  const channel=deliveryChannel(delivery);
  return channel==='ifood'?'Cliente iFood':channel==='food99'?'Cliente 99Food':channel==='keeta'?'Cliente Keeta':channel==='site'?'Cliente do Site':'Cliente não informado';
}
export function externalPlatformDeliveryLabel(delivery:Pick<Delivery,'origin'>):string {
  return delivery.origin==='ifood'?'Entrega iFood':delivery.origin==='food99'?'Entrega 99Food':delivery.origin==='keeta'?'Entrega Keeta':'Entrega pela plataforma';
}
