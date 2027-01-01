const fs=require('fs');
const read=(p)=>fs.readFileSync(p,'utf8');
const files={
  identity:read('lib/customer-identity.ts'),
  parser:read('lib/ifood-order-parser.ts'),
  inbox:read('lib/delivery-inbox.ts'),
  analytics:read('lib/motoboy-analytics.ts'),
  nova:read('app/entregas/nova/page.tsx'),
  route:read('components/home/RouteAccordion.tsx'),
  confirmations:read('app/confirmacoes/page.tsx'),
  whatsapp:read('lib/whatsapp.ts'),
  acerto:read('app/motoboys/acerto/page.tsx'),
  routeUiStorage:read('lib/route-ui-storage.ts'),
};
const checks=[
 ['identidade exige nome exato e endereço igual sem conflito',files.identity.includes('exactName &&')&&files.identity.includes('sameAddress &&')&&files.identity.includes('!phoneConflict')],
 ['UI usa evidência canônica',(files.nova.includes('customerIdentityEvidence(customer, customerName') || files.nova.includes('customerIdentityEvidence(customer, activeCustomerName'))],
 ['mesmo endereço/nome diferente é revisão',files.nova.includes("kind: 'same_address'")],
 ['parser aceita iFood sem palavra ID',files.parser.includes('ifood(?:\\s+id)?')],
 ['pedido curto limitado ao dia',files.inbox.includes('já lançado nessa data') && files.inbox.includes('existingDay === incomingDay') && files.inbox.includes('draftDay || spDay(')],
 ['rota ativa persistida com armazenamento tolerante a falhas',files.route.includes('rememberOpenRouteId(route.id)')&&files.routeUiStorage.includes('dfl-active-operational-route-v1')],
 ['nova entrega recupera rota ativa',files.nova.includes('readActiveOperationalRouteId()')],
 ['seleção manual persiste rota com proteção',files.nova.includes('setRouteId(id); rememberActiveOperationalRouteId(id)')],
 ['acerto agrupa paradas dentro de cada rota',files.analytics.includes('dayRoutes.flatMap(route=>')&&files.analytics.includes('groupDeliveriesByStop(completedByRoute.get(route.id)||[])')&&files.analytics.includes('completedByRoute.get(delivery.route_id)')],
 ['taxa usa parada física e coleta confirmada na franquia sem duplicar adicional',files.analytics.includes('calculateMotoboyFee(motoboy.payment_rule,remunerableCount)')&&files.analytics.includes('const remunerableCount=physicalDeliveryCount+includedCollectionIds.length')&&files.analytics.includes('fixedQuotaCollectionIds(motoboy,vales)')&&files.analytics.includes("item.direction==='addition'&&!includedCollectionSet.has(item.id)")],
 ['acerto carrega saldo anterior',files.acerto.includes('priorSettlement')],
 ['saldo anterior entra na matemática',files.analytics.includes('Math.round(retainedCash*100)+Math.round(priorStoreCredit*100)+Math.round(excessDeductions*100)-Math.round(liquidFee*100)-Math.round(priorMotoboyCredit*100)')],
 ['WhatsApp explicita mesma parada',files.whatsapp.includes("'pedido':'pedidos'} / mesma parada")],
 ['dinheiro usa motor financeiro central V3C',files.whatsapp.includes("routeCashFlow(deliveries, route.change_money, 'initial_fund_only')")],
 ['Central ordena por completed_at',files.confirmations.includes("deliveryA?.completed_at")],
 ['Central possui código inválido',files.confirmations.includes('markInvalidCode')],
 ['código inválido limpa memória',files.confirmations.includes('last_confirmation_code:undefined')],
 ['código confirmado reaprende memória',files.confirmations.includes('last_confirmation_code:code')],
];
let fail=0;
for(const [name,ok] of checks){console.log(`${ok?'OK':'ERRO'}: ${name}`);if(!ok)fail++;}
if(fail){console.error(`\n${fail} contrato(s) falharam.`);process.exit(1);}
console.log('\nOPERAÇÃO V3B: contratos estáticos OK');
