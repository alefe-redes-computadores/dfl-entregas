import { addressDetailsLine } from '@/lib/operation/address-reference';

import { resolveDestination } from '@/lib/operation/destination-authority';
import { writeClipboardText } from '@/lib/native/clipboard';
import { retryAttemptLabel } from '@/lib/delivery-attempts';
import { directDueCents, redeliveryFeeDueCents, deriveDeliveryPaymentState, hasDirectPaymentPending, isPlatformManagedPayment, platformPaymentLabel } from '@/lib/delivery-finance';
import { ROUTE_ORDER } from '@/lib/document-language';
import type { Delivery, Route, Customer } from '@/types';
import { navigationDestinationPoint, buildGoogleMapsRouteUrl, buildGoogleMapsRouteLegs, cleanAddressForMaps } from '@/lib/maps';
import { routeStartedAt } from '@/lib/operational-time';
import { firstValidTimestamp } from '@/lib/reports/time';
import { addressWithComplement, canonicalizeOperationalAddress, bestOperationalAddress,
  customerNeighborhoodForDestination, hasHouseNumber } from "@/lib/operational-address";
import { deliveryStopKey, stopNumberMap, groupDeliveriesByStop } from '@/lib/route-stops';
import { routeCashFlow } from '@/lib/route-cash-flow';
import { buildRouteChangePlan } from '@/lib/route-change-plan';
import { orderConfirmationCode } from '@/lib/operation/ifoodOrderCode';
import { deliverySplitStatus } from '@/lib/delivery-payment-split';
import { formatOperationalDriverMessage } from '@/lib/operation/driver-message-policy';
import { aggregateRouteBeverages } from '@/lib/operation/route-beverage-checklist';

/** Endereco publico unico do iFood; abrir o link nunca confirma pedido no DFL. */
const oneLine = (items: string) => items.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).join('; ');

export const IFOOD_DRIVER_CONFIRMATION_URL = 'https://confirmacao-entrega-propria.ifood.com.br/';

const formatMoney = (value: number) => value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const deliveryCharge = (delivery: Delivery) => delivery.customer_charge ?? delivery.value ?? 0;
const deliveryGroupKey = deliveryStopKey;
/** Mesma autoridade das rotas e da conferência: pedido pendente mais taxa de nova entrega aceita. */
const dueNow = (delivery: Delivery) => directDueCents(delivery) / 100;

// R119: instrucoes finais com ID por pedido, sem inferir codigo de outro pedido.
// R221: detalhes do ID e codigo ficam no pedido; o link aparece uma so vez,
// ao fim da mensagem. Rotas inteiras mantem listagem quando nao houve resumo.
/** Cada endereço vai com a sua finalidade escrita logo acima. */
const ifoodConfirmationLink = (): string[] => ['✅ *Confirmar entrega iFood*', IFOOD_DRIVER_CONFIRMATION_URL];

const ifoodPortalLines = (items: readonly Delivery[], alreadyListed = false): string[] => {
  const orders = items.filter(item => item.origin === 'ifood');
  if (!orders.length) return [];
  const lines = ['', '🔴 *CONFIRMAÇÃO IFOOD*'];
  if (!alreadyListed) {
    lines.push(orders.length > 1 ? '*Pedidos a confirmar:*' : '*Pedido a confirmar:*');
    orders.forEach((item, index) => {
      const id = (item.ifood_id || '').replace(/\D/g, '');
      const code = orderConfirmationCode(item.confirmation_code);
      const prefix = orders.length > 1 ? `${index + 1}. ` : '';
      const label = item.customer_name?.trim() || (item.order_id ? `Pedido #${item.order_id}` : 'Pedido iFood');
      lines.push(`${prefix}*${label}* · ${id.length === 8 ? `ID ${id}` : 'ID ausente — solicite à loja'}`);
      lines.push(code ? `🔑 Código: *${code}*` : '🔑 Código: pedir 4 dígitos ao cliente');
    });
  }
  lines.push(orders.length > 1
    ? '🔑 *Ação:* confira o código e confirme cada pedido separadamente no portal.'
    : '🔑 *Ação:* confira o código com o cliente e confirme este pedido no portal.');
  lines.push('⚠️ Salvar o código no DFL ou abrir o link não confirma a entrega no iFood.');
  lines.push('', ...ifoodConfirmationLink());
  return lines;
};


const getOriginLabel = (delivery: Delivery): string => {
  if (delivery.origin === 'ifood') return 'iFood';
  if (delivery.origin === 'keeta') return 'Keeta';
  if (delivery.origin === 'food99') return '99Food';
  if (delivery.origin === 'loja') return 'Loja própria';
  return 'Origem não registrada';
};

// Telefone de contato para exibição. Nunca inventar DDD ou alterar números fixos.
export const formatOperationalPhone = (raw?: string | null): string => {
  let digits = (raw || '').replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) digits = digits.slice(2);
  if (digits.length === 10 && /^[1-9]\d[6-9]/.test(digits)) digits = `${digits.slice(0,2)}9${digits.slice(2)}`;
  return digits.length === 11 || digits.length === 10 ? digits : '';
};

const deliveryPaid = (item: Delivery) => deriveDeliveryPaymentState(item) === 'paid';
const firstName = (value: string) => value.trim().split(/\s+/)[0] || 'Cliente';
const deliveryOrigin = (item: Delivery) => item.source_system === 'dfl_site' ? 'Site' : item.origin === 'ifood' || item.origin === 'keeta' || item.origin === 'food99' ? getOriginLabel(item) : 'Loja';

export function driverCollectionInstruction(item: Delivery): string {
  const fee = redeliveryFeeDueCents(item);
  return fee ? `${orderCollectionInstruction(item)} · cobrar taxa de nova entrega R$ ${formatMoney(fee / 100)}` : orderCollectionInstruction(item);
}

/** R288: acao financeira, nunca usar metodo de pagamento como prova de quitacao.
 *  Sem forma informada não se presume dinheiro: a cobrança aparece como forma a confirmar. */
function orderCollectionInstruction(item: Delivery): string {
  if(isPlatformManagedPayment(item))return `${platformPaymentLabel(item)} · não cobrar`;
  if (deliveryPaid(item)) return item.payment_method === 'pix' ? 'Pix confirmado · não cobrar' : 'Pago · não cobrar';
  if (item.deferred_payment) return 'Receber depois · não cobrar';
  const value = `R$ ${formatMoney(deliveryCharge(item))}`;
  const split = deliverySplitStatus(item);
  if (split?.valid) return `Cobrar ${value} · pagamento dividido (conferir formas)`;
  if (item.payment_method === 'pix') return `Cobrar ${value} · Pix (QR/chave da loja) · confirmar recebimento`;
  if (item.payment_method?.includes('cartao')) return `Cobrar ${value} · cartão (levar maquininha)`;
  if (item.payment_method === 'dinheiro') {
    const change = changeLine(item);
    return `Cobrar ${value} · dinheiro${change ? ` · t${change.slice(1)}` : ''}`;
  }
  return `Cobrar ${value} · ${item.payment_method ? item.payment_method.replace(/_/g,' ') : 'forma a confirmar'}`;
}

function changeLine(item: Delivery): string {
  const received = Number(item.change_for) || 0, change = Math.max(0, received - deliveryCharge(item));
  return change > 0 ? `Troco para R$ ${formatMoney(received)}: R$ ${formatMoney(change)}` : '';
}

/** Pagamento e cobrança em uma linha, com destaque; troco e divisão só quando existem. */
function paymentLines(item: Delivery): string[] {
  const fee = redeliveryFeeDueCents(item);
  const feeLine = fee ? [`💵 *Cobrar taxa de nova entrega R$ ${formatMoney(fee / 100)}*`] : [];
  if (isPlatformManagedPayment(item) || deliveryPaid(item) || item.deferred_payment) return [`✅ *${orderCollectionInstruction(item)}*`, ...feeLine];
  const value = `R$ ${formatMoney(deliveryCharge(item))}`;
  const split = deliverySplitStatus(item);
  if (split?.valid) {
    const forms = [split.cashCents ? `dinheiro R$ ${formatMoney(split.cashCents / 100)}` : '', split.cardCents ? `cartão R$ ${formatMoney(split.cardCents / 100)} (maquininha)` : '', split.pixCents ? `Pix R$ ${formatMoney(split.pixCents / 100)} (conferir)` : ''].filter(Boolean).join(' + ');
    return [`💰 *Cobrar ${value}:* ${forms}`, ...(split.changeCents ? [`🔁 Troco: R$ ${formatMoney(split.changeCents / 100)}`] : []), ...feeLine];
  }
  if (item.payment_method === 'pix') return [`📱 *Cobrar ${value} por Pix* · confirmar recebimento`, ...feeLine];
  if (item.payment_method?.includes('cartao')) return [`💳 *Cobrar ${value} no cartão* (levar maquininha)`, ...feeLine];
  if (item.payment_method === 'dinheiro') return [`💵 *Cobrar ${value} em dinheiro*`, ...(changeLine(item) ? [changeLine(item)] : []), ...feeLine];
  return [`⚠️ *Cobrar ${value} · ${item.payment_method ? item.payment_method.replace(/_/g, ' ') : 'forma a confirmar'}*`, ...feeLine];
}

/** Mesmo link oficial de busca, mais curto na mensagem: sem acentos e sem %20/%2C. */
export function compactMapsSearch(query: string): string {
  const plain = query.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(plain).replace(/%20/g, '+').replace(/%2C/g, ',');
}

/** Rua e número; o bairro em destaque logo abaixo. */
function destinationLines(address: string, details = ''): string[] {
  const parts = routeAddressParts(address);
  return [`📍 ${parts.streetWithNumber}`, ...(parts.neighborhood ? [`*${parts.neighborhood}*`] : []), ...(details ? [`🏠 ${details}`] : [])];
}

export async function copyDeliveryToClipboard(
  delivery: Delivery,
  customerName?: string,
  savedCustomerCode?: string,
  relatedDeliveries: Delivery[] = [delivery],
  stopPosition?: number,
  ifoodConfirmationMode: 'store' | 'motoboy' = 'store',
  messageDetailMode: 'compact' | 'guided' = 'compact',
  customer?: Customer | null,
): Promise<boolean> {
  try {
    const textToCopy = deliveryMessageText(delivery, customerName, savedCustomerCode, relatedDeliveries, stopPosition, ifoodConfirmationMode, messageDetailMode, customer);
    if (!textToCopy) return false;
    await writeClipboardText(textToCopy);
    return true;
  } catch {
    return false;
  }
}

export function deliveryMessageText(
  delivery: Delivery,
  customerName?: string,
  savedCustomerCode?: string,
  relatedDeliveries: Delivery[] = [delivery],
  stopPosition?: number,
  ifoodConfirmationMode: 'store' | 'motoboy' = 'store',
  messageDetailMode: 'compact' | 'guided' = 'compact',
  customer?: Customer | null,
): string {
  try {
    const parts: string[] = [];
    const isIfood = delivery.origin === 'ifood';
    const driverConfirmsIfood = ifoodConfirmationMode === 'motoboy';
    // `savedCustomerCode` é mantido na assinatura por compatibilidade dos chamadores,
    // mas nunca confirma um pedido diferente do histórico do cliente.
    const currentCode = orderConfirmationCode(delivery.confirmation_code);
    const clientPhone = formatOperationalPhone(delivery.phone);
    const destination = resolveDestination(delivery, customer);
    // Nunca apresentar uma pesquisa como localização: o entregador precisa saber a diferença (AD08).
    const mapLink = destination.state === 'not_found'
      ? '⚠️ *Endereço não localizado no mapa* · confirmar com a loja antes de ir'
      : destination.state === 'suggested' ? `⚠️ *Localização a conferir* · abrir no mapa\n${destination.url}`
      : destination.state === 'search' ? `🔎 *Busca pelo endereço (local não confirmado)*\n${destination.url}`
      : `🗺️ *Abrir localização*\n${destination.url || compactMapsSearch(cleanAddressForMaps(delivery.address_string))}`;
    const codeLine = (code: string) => code
      ? `🔑 Código: *${code}*${driverConfirmsIfood ? ' · confirmar no portal' : ''}`
      : '🔑 *Solicitar código de 4 dígitos ao cliente.*';

    parts.push(`📦 *ENTREGA${stopPosition && stopPosition > 0 ? ` ${String(stopPosition).padStart(2, '0')}` : ''} · ${deliveryOrigin(delivery)}*`);
    const retry = retryAttemptLabel(delivery);
    if (retry) parts.push(`🔁 *${retry}*`);
    if (delivery.is_urgent) parts.push('🚨 *ENTREGA URGENTE*');

    const groupedOrders = Array.from(new Map(relatedDeliveries.map((item) => [item.id, item])).values());
    if (groupedOrders.length > 1) {
      const groupedPending = groupedOrders.filter(item => directDueCents(item) > 0);
      const groupedTotal = groupedPending.reduce((sum, item) => sum + dueNow(item), 0);
      parts.push(`*${groupedOrders.length} PEDIDOS · 1 PARADA* · entregar cada um separadamente`);
      parts.push(...destinationLines(delivery.address_string));
      parts.push(groupedPending.length===0?(groupedOrders.every(item => !item.deferred_payment)?'✅ *Todos os pedidos estão pagos · não cobrar*':'✅ *Nada a cobrar nesta parada*'):groupedPending.length===groupedOrders.length?`💵 *Cobrar na parada: R$ ${formatMoney(groupedTotal)}*`:`⚠️ *Alguns pedidos pagos · cobrar R$ ${formatMoney(groupedTotal)} dos pendentes*`);
      groupedOrders.forEach((item, index) => {
        const itemName = item.customer_name || (item.id === delivery.id ? customerName : '') || 'Cliente';
        const itemOrigin = item.source_system === 'dfl_site' ? 'Site' : item.origin === 'ifood' ? 'iFood' : 'Loja';
        const itemReference = item.origin === 'ifood' && item.ifood_id
          ? `ID *${item.ifood_id}*`
          : item.order_id ? `#${item.order_id}` : '';
        parts.push('', [`${index + 1}. *${itemName}*`, itemOrigin, itemReference].filter(Boolean).join(' · '));
        parts.push(`   ${driverCollectionInstruction(item)}`);
        const split = deliverySplitStatus(item);
        if (split?.valid && hasDirectPaymentPending(item)) parts.push(...paymentLines(item).map(line => `   ${line}`));
        const itemDetails = addressDetailsLine(item);
        if (itemDetails) parts.push(`   🏠 ${itemDetails}`);
        if (item.drinks?.trim()) parts.push(`   🥤 ${item.drinks.trim()}`);
        if (item.origin === 'ifood') parts.push(`   ${codeLine(orderConfirmationCode(item.confirmation_code))}`);
        if (driverConfirmsIfood && item.origin === 'ifood' && !item.ifood_id) parts.push('   ⚠️ *ID iFood ausente — solicitar à loja*');
      });
      parts.push('', mapLink);
      if (driverConfirmsIfood && groupedOrders.some(item => item.origin === 'ifood')) {
        if (messageDetailMode === 'guided') parts.push(...ifoodPortalLines(groupedOrders, true));
        else parts.push('', ...ifoodConfirmationLink());
      }
      return formatOperationalDriverMessage(parts);
    }

    const reference = isIfood && delivery.ifood_id ? `ID *${delivery.ifood_id}*` : delivery.order_id ? `#${delivery.order_id}` : '';
    parts.push([`*${customerName || delivery.customer_name || 'Cliente'}*`, reference].filter(Boolean).join(' · '));
    parts.push(...destinationLines(delivery.address_string, addressDetailsLine(delivery)));
    if (delivery.manual_order_items && delivery.origin === 'loja') parts.push(`🛍️ ${oneLine(delivery.manual_order_items)}`);
    if (delivery.drinks?.trim()) parts.push(`🥤 ${delivery.drinks.trim()}`);
    if (delivery.observation) parts.push(/\b(?:urgente|cuidado|aten[cç][aã]o|perigo|endere[cç]o incompleto)\b/i.test(delivery.observation) ? `⚠️ *ATENÇÃO:* ${delivery.observation}` : `📝 ${delivery.observation}`);
    parts.push('', ...paymentLines(delivery));
    if (isIfood) {
      parts.push(codeLine(currentCode));
      if (driverConfirmsIfood && !delivery.ifood_id) parts.push('⚠️ *ID iFood ausente — pedir à loja antes de confirmar*');
    }
    if (clientPhone) parts.push(`📲 *Contato:* ${clientPhone}`);
    parts.push('', mapLink);
    if (driverConfirmsIfood && isIfood) {
      if (messageDetailMode === 'guided') parts.push(...ifoodPortalLines([delivery], true));
      else parts.push('', ...ifoodConfirmationLink());
    }
    return formatOperationalDriverMessage(parts);
  } catch {
    return '';
  }
}

export function generateClientDispatchUrl(customerName: string, phone: string, motoboyName: string): string {
  const cleanPhone = phone.replace(/\D/g, '');
  const firstName = customerName.split(' ')[0] || 'Cliente';
  const text = `Olá, ${firstName}! 👋\nSeu pedido da *Da Família Lanches* saiu para entrega com *${motoboyName}*. 🛵`;
  return `https://wa.me/55${cleanPhone}?text=${encodeURIComponent(text)}`;
}

const getNumberEmoji = (num: number): string => {
  const emojis = ['0️⃣', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
  return emojis[num] || `${num}️⃣`;
};

const formatDuration = (startTimeStr?: string, endTimeStr?: string): string | null => {
  if (!startTimeStr || !endTimeStr) return null;
  const start = firstValidTimestamp(startTimeStr);
  const end = firstValidTimestamp(endTimeStr);
  if (!start || !end || end.getTime() <= start.getTime()) return null;

  const diffMinutes = Math.round((end.getTime() - start.getTime()) / 60000);
  const hours = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;

  if (hours > 0) return `${hours}h${mins > 0 ? ` ${mins}min` : ''}`;
  return `${mins}min`;
};

function routeAddressParts(
  deliveryAddress?: string,
  customerAddress?: string,
  customerNeighborhood?: string,
) {
  const best =
    bestOperationalAddress(
      deliveryAddress,
      customerAddress,
    ) || '';

  const fallbackNeighborhood =
    customerNeighborhoodForDestination(
      deliveryAddress,
      customerAddress,
      customerNeighborhood,
    );

  const canonical =
    canonicalizeOperationalAddress(
      best,
      fallbackNeighborhood,
    );

  const neighborhood =
    canonical.neighborhood ||
    fallbackNeighborhood ||
    'Bairro não inf.';

  const normalizedNeighborhood =
    neighborhood
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR')
      .trim();

  const segments = canonical.address
    .split(/\s+-\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const streetWithNumber =
    segments.find((part) => {
      const normalizedPart = part
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('pt-BR')
        .trim();

      return normalizedPart !== normalizedNeighborhood;
    }) ||
    canonical.address ||
    'Endereço não informado';

  /*
   * Para desempatar duas paradas do mesmo bairro no WhatsApp,
   * mostramos somente a via. O endereço operacional completo
   * continua intacto em fullAddress.
   *
   * Ex.: "Rua Major Gote, 123" -> "Rua Major Gote".
   */
  const street =
    streetWithNumber
      .replace(/,\s*\d{1,6}[A-Za-z]?\b.*$/i, '')
      .replace(/\s+-\s*\d{1,6}[A-Za-z]?\b.*$/i, '')
      .trim() ||
    streetWithNumber;

  return {
    neighborhood,
    street,
    streetWithNumber: addressWithComplement(streetWithNumber, deliveryAddress?.trim() ? deliveryAddress : customerAddress),
    fullAddress:
      canonical.address ||
      'Endereço não informado',
  };
}

/** Distinguish proven optimization from the legacy default smart marker. */
export function routeOrganizationLabel(deliveries: readonly Delivery[], routeId: string): string {
  if (!deliveries.length) return ROUTE_ORDER.pending;
  const proven=deliveries.filter(d=>d.order_smart_route_id===routeId);
  if (!proven.length) return deliveries.some(d=>d.order_source==='manual')?ROUTE_ORDER.store:ROUTE_ORDER.unproven;
  return proven.length===deliveries.length && !deliveries.some(d=>d.order_source==='manual')?ROUTE_ORDER.automatic:ROUTE_ORDER.mixed;
}

export async function generateRouteMessages(
  route: Route,
  deliveries: Delivery[],
  storeAddress: string,
  getCustomerById: (id: string) => Customer | undefined,
  previousRoute?: Route | null,
  ifoodConfirmationMode: 'store' | 'motoboy' = 'store',
  messageDetailMode: 'compact' | 'guided' = 'compact',
): Promise<{ success: boolean; hasFuzzyAddresses: boolean; fuzzyList: any[]; messages: string[] }> {
  try {
    let hasFuzzyAddresses = false;
    const fuzzyDeliveries: any[] = [];

    const msg1: string[] = [];
    const msg2: string[] = [];
    const driverConfirmsIfood = ifoodConfirmationMode === 'motoboy';

    const totalDeliveries = deliveries.length;
    const deliveriesByStop = new Map<string, Delivery[]>();
    for (const delivery of deliveries) {
      const key = deliveryGroupKey(delivery);
      const grouped = deliveriesByStop.get(key);
      if (grouped) grouped.push(delivery);
      else deliveriesByStop.set(key, [delivery]);
    }
    const totalStops = deliveriesByStop.size;
    const physicalStopNumbers = stopNumberMap(deliveries);
    const beverageReview=aggregateRouteBeverages(deliveries.map(item=>({
      id:item.id,name:getCustomerById(item.customer_id)?.name||item.customer_name||'Cliente',drinks:item.drinks||'',
    })));
    const drinksSummary=beverageReview.items;
    const unresolvedDrinks=beverageReview.unknown;
    const stopsNeedingCode: { num: number; neighborhood: string; street: string; client: string }[] = [];
    const stopsNeedingCall: { num: number; name: string; phone: string }[] = [];
    const stopsNeedingPosMachine: { num: number; name: string; neighborhood: string; amount: number }[] = [];

    // O nome é o da rota: nunca inventar "Rota 1" para uma rota sem número.
    const routeLabel = route.name?.trim() || 'Rota';
    msg1.push(`🏍️ *${[routeLabel, route.motoboy_name?.trim()].filter(Boolean).join(' · ')}*`);
    msg1.push(totalStops===totalDeliveries?`📦 *${totalDeliveries} ${totalDeliveries===1?'entrega':'entregas'}*`:`📦 *${totalDeliveries} ${totalDeliveries===1?'pedido':'pedidos'} · ${totalStops} ${totalStops===1?'parada':'paradas'}*`);

    if (previousRoute) {
      const prevDuration = formatDuration(
        routeStartedAt(previousRoute),
        previousRoute.end_time,
      );

      if (prevDuration) {
        const matchPrev = previousRoute.name.match(/\d+/);
        const prevNum = matchPrev ? matchPrev[0] : 'anterior';
        msg1.push(`⏱️ *Rota anterior (Rota ${prevNum}):* ${prevDuration}`);
      }
    }

    // R148 R2: classificar canais sem introduzir dependencias no gerador,
    // preservando os contratos legados de mensagens e de codigo individual iFood.
    const channelCounts = { ifood: 0, food99: 0, keeta: 0, site: 0, store: 0, unknown: 0 };
    for (const delivery of deliveries) {
      const origin = String(delivery.origin || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
      const source = String(delivery.source_system || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
      if (origin === 'ifood' || source === 'ifood') channelCounts.ifood++;
      else if (origin === '99food' || origin === 'food99' || source === '99food' || source === 'food99') channelCounts.food99++;
      else if (origin === 'keeta' || source === 'keeta') channelCounts.keeta++;
      else if (source === 'dflsite' || origin === 'dflsite' || origin === 'site') channelCounts.site++;
      else if (origin === 'loja' || origin === 'manual') channelCounts.store++;
      else channelCounts.unknown++;
    }
    const ifoodCount = channelCounts.ifood;
    const originSummaryParts: string[] = [];
    if (channelCounts.ifood > 0) originSummaryParts.push(`${channelCounts.ifood} iFood`);
    if (channelCounts.food99 > 0) originSummaryParts.push(`${channelCounts.food99} 99Food`);
    if (channelCounts.keeta > 0) originSummaryParts.push(`${channelCounts.keeta} Keeta`);
    if (channelCounts.site > 0) originSummaryParts.push(`${channelCounts.site} Site DFL`);
    if (channelCounts.store > 0) originSummaryParts.push(`${channelCounts.store} Loja`);
    if (channelCounts.unknown > 0) originSummaryParts.push(`${channelCounts.unknown} ${channelCounts.unknown === 1 ? 'origem não identificada' : 'origens não identificadas'}`);

    if (originSummaryParts.length > 0) {
      // Uma só origem dispensa a contagem ("3 Loja" lia mal).
      msg1.push(`🧾 *Origem:* ${originSummaryParts.length === 1 ? originSummaryParts[0].replace(/^\d+ /, '') : originSummaryParts.join(' · ')}`);
    }
    msg1.push('');

    const routeMapAddresses: string[] = [];
    const seenStopGroups = new Set<string>();
    const firstStopNumber = new Map<string, number>();
    const seenCodesByGroup = new Map<string, Set<string>>();

    const neighborhoodCounts = (() => {
      const counts: Record<string, number> = {};
      const seenGroups = new Set<string>();

      deliveries.forEach((delivery) => {
        const groupKey = deliveryGroupKey(delivery);
        if (seenGroups.has(groupKey)) return;
        seenGroups.add(groupKey);

        const customer = getCustomerById(delivery.customer_id);
        const parts = routeAddressParts(
          delivery.address_string,
          customer?.address,
          customer?.neighborhood,
        );

        counts[parts.neighborhood] = (counts[parts.neighborhood] || 0) + 1;
      });

      return counts;
    })();

    groupDeliveriesByStop(deliveries).forEach((stopGroup, stopIndex) => {
      const stopNumber = stopIndex + 1;
      const emojiNum = getNumberEmoji(stopNumber);
      const representative = stopGroup.representative;
      const customer = getCustomerById(representative.customer_id);
      const addressParts = routeAddressParts(representative.address_string, customer?.address, customer?.neighborhood);
      const neighborhood = addressParts.neighborhood;
      const street = addressParts.fullAddress;
      const streetOnly = addressParts.street;
      const stopClientNames = Array.from(
        new Set(
          stopGroup.deliveries
            .map((item) => {
              const itemCustomer = getCustomerById(item.customer_id);
              return itemCustomer?.name || item.customer_name || '';
            })
            .filter(Boolean),
        ),
      );
      const clientName = stopClientNames.length > 1
        ? stopClientNames.join(' + ')
        : stopClientNames[0] || customer?.name || representative.customer_name || 'Cliente';
      const clientPhone = formatOperationalPhone(representative.phone || customer?.phone);

      if (!hasHouseNumber(street) && !resolveDestination(representative, customer).savedLink) {
        hasFuzzyAddresses = true;
        fuzzyDeliveries.push({ id: representative.id, index: stopNumber, name: clientName, address: representative.address_string, neighborhood });
      }
      const destination = resolveDestination(representative, customer);
      routeMapAddresses.push(destination.stop);

      const ifoodOrders = stopGroup.deliveries.filter((item) => item.origin === 'ifood');
      const stopTotal = stopGroup.deliveries.reduce((sum, item) => sum + deliveryCharge(item), 0);
      msg1.push(`*${emojiNum} ${clientName}*`);
      msg1.push(`📍 *${neighborhood}* · ${addressParts.streetWithNumber}`);
      if (destination.state === 'not_found') msg1.push('⚠️ *Endereço não localizado no mapa* · confirmar antes de ir');
      else if (destination.state === 'suggested') msg1.push('⚠️ Localização a conferir');
      const stopToCollect = stopGroup.deliveries.reduce((sum, item) => sum + dueNow(item), 0);
      if (stopGroup.deliveries.length > 1) {
        const paidCount=stopGroup.deliveries.filter((item) => !directDueCents(item)).length;
        const paymentSummary=stopToCollect>0
          ? paidCount>0?`⚠️ pagamento misto · cobrar R$ ${formatMoney(stopToCollect)}`: `💵 cobrar R$ ${formatMoney(stopToCollect)}`
          : stopGroup.deliveries.some(item => item.deferred_payment) ? '✅ nada a cobrar' : '✅ tudo pago';
        msg1.push(`📦 *${stopGroup.deliveries.length} ${stopGroup.deliveries.length===1?'pedido':'pedidos'} nesta parada* · ${paymentSummary}`);
      }

      const codes = ifoodOrders.map((item) => orderConfirmationCode(item.confirmation_code));
      const missingIfoodCode = codes.some((code) => !code);
      if (ifoodOrders.length === 1 && stopGroup.deliveries.length === 1) {
        // O pedido ja mostra seu codigo em uma unica linha; nao repetir alerta em caps.
        if (!codes[0]) stopsNeedingCode.push({ num: stopNumber, neighborhood, street: streetOnly, client: firstName(clientName) });
      } else if (missingIfoodCode) {
        // Mesmo que outro pedido da mesma parada tenha código válido.
        stopsNeedingCode.push({ num: stopNumber, neighborhood, street: streetOnly, client: firstName(clientName) });
      }

      stopGroup.deliveries.forEach((item) => {
        const itemCustomer = getCustomerById(item.customer_id);
        const itemCustomerName = itemCustomer?.name || item.customer_name || '';
        const reference = item.origin === 'ifood' && item.ifood_id
          ? `ID *${item.ifood_id}*`
          : item.order_id ? `pedido *#${item.order_id}*` : '';
        const specificCode = orderConfirmationCode(item.confirmation_code);
        const paymentText = driverCollectionInstruction(item);
        if (hasDirectPaymentPending(item) && item.payment_method?.includes('cartao')) {
          stopsNeedingPosMachine.push({ num: stopNumber, name: firstName(itemCustomerName || clientName), neighborhood, amount: deliveryCharge(item) });
        }
        const customerText = stopGroup.deliveries.length > 1 && itemCustomerName ? `*${itemCustomerName}* · ` : '';
        const codeText = item.origin === 'ifood'
          ? driverConfirmsIfood
            ? specificCode ? ` · 🔑 *${specificCode}* · confirmar no portal` : ' · 🚨 *pedir código e confirmar no portal*'
            : specificCode ? ` · 🔑 *${specificCode}*` : ' · 🚨 *pedir código*'
          : '';
        const paymentAction = ` · ${paymentText}`;
        msg1.push(`• ${customerText}${reference}${codeText}${paymentAction}`.replace(/^• (.*?) ·  · /,'• $1 · ').replace(/^•  · /,'• '));

        if (item.manual_order_items?.trim() && item.origin === 'loja') msg1.push(`   🛍️ *Pedido:* ${oneLine(item.manual_order_items)}`);
        // O resumo usa a mesma interpretação e evidência do checklist da rota.
      });

      // Mapa salvo sem coordenadas não entra no roteiro: vai na própria parada, para não se perder.
      if (destination.savedLink && !navigationDestinationPoint(destination.savedLink)) msg1.push(`📌 Mapa: ${destination.savedLink}`);

      Array.from(new Set(stopGroup.deliveries.map((item) => item.observation?.trim()).filter(Boolean))).forEach((observation) => msg1.push(`⚠️ *ATENÇÃO:* ${observation}`));

      if (clientPhone) {
        stopsNeedingCall.push({ num: stopNumber, name: firstName(clientName), phone: formatOperationalPhone(clientPhone) });
        msg1.push(`📲 *Contato:* *${formatOperationalPhone(clientPhone)}*`);
      }
      if (driverConfirmsIfood && ifoodOrders.length > 0) {
        if (messageDetailMode === 'guided') msg1.push('', '🔴 *Confirme cada ID iFood individualmente no portal abaixo.*');
        if (ifoodOrders.some(item => !item.ifood_id)) msg1.push('⚠️ ID iFood ausente: peça à loja antes de confirmar.');
      }
      msg1.push('');
    });

    msg1.push(`🗺️ *Roteiro* · ${routeOrganizationLabel(deliveries,route.id)}`);
    if(deliveries.some(d=>d.is_urgent)) msg1.push('🚨 Respeite as paradas urgentes indicadas na sequência.');
    if(storeAddress.trim()) msg1.push(`📍 Saída do mapa: ${storeAddress}`);

    if (routeMapAddresses.length > 0) {
      const mapUrl = buildGoogleMapsRouteUrl(storeAddress, routeMapAddresses);
      if(mapUrl.length<=1800&&routeMapAddresses.length<=4)msg1.push('🗺️ *Abrir roteiro no mapa*',mapUrl);
      else {const legs=buildGoogleMapsRouteLegs(storeAddress,routeMapAddresses);legs.forEach((url,index)=>msg1.push(`🗺️ *Abrir trecho ${index+1}/${legs.length}*`,url));}
      msg1.push('');
    }

    if (driverConfirmsIfood && ifoodCount > 0 && messageDetailMode === 'guided') {
      msg1.push(...ifoodPortalLines(deliveries, true));
      msg1.push('');
    }

    if (fuzzyDeliveries.length > 0) {
      msg1.push(`*(🚨 Nota: ${fuzzyDeliveries.length === 1 ? 'A parada' : 'As paradas'} ${fuzzyDeliveries.map(f => f.index).join(', ')} possuem endereço simplificado).*`);
      msg1.push('');
    }

    // MENSAGEM 2: CONFERÊNCIA DA ROTA — BAG, CÓDIGOS, TROCO E CAIXA
    const now = new Date();
    const departure = firstValidTimestamp(routeStartedAt(route));
    const shownTime = departure || now;
    const timeString = `${String(shownTime.getHours()).padStart(2, '0')}h${String(shownTime.getMinutes()).padStart(2, '0')}m`;

    msg2.push(`──────────────`);
    msg2.push(`🏍️ *${[routeLabel, route.motoboy_name?.trim()].filter(Boolean).join(' · ')}*`);
    msg2.push(totalStops===totalDeliveries?`📦 ${totalDeliveries} ${totalDeliveries===1?'entrega':'entregas'} · saída *${timeString}*`:`📦 ${totalDeliveries} ${totalDeliveries===1?'pedido':'pedidos'} · ${totalStops} ${totalStops===1?'parada':'paradas'} · saída *${timeString}*`);

    if (previousRoute) {
      const prevDuration = formatDuration(
        routeStartedAt(previousRoute),
        previousRoute.end_time,
      );

      if (prevDuration) {
        const matchPrev = previousRoute.name.match(/\d+/);
        const prevNum = matchPrev ? matchPrev[0] : 'anterior';
        // Duração anterior pertence ao relatório, não ao checklist de saída.
      }
    }

    msg2.push(`──────────────`);
    msg2.push(`✅ *CHECKLIST ANTES DE SAIR*`);
    msg2.push('');

    const summarySeenGroups = new Set<string>();
    deliveries.forEach((delivery) => {
      const groupKey = deliveryGroupKey(delivery);
      if (summarySeenGroups.has(groupKey)) return;
      summarySeenGroups.add(groupKey);

      const num = physicalStopNumbers.get(groupKey) || summarySeenGroups.size;
      // Índice montado uma vez; preserva ordem e pedidos cancelados do resumo.
      const groupedDeliveries = deliveriesByStop.get(groupKey) || [];
      const customer = getCustomerById(delivery.customer_id);
      const addressParts = routeAddressParts(
        delivery.address_string,
        customer?.address,
        customer?.neighborhood,
      );
      const neighborhood = addressParts.neighborhood;
      const isDuplicate = neighborhoodCounts[neighborhood] > 1;
      const clientPhone = formatOperationalPhone(delivery.phone || customer?.phone);

      const streetLabel = isDuplicate ? ` (${addressParts.street})` : '';
      const groupDrinks = groupedDeliveries
        .map((candidate) => candidate.drinks?.trim())
        .filter(Boolean)
        .join(' + ');
      const drinkInfo = groupDrinks ? ` · 🥤 *${groupDrinks}*` : '';
      const zapWarning = clientPhone ? ` · 📲 contato` : '';
      const needsCode = groupedDeliveries.some((candidate) => {
        if (candidate.origin !== 'ifood') return false;
        return !orderConfirmationCode(candidate.confirmation_code);
      });
      const needsCashChange = groupedDeliveries.some((candidate) =>
        hasDirectPaymentPending(candidate) &&
        candidate.payment_method === 'dinheiro' &&
        Boolean(candidate.change_for && candidate.change_for > deliveryCharge(candidate))
      );
      const flags = `${needsCode ? ' · 🔑 código' : ''}${needsCashChange ? ' · 💵 troco' : ''}`;

      if(groupedDeliveries.length>1){
        msg2.push(`${getNumberEmoji(num)} *${neighborhood}*${streetLabel} · *${groupedDeliveries.length} ${groupedDeliveries.length===1?'pedido':'pedidos'} / mesma parada*${zapWarning}`);
        groupedDeliveries.forEach((candidate)=>{
          const candidateCustomer=getCustomerById(candidate.customer_id);
          const candidateName=candidateCustomer?.name||candidate.customer_name||'Cliente';
          const reference=candidate.origin==='ifood'&&candidate.ifood_id?`ID *${candidate.ifood_id}*`:candidate.order_id?`pedido *#${candidate.order_id}*`:'sem identificador';
          const code=orderConfirmationCode(candidate.confirmation_code);
          const codeInfo=candidate.origin==='ifood'
            ? driverConfirmsIfood
              ? code ? ` · 🔑 *${code}* · confirmar no portal` : ' · 🔑 *pedir código e confirmar*'
              : code ? ` · 🔑 *${code}*` : ' · 🔑 *pedir código*'
            : '';
          const candidateDrinks=candidate.drinks?.trim()?` · 🥤 *${candidate.drinks.trim()}*`:'';
          const amount=deliveryCharge(candidate);
          // R59 P2: a forma informada não é prova de pagamento.
          const paymentAction=` · ${driverCollectionInstruction(candidate)}`;
          msg2.push(`   ↳ *${candidateName}*${reference?` · ${reference}`:''}${codeInfo}${candidateDrinks}${paymentAction}`);
          // R59 P2: observação pertence à comanda, não à parada inteira.
          // Não transferir instruções de um cliente para outro no agrupamento.
          if (candidate.observation?.trim()) msg2.push(`      ⚠️ *Obs. ${candidateName}:* ${candidate.observation.trim()}`);
        });
        const groupedTotal=groupedDeliveries.reduce((sum,item)=>sum+dueNow(item),0);
        if(groupedTotal>0)msg2.push(`   💰 Total da parada a cobrar: *R$ ${formatMoney(groupedTotal)}*`);
        if (driverConfirmsIfood && groupedDeliveries.some(item => item.origin === 'ifood')) {
          // A confirmação iFood aparece uma única vez no rodapé do checklist.
        }
        msg2.push('   📍 *1 parada física · pedidos e códigos separados*');
      }else{
        msg2.push(`${getNumberEmoji(num)} *${neighborhood}*${streetLabel}${drinkInfo}${flags}${zapWarning}`);
        // R59 P2: ação financeira e referência visíveis na mensagem principal.
        // A função canônica distingue 'pago' de meio de pagamento declarado.
        const operationalSingle = groupedDeliveries[0];
        if (operationalSingle) {
          msg2.push(`   ↳ 💰 ${driverCollectionInstruction(operationalSingle)}`);
          if (operationalSingle.observation?.trim()) msg2.push(`   ↳ ⚠️ *Observação:* ${operationalSingle.observation.trim()}`);
        }
        const single = groupedDeliveries[0];
        if (driverConfirmsIfood && single?.origin === 'ifood') {
          const code = orderConfirmationCode(single.confirmation_code);
          msg2.push(`   ↳ ID iFood *${single.ifood_id || 'AUSENTE'}* · ${code ? `código *${code}*` : 'pedir código ao cliente'}`);
          // Link e regra iFood aparecem uma única vez no resumo final.
        }
      }
    });

    msg2.push(`──────────────`);

    if (drinksSummary.length > 0 || unresolvedDrinks.length > 0) {
      msg2.push(`🥤 *Bebidas desta rota*`);
      msg2.push(`⚠️ *Conferir antes de sair:*`);
      msg2.push('');
      drinksSummary.forEach(item => msg2.push(`  • *${item.qty}x ${item.name}*`));
      unresolvedDrinks.forEach(item=>msg2.push(`  • Conferir com a loja: ${item.name} · ${item.drinks}`));
      msg2.push(`──────────────`);
    }

    if (stopsNeedingPosMachine.length > 0) {
      msg2.push(`💳 *COBRANÇAS NO CARTÃO · LEVAR MAQUININHA*`);
      const byStop = new Map<number, { names: string[]; neighborhood: string; amount: number }>();
      stopsNeedingPosMachine.forEach((item) => {
        const entry = byStop.get(item.num) || { names: [], neighborhood: item.neighborhood, amount: 0 };
        if (!entry.names.includes(item.name)) entry.names.push(item.name);
        entry.amount += item.amount;
        byStop.set(item.num, entry);
      });
      byStop.forEach((entry, num) => msg2.push(`  • ${getNumberEmoji(num)} *${entry.names.join(' + ')}* (${entry.neighborhood}) · *R$ ${formatMoney(entry.amount)}*`));
    }
    if (msg2[msg2.length - 1] !== `──────────────`) msg2.push(`──────────────`);

    // LISTA ORGANIZADA DE CÓDIGOS NO FINAL
    if (stopsNeedingCode.length > 0) {
      msg2.push(`🔐 *Confirmações necessárias*`);
      msg2.push(driverConfirmsIfood ? `*Pegar com o cliente e confirmar no portal:*` : `*Pegar com o cliente:*`);
      stopsNeedingCode.forEach((stop) => {
        const duplicateNeighborhood = neighborhoodCounts[stop.neighborhood] > 1;
        msg2.push(`  • ${getNumberEmoji(stop.num)} *${stop.neighborhood}*${duplicateNeighborhood ? ` · ${stop.street}` : ''} (${stop.client})`);
      });
      msg2.push(`──────────────`);
    }

    if (driverConfirmsIfood && ifoodCount > 0) {
      // A mensagem logística já contém portal, IDs e códigos por pedido.
      // Repetir a listagem completa na conferência cria uma segunda versão do mesmo checklist.
      msg2.push(`🔴 *iFood:* confirmar ${ifoodCount} pedido${ifoodCount === 1 ? '' : 's'} individualmente no portal.`);
      msg2.push(IFOOD_DRIVER_CONFIRMATION_URL);
      msg2.push(`──────────────`);
    }

    if (stopsNeedingCall.length > 0) {
      msg2.push(`📲 *Contato rápido*`);
      msg2.push(`Se precisar falar com o cliente:`);
      stopsNeedingCall.forEach(s => {
        msg2.push(`  • ${getNumberEmoji(s.num)} *${s.name}* · 📲 *${s.phone}*`);
      });
      msg2.push(`──────────────`);
    }

    // Motor canonico preservado; destacar apenas troco inicial.
    const cashFlow = routeCashFlow(deliveries, route.change_money, 'initial_fund_only');
    if (cashFlow.initialCash > 0) {
      msg2.push('👜 *Fundo de troco:* conferir o dinheiro antes de sair.');
      msg2.push('──────────────');
    }

    const changePlan = buildRouteChangePlan(
      deliveries,
      route.change_money,
      getCustomerById,
      'initial_fund_only',
    );
    const msg3: string[] = [];
    msg3.push(`──────────────`);
    msg3.push(`💰 *DINHEIRO DA ROTA · ${routeLabel}*`);
    if(route.motoboy_name?.trim())msg3.push(`🏍️ ${route.motoboy_name.trim()}`);
    msg3.push(`Recebimentos previstos · troco em espécie limitado ao fundo inicial.`);
    msg3.push(`──────────────`);

    if (!changePlan.lines.length) {
      msg3.push(`✅ Nenhuma entrega será recebida em dinheiro nesta rota.`);
    } else {
      changePlan.lines.forEach((line) => {
        msg3.push(`${getNumberEmoji(line.stop)} *${line.customer}*`);
        msg3.push(`• Pedido #${line.delivery.external_order_id||line.delivery.order_id||line.delivery.id}${line.delivery.ifood_id?` · ID ${line.delivery.ifood_id}`:''}`);
        msg3.push(`• Cobrar: *R$ ${formatMoney(line.charge)}*`);
        msg3.push(`• Cliente entrega: *R$ ${formatMoney(line.tendered)} em dinheiro*`);
        if (line.change <= 0) {
          msg3.push(`• ✅ Valor exato · sem troco`);
        } else {
          msg3.push(`• Troco total: *R$ ${formatMoney(line.change)}*`);
          if (line.cashChange > 0) msg3.push(`  ↳ 💵 Em espécie: *R$ ${formatMoney(line.cashChange)}*`);
          if (line.pixChange > 0) msg3.push(`  ↳ 📱 Via Pix: *R$ ${formatMoney(line.pixChange)}*`);
        }
        msg3.push('');
      });
      msg3.push(`──────────────`);
      msg3.push(`📊 *RESUMO DO DINHEIRO*`);
      msg3.push(`👜 Fundo de troco: *R$ ${formatMoney(changePlan.flow.initialCash)}*`);
      msg3.push(`💵 Clientes entregarão: *R$ ${formatMoney(changePlan.flow.tenderedCash)}*`);
      msg3.push(`↩️ Troco aos clientes em espécie: *R$ ${formatMoney(changePlan.flow.plannedCashChange)}*`);
      if (changePlan.flow.plannedPixChange > 0) {
        msg3.push(`📱 Troco aos clientes por Pix: *R$ ${formatMoney(changePlan.flow.plannedPixChange)}*`);
      }
      msg3.push(`🏁 *TOTAL BRUTO A TRAZER PARA A LANCHONETE: R$ ${formatMoney(changePlan.flow.tenderedCash)}*`);
      msg3.push(`Total dos valores entregues pelos clientes; troco e fundo inicial tratados separadamente no acerto.`);
      if (changePlan.flow.unusedInitialCash > 0) msg3.push(`👜 Sobra prevista do fundo, a devolver à parte: *R$ ${formatMoney(changePlan.flow.unusedInitialCash)}*`);
    }

    // R288: apenas pendencias no segundo envio. Identidade iFood permanece individual.
    const compactChecklist: string[] = [];
    compactChecklist.push(`🏍️ *${[routeLabel, route.motoboy_name?.trim()].filter(Boolean).join(' · ')}*`);
    compactChecklist.push(`📦 ${totalDeliveries} ${totalDeliveries===1?'pedido':'pedidos'} · ${totalStops} ${totalStops===1?'parada':'paradas'}`);
    compactChecklist.push(routeOrganizationLabel(deliveries,route.id));
    if(deliveries.some(d=>d.is_urgent)) compactChecklist.push('🚨 Conferir as paradas urgentes.');
    compactChecklist.push('✅ *Ligeiro · Antes de sair*');
    let compactTasks = 0;
    const drinkRows = drinksSummary;
    if (drinkRows.length || unresolvedDrinks.length) {
      compactChecklist.push('🥤 *PEGAR BEBIDAS*');
      drinkRows.forEach(item => compactChecklist.push(`  • *${item.qty}× ${item.name}*`));
      unresolvedDrinks.forEach(item=>compactChecklist.push(`  • Conferir com a loja: ${item.name} · ${item.drinks}`));
      compactTasks++;
    }
    const compactStops = groupDeliveriesByStop(deliveries);
    const customerFor = (item: Delivery) => getCustomerById(item.customer_id)?.name || item.customer_name || 'Cliente';
    const pendingCardOrders = deliveries.filter(item => hasDirectPaymentPending(item) && (deliverySplitStatus(item)?.valid ? Boolean(deliverySplitStatus(item)?.cardCents) : item.payment_method?.includes('cartao')));
    const cashChangeOrders = deliveries.filter(item => hasDirectPaymentPending(item) && (deliverySplitStatus(item)?.valid ? Boolean(deliverySplitStatus(item)?.changeCents) : item.payment_method === 'dinheiro' && Number(item.change_for) > deliveryCharge(item)));
    if (pendingCardOrders.length || cashChangeOrders.length || cashFlow.plannedPixChange > 0) {
      compactChecklist.push('💳 *EQUIPAMENTOS E TROCO*');
      if (pendingCardOrders.length) compactChecklist.push(`  • Levar maquininha · ${pendingCardOrders.length} ${pendingCardOrders.length === 1 ? 'pedido' : 'pedidos'}`);
      if (cashChangeOrders.length) compactChecklist.push(`  • Preparar troco · ${cashChangeOrders.length} ${cashChangeOrders.length === 1 ? 'pedido' : 'pedidos'}`);
      // Mesma conta da imagem e da conferência na tela.
      if (cashFlow.plannedPixChange > 0) compactChecklist.push(`  • Faltam R$ ${formatMoney(cashFlow.plannedPixChange)} de troco: reforce o fundo ou combine Pix`);
      compactTasks++;
    }
    const codesPending = deliveries.filter(item => item.origin === 'ifood' && !orderConfirmationCode(item.confirmation_code));
    if (codesPending.length) {
      compactChecklist.push('', `🔑 *${codesPending.length} ${codesPending.length === 1 ? 'código' : 'códigos'} iFood a solicitar*`);
      compactChecklist.push(driverConfirmsIfood ? 'pedir código e confirmar no portal por cliente:' : 'pedir código aos clientes abaixo:');
      compactStops.forEach((stop, index) => {
        const missing = stop.deliveries.filter(item => item.origin === 'ifood' && !orderConfirmationCode(item.confirmation_code));
        if (!missing.length) return;
        compactChecklist.push(`📍 *Parada ${index+1}${stop.deliveries.length>1?' · pedidos no mesmo endereço':''}*`);
        missing.forEach(item => compactChecklist.push(`  • ${customerFor(item)} · ${item.ifood_id ? `ID ${item.ifood_id}` : item.order_id ? `pedido #${item.order_id}` : 'ID ausente: avisar loja'}`));
      });
      compactTasks++;
    }
    if (driverConfirmsIfood && ifoodCount > 0) {
      compactChecklist.push('🔴 Confirmar individualmente no portal iFood depois de obter o código.');
      compactChecklist.push(IFOOD_DRIVER_CONFIRMATION_URL);
      compactTasks++;
    }
    const pendingPixOrders = deliveries.filter(item => hasDirectPaymentPending(item) && (deliverySplitStatus(item)?.valid ? Boolean(deliverySplitStatus(item)?.pixCents) : item.payment_method === 'pix'));
    const pendingCashOrders = deliveries.filter(item => hasDirectPaymentPending(item) && (deliverySplitStatus(item)?.valid ? Boolean(deliverySplitStatus(item)?.cashCents) : item.payment_method === 'dinheiro'));
    const pendingCollections = [...pendingPixOrders, ...pendingCardOrders, ...pendingCashOrders];
    if (pendingCollections.length) {
      compactChecklist.push('', '💰 *COBRANÇAS POR PARADA E CLIENTE*');
      compactStops.forEach((stop, index) => {
        const collected: string[] = [];
        stop.deliveries.forEach(item => {
          if (!hasDirectPaymentPending(item)) return;
          const split = deliverySplitStatus(item);
          const pix = split?.valid ? split.pixCents/100 : item.payment_method === 'pix' ? deliveryCharge(item) : 0;
          const card = split?.valid ? split.cardCents/100 : item.payment_method?.includes('cartao') ? deliveryCharge(item) : 0;
          const cash = split?.valid ? split.cashCents/100 : item.payment_method === 'dinheiro' ? deliveryCharge(item) : 0;
          const change = split?.valid ? split.changeCents/100 : item.payment_method === 'dinheiro' ? Math.max(0,(Number(item.change_for)||0)-deliveryCharge(item)) : 0;
          const parts = [pix>0?`Pix R$ ${formatMoney(pix)}`:'', card>0?`cartão R$ ${formatMoney(card)}`:'',cash>0?`dinheiro R$ ${formatMoney(cash)}${change>0?` (troco R$ ${formatMoney(change)})`:''}`:''].filter(Boolean);
          if (parts.length) collected.push(`  • ${customerFor(item)} · ${parts.join(' + ')}`);
        });
        if (collected.length) compactChecklist.push(`📍 *Parada ${index+1}*`, ...collected);
      });
      compactTasks++;
    }
    if (fuzzyDeliveries.length) {
      compactChecklist.push(`⚠️ ${fuzzyDeliveries.length === 1 ? '1 endereço exige' : `${fuzzyDeliveries.length} endereços exigem`} conferência antes da saída`);
      compactTasks++;
    }
    if (!compactTasks) compactChecklist.push('✅ Sem pendências adicionais. Confira trajeto e pedidos no resumo da rota.');

    // Caixa compacto usa a mesma apuração canônica. Nunca recalcula ou quita saldo.
    const compactMoney: string[] = [`💰 *CAIXA DA ROTA · ${routeLabel}*`];
    if (!changePlan.lines.length) {
      compactMoney.push('✅ Nenhum recebimento em dinheiro nesta rota.');
    } else {
      changePlan.lines.forEach(line => {
        const splits = [line.cashChange > 0 ? `espécie R$ ${formatMoney(line.cashChange)}` : '', line.pixChange > 0 ? `Pix R$ ${formatMoney(line.pixChange)}` : ''].filter(Boolean);
        compactMoney.push('',`${getNumberEmoji(line.stop)} *${line.customer}*`, `Cobrar R$ ${formatMoney(line.charge)} · Receber *R$ ${formatMoney(line.tendered)}*`, line.change > 0 ? `Troco R$ ${formatMoney(line.change)}${splits.length ? ` (${splits.join(' + ')})` : ''}` : '✅ Sem troco');
      });
      compactMoney.push('', '──────────────', '📊 *RESUMO DO CAIXA*');
      // Só o que existe: fundo ou troco zerado não vira linha.
      if (changePlan.flow.initialCash > 0) compactMoney.push(`👜 Fundo de troco: R$ ${formatMoney(changePlan.flow.initialCash)}`);
      const changeParts = [changePlan.flow.plannedCashChange > 0 ? `em espécie R$ ${formatMoney(changePlan.flow.plannedCashChange)}` : '', changePlan.flow.plannedPixChange > 0 ? `via Pix R$ ${formatMoney(changePlan.flow.plannedPixChange)}` : ''].filter(Boolean);
      if (changeParts.length) compactMoney.push(`↩️ Troco: ${changeParts.join(' · ')}`);
      compactMoney.push(`🏁 *TOTAL BRUTO A TRAZER PARA A LANCHONETE: R$ ${formatMoney(changePlan.flow.tenderedCash)}*`);
      if (changeParts.length || changePlan.flow.initialCash > 0) compactMoney.push(`_Valor cheio recebido; troco e fundo não descontam._`);
      if (changePlan.flow.unusedInitialCash > 0) compactMoney.push(`👜 Sobra prevista do fundo, a devolver à parte: R$ ${formatMoney(changePlan.flow.unusedInitialCash)}`);
    }

    return {
      success: true,
      hasFuzzyAddresses,
      fuzzyList: fuzzyDeliveries,
      messages: [formatOperationalDriverMessage(msg1), formatOperationalDriverMessage(messageDetailMode === 'guided' ? msg2 : compactChecklist), formatOperationalDriverMessage(messageDetailMode === 'guided' ? msg3 : compactMoney)]
    };
  } catch (error) {
    console.error('Falha ao gerar mensagens da rota:', error);
    return { success: false, hasFuzzyAddresses: false, fuzzyList: [], messages: [] };
  }
}
