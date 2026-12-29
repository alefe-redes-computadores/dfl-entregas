'use strict';
// DS23 (dono, 29/12/2026): cancelar não é excluir; estoque só se recuperável; dinheiro e motoboy preservados.
const assert=require('node:assert/strict'),load=require('./helpers/load-ts.cjs');
const C=load('lib/operation/order-cancellation.ts');
const {isCancelledSiteDelivery}=load('lib/integration/site-order.ts');
const {activeRouteDeliveries,courierDeliveries}=load('lib/route-closure-eligibility.ts');
const {routeCashFlow}=load('lib/route-cash-flow.ts');
const {planBeverageAutoDeductions}=load('lib/stock-beverage-auto.ts');
const {reportOrderStatus}=load('lib/reports/report-order-status.ts');
const {hasPendingRefund}=load('lib/operation/redelivery-closure.ts');

const actor={uid:'u1',name:'Loja'},at='2026-12-29T20:00:00.000Z';
const order=(extra={})=>({id:'d1',route_id:'r1',origin:'loja',value:30,payment_method:'dinheiro',completed:false,drinks:'Coca 1L',created_at:'2026-12-29T18:00:00.000Z',address_string:'Rua A, 1',...extra});
const cancel=(d,input={})=>({...d,...C.cancelOrder(d,{reason:'Cliente desistiu',...input},actor,at)});

// Antes de entregar: sai das filas e das cobranças; o registro fica.
const open=cancel(order());
assert.equal(open.id,'d1');assert.equal(open.order_cancellation.by_name,'Loja');assert.equal(open.order_cancellation.at,at);
assert.equal(isCancelledSiteDelivery(open),true);assert.equal(activeRouteDeliveries([open]).length,0);
assert.equal(courierDeliveries([open]).length,0,'não entregue não gera pagamento');
assert.equal(routeCashFlow([open]).cashOrders.length,0);
assert.equal(reportOrderStatus(open),'Cancelado');
assert.equal(open.order_cancellation.settlement,'unpaid');
assert.throws(()=>cancel(open),/já está cancelado/);
assert.throws(()=>cancel(order(),{reason:' '}),/motivo/);
assert.throws(()=>cancel(order({source_system:'dfl_site'})),/no Site/);

// Depois de entregue: o motoboy mantém o ganho e o dinheiro em mãos; estorno fica pendente, nada é devolvido.
const delivered=order({completed:true,completed_at:'2026-12-29T19:00:00.000Z',is_paid:true,payment_state:'paid',completion_receipt_at:'2026-12-29T19:00:00.000Z'});
assert.throws(()=>cancel(delivered),/voltaram/);
const after=cancel(delivered,{stockRecovered:false});
assert.equal(after.completed,true);assert.equal(after.is_paid,true,'recebimento preservado');
assert.equal(after.order_cancellation.settlement,'refund_pending');assert.equal(after.order_cancellation.pending_cents,3000);
assert.equal(hasPendingRefund(after),true);
assert.equal(activeRouteDeliveries([after]).length,0,'não é venda');
assert.equal(courierDeliveries([after]).length,1,'serviço prestado continua remunerado');
const settled={...after,...C.settleCancellationRefund(after,{amountCents:3000,method:'pix'},at)};
assert.equal(settled.order_cancellation.settlement,'refunded');assert.equal(hasPendingRefund(settled),false);
assert.throws(()=>C.settleCancellationRefund(settled,{amountCents:1,method:'pix'},at));
assert.equal(cancel(delivered,{stockRecovered:true,agreement:'Fica de crédito'}).order_cancellation.settlement,'kept_by_agreement');

// Estoque: devolve uma única vez e só o que voltou.
const product={id:'p1',name:'Coca-Cola 1L',unit:'un',active:true,current_quantity:10};
const sale=planBeverageAutoDeductions([delivered],[product],[]);
assert.equal(sale.length,1);const movements=sale.map(m=>({...m,balance_before:10,balance_after:9}));
assert.equal(planBeverageAutoDeductions([after],[product],movements).length,0,'não voltou: estoque fica como está');
const back=planBeverageAutoDeductions([cancel(delivered,{stockRecovered:true})],[product],movements);
assert.equal(back.length,1);assert.equal(back[0].type,'entrada');assert.equal(back[0].quantity,1);
assert.equal(planBeverageAutoDeductions([cancel(delivered,{stockRecovered:true})],[product],[...movements,...back]).length,0,'sem duplicar');
assert.equal(planBeverageAutoDeductions([open],[product],[]).length,0,'não entregue nunca movimentou');

// Site: cancelado depois de entregue mantém o motoboy; cadastro antigo sem horário não vira conclusão.
const site={...delivered,source_system:'dfl_site',site_order_status:'Cancelado',site_order_cancelled_at:'2026-12-29T19:30:00.000Z'};
assert.equal(C.cancellationChannel(site),'none');assert.equal(courierDeliveries([site]).length,1);
assert.equal(courierDeliveries([{...site,site_order_cancelled_at:'2026-12-29T18:30:00.000Z'}]).length,0,'cancelado antes da entrega');
assert.equal(courierDeliveries([{...site,completed_at:undefined}]).length,0);
assert.equal(C.cancellationChannel(order({source_system:'dfl_site',site_order_status:'Pronto'})),'site');

// Mensagens e link do cliente tratam o cancelamento feito no Entregas como cancelamento.
const core=load('lib/tracking/gate1/core.ts');
assert.equal(core.commerciallyCancelled(open),true);assert.equal(core.mayIssueNewTrackingGrant(open),false);
console.log('OK: DS23 cancelamento preserva histórico, dinheiro, motoboy e estoque');
