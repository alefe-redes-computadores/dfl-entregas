import assert from 'node:assert/strict';
import { planBeverageAutoDeductions } from '../../lib/stock-beverage-auto';
import { buildBeverageStockReview, beverageAutoHandled } from '../../lib/stock-beverage-reconciliation';
const prod = (id: string, name: string) => ({ id, name, unit: 'un', active: true, current_quantity: 24 }) as never;
const coca1 = prod('p1', 'Coca-Cola 1L'), coca2 = prod('p2', 'Coca-Cola 2L');
const order = (drinks: string, extra: object = {}) => ({ id: 'd1', origin: 'loja', drinks, completed: true, created_at: '2026-12-19T23:50:00.000Z', completed_at: '2026-12-21T15:00:00.000Z', ...extra }) as never;
const apply = (drafts: any[], list: any[]) => [...list, ...drafts.map(d => ({ ...d, balance_before: 0, balance_after: 0 }))];
let mov: any[] = [];
const plan = (d: any, products = [coca1, coca2]) => planBeverageAutoDeductions([d], products, mov);

// efetivação: 1 Coca 1L → uma baixa de 1
let d1 = plan(order('Coca 1L'));
assert.equal(d1.length, 1); assert.equal(d1[0].type, 'saida'); assert.equal(d1[0].quantity, 1); assert.equal(d1[0].product_id, 'p1');
assert.ok(d1[0].id.startsWith('bev-auto:d1:p1:'), 'id de operação determinístico');
mov = apply(d1, mov);
// replay / reimportação / toque duplo: nada novo
assert.equal(plan(order('Coca 1L')).length, 0);
// edição para duas → só a diferença
const edit = plan(order('2x Coca 1L')); assert.equal(edit.length, 1); assert.equal(edit[0].quantity, 1); assert.equal(edit[0].type, 'saida');
mov = apply(edit, mov); assert.equal(plan(order('2x Coca 1L')).length, 0);
// cancelamento / reabertura: reverte uma única vez o total (2)
const cancel = plan(order('2x Coca 1L', { completed: false })); assert.equal(cancel.length, 1); assert.equal(cancel[0].type, 'entrada'); assert.equal(cancel[0].quantity, 2);
mov = apply(cancel, mov); assert.equal(plan(order('2x Coca 1L', { completed: false })).length, 0, 'reversão não repete');
// edição trocando produto: reverte o antigo e baixa o novo
mov = []; mov = apply(plan(order('Coca 1L')), mov);
const swap = plan(order('Coca 2L')); assert.deepEqual(swap.map((x: any) => [x.product_id, x.type]).sort(), [['p1', 'entrada'], ['p2', 'saida']]);
// aliases e volumes
mov = []; for (const t of ['Coca-Cola 1 litro', 'coca 1000 ml', 'COCA 1L']) assert.equal(plan(order(t))[0]?.product_id, 'p1', t);
assert.equal(plan(order('Coca 2L'))[0].product_id, 'p2', '2L nunca vira 1L');
// desconhecido, ambíguo e catálogo vazio: nada
assert.equal(plan(order('Fanta Uva 2L')).length, 0);
assert.equal(plan(order('Coca 1L'), [coca1, prod('p9', 'Coca Cola 1 litro')]).length, 0, 'ambíguo não baixa');
assert.equal(plan(order('Coca 1L'), []).length, 0);
// pedido anterior à ativação não é tocado; cancelado do Site também não baixa
assert.equal(plan(order('Coca 1L', { completed_at: '2026-12-10T10:00:00.000Z' })).length, 0);
assert.equal(plan(order('Coca 1L', { developer_test: true })).length, 0);
// duas fontes (2 aparelhos) com movimentos já gravados por outro: não duplica
mov = [{ id: 'bev-auto:d1:p1:1', product_id: 'p1', type: 'saida', quantity: 1, source_kind: 'delivery_beverage_auto', source_delivery_ids: ['d1'] }];
assert.equal(plan(order('Coca 1L')).length, 0);
// a revisão manual não repete pedidos já tratados automaticamente
const rev = buildBeverageStockReview([order('Coca 1L')], [coca1], [], [], new Date('2026-12-23T12:00:00Z'));
assert.equal(rev.suggestions.length, 0, 'sem baixa em duplicidade pela revisão manual');
console.log('stock-beverage-auto OK');

// Aceitação do caderno com o planejador canônico de saldo (planStockMovement): 24 → 23 → 23 → 22 → 24
import { planStockMovement } from '../../lib/stock-mutation-plan';
{
  let product: any = { id: 'p1', name: 'Coca-Cola 1L', unit: 'un', active: true, current_quantity: 24, minimum_quantity: 0 };
  let records: any[] = [];
  const run = (d: any) => {
    for (const draft of planBeverageAutoDeductions([d], [product], records)) {
      if (records.some(r => r.id === draft.id)) continue; // id existente = no-op (transação)
      const plan = planStockMovement(product, draft as never, '2026-12-21T15:00:00.000Z');
      product = plan.changed; records = [...records, plan.record];
    }
    return product.current_quantity;
  };
  assert.equal(run(order('Coca 1L')), 23, 'pedido efetivado');
  assert.equal(run(order('Coca 1L')), 23, 'replay');
  assert.equal(run(order('2x Coca 1L')), 22, 'edição para dois');
  assert.equal(run(order('2x Coca 1L', { completed: false })), 24, 'cancelamento/reabertura');
  assert.equal(run(order('2x Coca 1L', { completed: false })), 24, 'reversão única');
  assert.ok(records.every(r => r.source_kind === 'delivery_beverage_auto' && r.source_delivery_ids[0] === 'd1'), 'auditoria: origem e pedido');
  // E13: venda sem saldo registrado baixa mesmo assim, uma única vez
  product = { ...product, current_quantity: 0 }; records = [];
  assert.equal(run(order('Coca 1L')), -1, 'venda deixa o saldo negativo');
  assert.equal(run(order('Coca 1L')), -1, 'sem baixa repetida');
  assert.equal(records.length, 1);
  // cancelamento devolve a unidade
  assert.equal(run(order('Coca 1L', { completed: false })), 0, 'reversão a partir do negativo');
}
console.log('stock-beverage-auto acceptance OK');

// Mudança de catálogo com pedido ainda efetivado não reverte estoque em massa
{
  const applied = [{ id: 'bev-auto:d1:p1:1', product_id: 'p1', type: 'saida', quantity: 1, source_kind: 'delivery_beverage_auto', source_delivery_ids: ['d1'] }] as never[];
  const deactivated = { ...(coca1 as any), active: false };
  assert.equal(planBeverageAutoDeductions([order('Coca 1L')], [deactivated, coca2], applied).length, 0, 'produto desativado não reverte');
  assert.equal(planBeverageAutoDeductions([order('Coca 1L')], [coca1, prod('p9', 'Coca Cola 1 litro')], applied).length, 0, 'nome ambíguo não reverte');
  // cancelamento real continua revertendo mesmo com produto desativado
  const cancelled = planBeverageAutoDeductions([order('Coca 1L', { completed: false })], [deactivated], applied);
  assert.equal(cancelled.length, 1); assert.equal(cancelled[0].type, 'entrada');
  console.log('stock-beverage-auto catalog-change OK');
}

 // ONE: timestamps with offset on either side of activation; malformed timestamps fail closed.
{
 const after=order('Coca 1L',{completed_at:'2026-12-19T21:00:00-03:00'});
 const before=order('Coca 1L',{completed_at:'2026-12-20T02:59:59+03:00'});
 assert.equal(beverageAutoHandled(after),true);
 assert.equal(beverageAutoHandled(before),false);
 const bad=['9999','2026-12-21','2026-12-21T00:00:00','2026-12-32T00:00:00Z','2026-12-21T24:00:00Z'];
 for(const completed_at of bad)assert.equal(beverageAutoHandled(order('Coca 1L',{completed_at})),false);
 const products=[coca1,coca2];
 assert.equal(planBeverageAutoDeductions([after],products,[]).length,1);
 assert.equal(planBeverageAutoDeductions([before],products,[]).length,0);
 const auto=planBeverageAutoDeductions([after],products,[]) as never[];
 for(const completed_at of [...bad,'2026-12-20T02:59:59+03:00']){
   assert.equal(planBeverageAutoDeductions([order('Coca 1L',{completed_at})],products,auto).length,0,'timestamp correction alone cannot reverse');
 }
 const manual=[{id:'beverage-review:2026-12-19:p1',source_kind:'delivery_beverage_review',source_delivery_ids:['d1'],product_id:'p1',type:'saida',quantity:1}] as never[];
 assert.equal(planBeverageAutoDeductions([after],products,manual).length,0,'manual receipt prevents automatic duplicate');
 const review=buildBeverageStockReview([before],products,auto,[],new Date('2026-12-23T12:00:00Z'));
 assert.equal(review.suggestions.length,0,'auto receipt prevents manual duplicate after date correction');
 const reviewManual=buildBeverageStockReview([before],products,manual,[],new Date('2026-12-23T12:00:00Z'));
 assert.equal(reviewManual.suggestions.length,0,'manual receipt follows delivery identity');
 const newProduct=buildBeverageStockReview([order('Coca 2L')],products,manual,[],new Date('2026-12-23T12:00:00Z'));
 assert.equal(newProduct.suggestions[0]?.product.id,'p2','new product with manual history remains in human review');
 console.log('ONE beverage timestamp and receipt boundary OK');
}

import { siteOrderDrinksFromPayload, siteOrderItemsFromPayload } from '../../lib/integration/site-order';
{
 const child={id:'lanche',name:'Lanche',category:'tradicionais',quantity:4,origin:'included_in_bundle'};
 const linked={id:'fanta-1l',name:'Fanta 1L',category:'bebidas',quantity:2,origin:'included_in_bundle'};
 const line={id:'combo',name:'Combo + Fanta 1L',category:'combos',quantity:2,compositionSnapshotVersion:2,compositionMissingCount:1,components:[child]};
 const catalog=[prod('f1','Fanta 1L')];
 const delivery=(raw:any)=>order(siteOrderDrinksFromPayload([raw]),{source_system:'dfl_site',site_order_commercial:{items:siteOrderItemsFromPayload([raw])}});
 const uncertain=delivery(line);
 assert.equal(siteOrderDrinksFromPayload([line]),'');
 assert.equal(planBeverageAutoDeductions([uncertain],catalog,[]).length,0);
 const report=buildBeverageStockReview([uncertain],catalog,[],[],new Date('2026-12-23T12:00:00Z'));
 assert.equal(report.unresolved.length,1);
 const proven=delivery({...line,compositionMissingCount:0,components:[child,linked]});
 const result=planBeverageAutoDeductions([proven],catalog,[]);
 assert.equal(result.length,1);assert.equal(result[0].quantity,2);
 const receipts=apply(result,[]);
 assert.equal(planBeverageAutoDeductions([proven],catalog,receipts).length,0);
 assert.equal(planBeverageAutoDeductions([uncertain],catalog,receipts).length,0,'unknown composition is not authority to reverse previous physical movement');
 assert.equal(planBeverageAutoDeductions([delivery({...line,compositionMissingCount:0})],catalog,receipts)[0].type,'entrada','confirmed removal reverses once');
 assert.equal(siteOrderDrinksFromPayload([{...line,category:'bebidas',name:'Fanta 1L',components:[]}]),'2x FANTA 1L');
 assert(siteOrderDrinksFromPayload([{...line,compositionSnapshotVersion:undefined}]).includes('FANTA'),'legacy compatibility');
 console.log('M01: confirmed stock, no inferred debit, uncertainty, replay and legacy PASS');
}
