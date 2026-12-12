const fs = require('fs');

const stops = fs.readFileSync('lib/route-stops.ts', 'utf8');
const store = fs.readFileSync('store/useAppStore.ts', 'utf8');
const card = fs.readFileSync('components/home/DeliveryCard.tsx', 'utf8');

const {nextRouteInsertionIndex}=require('./helpers/load-residual-pure.cjs').loadPure('lib/operation/route-sparse-order.ts');
const checks = [
  ['ordem visual respeita order_index', stops.includes('`order_index` é a autoridade final')],
  ['render não reparticiona urgentes', !stops.includes('return [...urgent, ...normal]')],
  ['urgente ainda entra primeiro automaticamente', store.includes('nextRouteInsertionIndex(delivery.is_urgent?minIndex:maxIndex,Boolean(delivery.is_urgent))') && nextRouteInsertionIndex(0,true)<0 && nextRouteInsertionIndex(-7,true)<-7 && nextRouteInsertionIndex(3)>3],
  ['lote urgente entra na frente da posição real', store.includes('nextRouteInsertionIndex(delivery.is_urgent?head:tail,Boolean(delivery.is_urgent))') && store.includes('routeHead.set(delivery.route_id, nextIndex)') && nextRouteInsertionIndex(nextRouteInsertionIndex(0,true),true)===-2],
  ['urgência sem trava automática e ordem manual persistente', store.includes('order_locked: delivery.order_locked === true && !delivery.is_urgent') && store.includes('manualMoveOverride?: boolean') && store.includes('options?.manualMoveOverride') && store.includes('keepPinnedStopPositions(pending, finalPendingIds)')],
  ['ordem manual usa rota exibida', card.includes('moveDeliveryToIndex(route.id, delivery.id, boundedTarget)')],
  ['setas móveis preservadas como fallback', card.includes('ArrowUp') && card.includes('ArrowDown') && card.includes('role="group" aria-label="Subir ou descer parada"') && !card.includes('onPointerDown={handleReorderPointerDown}')],
  ['filas virtuais não reordenam', card.includes("route.id !== 'rota-site-aguardando-confirmacao'")],
];

let failed = 0;
for (const [label, pass] of checks) {
  if (pass) console.log(`OK: ${label}`);
  else { console.error(`ERRO: ${label}`); failed += 1; }
}
if (failed) process.exit(1);
console.log('\nV13.3 ORDEM MISTA WHATSAPP/IFOOD/SITE: CONTRATOS OK');
