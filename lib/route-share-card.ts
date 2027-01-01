import { neighborhoodForReport } from '@/lib/operation/neighborhood-intelligence';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { redeliveryFeeDueCents, deriveDeliveryPaymentState, hasDirectPaymentPending, isPlatformManagedPayment, platformPaid } from '@/lib/delivery-finance';
import type { Delivery, Route } from '@/types';
import { routeOrganizationLabel } from '@/lib/whatsapp';
import { groupDeliveriesByStop } from '@/lib/route-stops';
import { routeStartedAt } from '@/lib/operational-time';
import { firstValidTimestamp } from '@/lib/reports/time';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { cardMachineLabel, changeFundLines, countLabel } from '@/lib/document-language';
import { routeCashFlow } from '@/lib/route-cash-flow';
import { paintDflBrand, paintFittedText, roundedCanvasPath } from '@/lib/share-card-brand';
import { aggregateRouteBeverages } from '@/lib/operation/route-beverage-checklist';
import { deliverySplitStatus } from '@/lib/delivery-payment-split';
import { orderConfirmationCode } from '@/lib/operation/ifoodOrderCode';
import { driverStopCollectionLabel } from '@/lib/operation/driver-message-policy';

export type RouteShareCard = { dataUrl: string; usedRealMap: boolean };

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('Mapa estático indisponível'));
  image.src = src;
});

// Nunca geocodificar endereços incompletos para produzir uma imagem que parece precisa.
// Só utilizamos o mapa quando TODAS as paradas e a loja têm coordenadas explícitas.
function coordinates(value: string): string | null {
  const match = value.trim().match(/^(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? `${lat},${lng}` : null;
}

function staticMapUrl(origin: string | null, stopCoordinates: Array<string | null>): string {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
  const points = [origin, ...stopCoordinates].map((point) => point ? coordinates(point) : null);
  if (!key || !stopCoordinates.length || points.some(point => !point)) return '';
  const params = new URLSearchParams({ size: '640x640', scale: '2', maptype: 'roadmap', key });
  params.append('markers', `color:0x22c55e|label:L|${points[0]}`);
  points.slice(1, 21).forEach((point, index) => params.append('markers', `color:0x0ea5e9|label:${index < 9 ? index + 1 : String.fromCharCode(56 + index)}|${point}`));
  // Não desenhar linhas retas fingindo que representam ruas ou a rota percorrida.
  return `https://maps.googleapis.com/maps/api/staticmap?${params.toString()}`;
}

function roundBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  roundedCanvasPath(ctx, x, y, w, h, r);
  ctx.fill();
}

export async function buildRouteShareCard(
  route: Route,
  deliveries: Delivery[],
  storeAddress: string,
  explicitCoordinates?: { origin?: string | null; stops?: Record<string, string | null> },
  ifoodConfirmationMode: 'store' | 'motoboy' = 'store',
  messageDetailMode: 'compact' | 'guided' = 'compact',
): Promise<RouteShareCard> {
  const groups = groupDeliveriesByStop(deliveries);
  const origin = explicitCoordinates?.origin || coordinates(storeAddress);
  const points = groups.map(group => explicitCoordinates?.stops?.[group.representative.id] || coordinates(group.representative.address_string || ''));
  const mapUrl = staticMapUrl(origin, points);
  let map: HTMLImageElement | null = null;
  if (mapUrl) {
    try { map = await loadImage(mapUrl); } catch { /* Sem mapa confiável: priorizar dados operacionais. */ }
  }
  const paid = deliveries.filter(item => deriveDeliveryPaymentState(item) === 'paid').length;
  // Uma única leitura do que falta cobrar (mistos repartidos por forma): nenhum pedido entra duas vezes.
  const feeOf = (items: readonly Delivery[]) => items.filter(item => !isAwaitingRedelivery(item)).flatMap(item => { const cents = redeliveryFeeDueCents(item); return cents ? [{payment_method:'taxa_nova_entrega',amount:cents/100}] : []; });
  const chargesOf = (items: readonly Delivery[]) => [...feeOf(items), ...items.filter(item => !isAwaitingRedelivery(item) && hasDirectPaymentPending(item)).flatMap<{payment_method?:string|null;amount:number}>(item => {
    const split=deliverySplitStatus(item);
    if(split?.valid)return [{payment_method:'dinheiro',amount:split.cashCents/100},{payment_method:'cartao',amount:split.cardCents/100},{payment_method:'pix',amount:split.pixCents/100}].filter(part=>part.amount>0);
    return [{payment_method:item.payment_method,amount:Math.max(0,Number(item.customer_charge ?? item.value)||0)}];
  })];
  const charges = chargesOf(deliveries);
  const methodOf = (method?: string | null) => method === 'pix' ? 'pix' : method === 'dinheiro' ? 'cash' : !method ? 'other' : /cart[aã]o|cartao|cr[eé]dito|d[eé]bito/i.test(method) ? 'card' : 'other';
  const byMethod = (kind: string) => charges.filter(part => methodOf(part.payment_method) === kind);
  const sum = (parts: readonly {amount:number}[]) => parts.reduce((total, part) => total + Math.round(part.amount * 100), 0) / 100;
  // Previsão do que ainda falta cobrar nesta rota; não é confirmação de recebimento.
  const receivableTotal = sum(charges);
  const pendingPix = byMethod('pix'), cardOrders = byMethod('card');
  const platformCount = deliveries.filter(item => deriveDeliveryPaymentState(item) === 'platform_managed').length;
  const money = (value: number) => value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pendingCodes=deliveries.filter(item=>item.origin==='ifood'&&!orderConfirmationCode(item.confirmation_code)).length;
  const ifoodOrders = deliveries.filter(item => item.origin === 'ifood');
  const driverConfirmsIfood = ifoodConfirmationMode === 'motoboy' && ifoodOrders.length > 0;
  const detailedIfoodInstructions = driverConfirmsIfood && messageDetailMode === 'guided';
  const beverageReview=aggregateRouteBeverages(deliveries.map(item=>({id:item.id,name:item.customer_name||'Cliente',drinks:item.drinks||''})));
  const drinks=beverageReview.items.slice(0,7).map(item=>`Conferir ${item.qty}× ${item.name}`);
  if(beverageReview.items.length>7)drinks.push(`+ ${beverageReview.items.length-7} tipos na mensagem completa`);
  if(beverageReview.unknown.length)drinks.push(`Conferir bebidas de ${countLabel(beverageReview.unknown.length,'pedido','pedidos')} no texto`);
  const drinkUnits = beverageReview.items.reduce((total, item) => total + item.qty, 0);
  // Mesmo motor e mesma política da conferência de saída na tela.
  const changeFlow = routeCashFlow(deliveries, route.change_money, 'initial_fund_only');
  const changeLines = changeFundLines(changeFlow.initialCash, changeFlow.requiredChange, changeFlow.plannedPixChange, money);

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível.');
  // Desenho em duas passagens: primeiro se mede, depois se pinta numa tela da altura exata.
  const ops: Array<() => void> = [];
  const text = (value: string, x: number, y: number, font = '600 26px Figtree, Arial', color = '#e5e7eb', max = 900, align: CanvasTextAlign = 'left') => {
    ops.push(() => { ctx.font = font;ctx.fillStyle = color;ctx.textAlign = align;ctx.fillText(paintFittedText(ctx, value, max), x, y);ctx.textAlign = 'left'; });
  };
  const box = (x: number, y: number, w: number, h: number, r: number, color: string) => { ops.push(() => roundBox(ctx, x, y, w, h, r, color)); };

  text('DFL ENTREGAS', 165, 87, '700 27px Figtree, Arial', '#34d399');
  text('Checklist de saída', 165, 123, '600 23px Figtree, Arial', '#94a3b8');
  text(route.name || 'Rota', 54, 219, '700 67px Figtree, Arial', '#ffffff');
  text(route.motoboy_name?.trim() || 'Motoboy a definir', 56, 265, '600 29px Figtree, Arial', '#cbd5e1', 970);
  const departure = firstValidTimestamp(routeStartedAt(route));
  const zone = 'America/Sao_Paulo';
  const now = new Date();
  text(`${now.toLocaleDateString('pt-BR', { timeZone: zone, day: 'numeric', month: 'long' })} · ${now.toLocaleTimeString('pt-BR', { timeZone: zone, hour: '2-digit', minute: '2-digit' })}${departure ? ' · saída ' + departure.toLocaleTimeString('pt-BR', { timeZone: zone, hour: '2-digit', minute: '2-digit' }) : ''}`, 56, 302, '600 23px Figtree, Arial', '#7b929c');

  let y = 330;
  const tiles: Array<[number, string]> = [[deliveries.length, deliveries.length === 1 ? 'Pedido' : 'Pedidos'], [groups.length, groups.length === 1 ? 'Parada' : 'Paradas'], ...(drinkUnits ? [[drinkUnits, drinkUnits === 1 ? 'Bebida' : 'Bebidas'] as [number, string]] : [])];
  const tileWidth = (984 - (tiles.length - 1) * 16) / tiles.length;
  tiles.forEach(([value, label], index) => {
    const x = 48 + index * (tileWidth + 16);
    box(x, y, tileWidth, 118, 20, '#13242a');
    text(String(value), x + tileWidth / 2, y + 58, '700 40px Figtree, Arial', '#ffffff', tileWidth - 20, 'center');
    text(label, x + tileWidth / 2, y + 94, '600 22px Figtree, Arial', '#94a3b8', tileWidth - 20, 'center');
  });
  y += 136;

  const methodRows = ([['Dinheiro', 'cash'], ['Maquininha', 'card'], ['Pix', 'pix'], ['Forma a confirmar', 'other']] as const)
    .map(([label, kind]) => [label, byMethod(kind)] as const).filter(([, parts]) => parts.length);
  const notes = [paid ? `${paid} ${paid === 1 ? 'pedido já pago' : 'pedidos já pagos'}` : '', platformCount ? `${platformCount} pela plataforma` : ''].filter(Boolean).join(' · ');
  const valuesHeight = (charges.length ? 148 + methodRows.length * 46 : 90) + (notes ? 48 : 0);
  box(48, y, 984, valuesHeight, 24, '#13292c');
  if (charges.length) {
    text('A receber nesta rota · previsto', 76, y + 44, '600 23px Figtree, Arial', '#94a3b8');
    text(`R$ ${money(receivableTotal)}`, 76, y + 108, '700 52px Figtree, Arial', '#fbbf24', 930);
    methodRows.forEach(([label, parts], index) => {
      const rowY = y + 160 + index * 46;
      text(label, 76, rowY, '600 25px Figtree, Arial', '#cbd5e1', 500);
      text(`R$ ${money(sum(parts))}`, 1004, rowY, '650 27px Figtree, Arial', '#f8fafc', 380, 'right');
    });
  } else text('Nada a cobrar na entrega', 76, y + 56, '650 30px Figtree, Arial', '#f8fafc');
  if (notes) text(notes, 76, y + valuesHeight - 24, '600 23px Figtree, Arial', '#6ee7b7', 930);
  y += valuesHeight + 54;

  if (map) {
    const mapY = y - 30;
    ops.push(() => { ctx.save();ctx.beginPath();roundedCanvasPath(ctx, 48, mapY, 984, 300, 24);ctx.clip();ctx.drawImage(map, 48, mapY, 984, 300);ctx.restore(); });
    y += 320;
  }
  text('Ordem das entregas', 54, y, '700 30px Figtree, Arial', '#f8fafc');
  text(routeOrganizationLabel(deliveries,route.id), 54, y + 36, '600 22px Figtree, Arial', '#7dd3fc', 970);
  y += 62;
  if (deliveries.some(d=>d.is_urgent)) { text('URGÊNCIAS: conferir a sequência indicada', 54, y, '600 22px Figtree, Arial', '#fbbf24'); y += 34; }

  text('Saída da loja', 136, y + 30, '650 24px Figtree, Arial', '#94a3b8', 890);
  y += 44;
  let skipped = 0;
  groups.forEach((group, index) => {
    if (y > 7000) { skipped += 1; return; }
    const stop = group.representative;
    const pendingCharges = chargesOf(group.deliveries);
    const names = [...new Set(group.deliveries.map(item => item.customer_name || '').filter(Boolean))];
    const neighborhood = neighborhoodForReport(canonicalizeOperationalAddress(stop.address_string || '').neighborhood) || stop.address_string || 'Destino';
    const drink = group.deliveries.map(item => item.drinks?.trim()).filter(Boolean).join(' + ');
    const label = pendingCharges.length ? driverStopCollectionLabel(pendingCharges) : group.deliveries.every(item=>deriveDeliveryPaymentState(item)==='paid') ? 'PAGO' : group.deliveries.every(isPlatformManagedPayment) ? (group.deliveries.every(platformPaid) ? 'PAGO PELA PLATAFORMA' : 'RECEBIMENTO PELA PLATAFORMA') : 'SEM COBRANÇA DIRETA';
    const status = (label.charAt(0) + label.slice(1).toLowerCase()).replace('r$', 'R$').replace('pix', 'Pix');
    const ids = new Set(group.deliveries.map(item => item.id));
    const cash = changeFlow.cashOrders.filter(item => ids.has(item.delivery.id) && item.requestedChange > 0);
    const changeLabel = cash.length ? `Receber R$ ${money(cash.reduce((t, i) => t + i.tenderedCash, 0))} · Troco R$ ${money(cash.reduce((t, i) => t + i.requestedChange, 0))}` : '';
    const origins=[...new Set(group.deliveries.map(d=>d.source_system==='dfl_site'?'Site':d.origin==='ifood'?'iFood':d.origin==='food99'?'99Food':d.origin==='keeta'?'Keeta':d.origin==='loja'||d.origin==='manual'?'Loja':''))].filter(Boolean).join(' · ');
    const orderCount = group.deliveries.length > 1 ? `${group.deliveries.length} PEDIDOS` : '';
    box(48, y + 6, 64, 62, 16, '#1c3140');
    text(String(index + 1).padStart(2, '0'), 80, y + 47, '700 28px Figtree, Arial', '#7dd3fc', 56, 'center');
    text(`${group.deliveries.some(d=>d.is_urgent)?'URGENTE · ':''}${neighborhood}`, 136, y + 34, '650 31px Figtree, Arial', '#f8fafc', 890);
    // O nome tem linha própria: nunca disputa espaço com o bairro.
    text(names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0] || 'Cliente', 136, y + 72, '600 26px Figtree, Arial', '#cbd5e1', 890);
    let line = y + 112;
    const add = (value: string, color: string, font = '600 24px Figtree, Arial') => { if (!value) return; text(value, 136, line, font, color, 890); line += 38; };
    add([orderCount, origins, status].filter(Boolean).join(' · '), pendingCharges.length ? '#fbbf24' : '#34d399', '600 25px Figtree, Arial');
    add(changeLabel, '#cbd5e1');
    add(drink ? `Bebida: ${drink}` : '', '#cbd5e1');
    // R88: cada pedido leva seu próprio ID e código; o que falta aparece uma vez, no próprio pedido.
    group.deliveries.filter(item => item.origin === 'ifood').forEach(item => {
      const id = String(item.ifood_id || '').replace(/\D/g, '');
      const codeLabel = String(orderConfirmationCode(item.confirmation_code) || '');
      const idLabel = id.length === 8 ? id : '';
      add([item.order_id ? `Pedido #${String(item.order_id).trim()}` : 'Pedido iFood', codeLabel ? `Código ${codeLabel}` : ''].filter(Boolean).join(' · '), '#cbd5e1');
      add([idLabel ? `ID: ${idLabel}` : 'ID do pedido pendente', codeLabel ? '' : 'pedir o código ao cliente'].filter(Boolean).join(' · '), idLabel && codeLabel ? '#94a3b8' : '#fbbf24', '600 22px Figtree, Arial');
    });
    y = line - 10;
    const dividerY = y;
    ops.push(() => { ctx.fillStyle = '#1f333b'; ctx.fillRect(48, dividerY, 984, 2); });
    y += 26;
  });
  if (skipped) {text(`+ ${skipped} ${skipped===1?'parada':'paradas'} — detalhes no texto enviado`, 54, y + 18, '600 25px Figtree, Arial', '#94a3b8');y += 48;}

  text('Retorno à loja', 136, y + 20, '650 24px Figtree, Arial', '#94a3b8', 890);
  y += 44;

  // Só pendências reais: nada de "sem pendências" ao lado de um ID que ainda falta.
  const requiredChecks = [pendingCodes > 0 ? `Pedir ${countLabel(pendingCodes,'código iFood','códigos iFood')} ao cliente` : '', pendingPix.length > 0 ? `${pendingPix.length} Pix a confirmar` : ''].filter(Boolean);
  const before = [...(cardOrders.length ? [cardMachineLabel(cardOrders.length)] : []), ...requiredChecks, ...drinks,
    ...(ifoodOrders.length ? (driverConfirmsIfood ? ['iFood: você confirma a entrega no portal', 'confirmacao-entrega-propria.ifood.com.br'] : ['iFood: colete o código e informe à loja, que confirma']) : []),
    // R85: orientações do portal só quando a confirmação cabe ao motoboy; código salvo no DFL não confirma.
    ...(detailedIfoodInstructions ? ['1. Peça o código de 4 dígitos ao cliente', '2. Confirme cada ID e código no portal iFood', 'Código salvo no DFL NÃO confirma no portal'] : [])];
  if (before.length || changeLines.length) {
    y += 34;
    // Mesma identidade do app: selo de raio, nome e contexto.
    const markY = y;
    ops.push(() => {
      ctx.fillStyle = '#12372c';ctx.beginPath();roundedCanvasPath(ctx, 54, markY - 34, 56, 56, 18);ctx.fill();
      ctx.strokeStyle = '#6ee7b7';ctx.lineWidth = 3.5;ctx.lineJoin = 'round';ctx.beginPath();
      [[85, -22], [70, -4], [81, -4], [79, 10], [94, -9], [83, -9], [85, -22]].forEach(([px, py], index) => index ? ctx.lineTo(px, markY + py) : ctx.moveTo(px, markY + py));
      ctx.stroke();
    });
    text('Ligeiro', 126, y - 10, '600 28px Figtree, Arial', '#6ee7b7');
    text('Antes de sair', 126, y + 20, '500 22px Figtree, Arial', '#94a3b8');
    y += 68;
    before.forEach(value => { text(value, 54, y, '600 25px Figtree, Arial', '#e2e8f0', 970); y += 40; });
    const short = changeFlow.plannedPixChange;
    if (short > 0) {
      y += 8;
      box(48, y, 984, 264, 22, '#2b2718');
      text('Atenção ao troco', 76, y + 48, '700 28px Figtree, Arial', '#fbbf24');
      ([['Fundo de troco', changeFlow.initialCash, '#f8fafc'], ['Troco previsto', changeFlow.requiredChange, '#f8fafc'], ['Faltam', short, '#fbbf24']] as const).forEach(([label, value, color], index) => {
        const rowY = y + 100 + index * 44;
        text(label, 76, rowY, '600 25px Figtree, Arial', color, 500);
        text(`R$ ${money(value)}`, 1004, rowY, '700 28px Figtree, Arial', color, 380, 'right');
      });
      text('Reforce o fundo ou combine o troco via Pix.', 76, y + 238, '600 23px Figtree, Arial', '#cbd5e1', 930);
      y += 264;
    } else changeLines.forEach(entry => { text(entry.text, 54, y, '600 25px Figtree, Arial', '#e2e8f0', 970); y += 40; });
  }

  canvas.height = Math.min(Math.max(830, y + 110), 8500);
  const bg = ctx.createLinearGradient(0, 0, 1080, canvas.height);
  bg.addColorStop(0, '#081b1c');bg.addColorStop(1, '#090d14');
  ctx.fillStyle = bg;ctx.fillRect(0, 0, 1080, canvas.height);
  ctx.fillStyle = '#10b981';ctx.fillRect(0, 0, 1080, 11);
  await paintDflBrand(ctx, 54, 48, 88);
  text('DFL  •  Confira antes de iniciar a rota', 540, canvas.height - 42, '600 22px Figtree, Arial', '#748891', 970, 'center');
  ops.forEach(paint => paint());
  return { dataUrl: canvas.toDataURL('image/png'), usedRealMap: Boolean(map) };
}
