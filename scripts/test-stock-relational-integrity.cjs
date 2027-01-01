/** Integridade Compras × Estoque × Ligeiro (caso real do dono: Fanta com 5, compra vinculada que não subiu o saldo). Sintético, sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const lib=p=>require(path.join(root,p));
const {planStockSupplyLedger}=lib('lib/stock-supply-ledger.ts'),P=lib('lib/operation/stock-pending-entries.ts'),{stockBelowConfiguredMinimum}=lib('lib/stock.ts'),{ligeiroAttention}=lib('lib/operation/ligeiro-attention.ts');
const now='2026-12-26T18:00:00.000Z';
const product=(id,name,unit,current,minimum)=>({id,name,unit,category:'Bebidas',current_quantity:current,minimum_quantity:minimum,ideal_quantity:minimum*2,active:true,created_at:now,updated_at:now});
const purchase=(id,status,items,extra={})=>({id,status,occurred_at:now,created_at:now,updated_at:now,supplier:'Fornecedor teste',items,products_amount:0,total_amount:0,...extra});
const line=(pid,quantity,unit,extra={})=>({id:'item-'+pid,name:'nome digitado diferente',stock_product_id:pid,quantity,unit,...extra});
const attention=(products,supplies)=>ligeiroAttention({deliveries:[],routes:[],products,supplies,movements:[],dateKey:'2026-12-26',nowMs:Date.parse(now)});
for(const [unit,start,min,bought,factor] of [['un',5,10,12,12],['kg',2,8,10.5,3.5],['L',1,6,8,2],['pct',3,5,4,1]]){
  const fanta=product('p1','Fanta',unit,start,min);
  const supply=purchase('s1','recebido',[line('p1',bought,unit,{purchase_quantity:bought/factor,conversion_quantity:factor,purchase_unit:'fardo'})]);
  // Recebida e não lançada: o saldo não muda, o alerta continua e o Ligeiro diz o porquê e leva ao lançamento.
  assert.ok(stockBelowConfiguredMinimum(fanta));
  const waiting=P.lowProductsAwaitingPosting([fanta],[supply]);
  assert.equal(waiting.length,1);assert.equal(waiting[0].entry.received,bought);
  const alert=attention([fanta],[supply]).find(x=>x.signal.id==='compra-fora-do-saldo');
  assert.equal(alert.href,'/abastecimentos/detalhes?id=s1&lancar=1');
  assert.deepEqual(P.diagnoseStockEntries([supply],[]),[{supplyId:'s1',kind:'aguardando_lancamento'}]);
  // Lançamento: saldo único, por identidade do produto (o nome digitado não importa).
  const plan=planStockSupplyLedger(supply,new Map([['p1',fanta]]),'integrate',now);
  const after=plan.changed[0];
  assert.equal(after.current_quantity,start+bought);assert.ok(!stockBelowConfiguredMinimum(after));
  const posted={...supply,status:'conferido',stock_integrated_at:now};
  assert.equal(P.lowProductsAwaitingPosting([after],[posted]).length,0);
  assert.ok(!attention([after],[posted]).some(x=>x.signal.id==='compra-fora-do-saldo'));
  assert.deepEqual(P.diagnoseStockEntries([posted],plan.records),[]);
  assert.deepEqual(P.diagnoseStockEntries([posted],[]),[{supplyId:'s1',kind:'lancada_sem_movimento'}]);
  // Reprocessar gera os mesmos movimentos (mesmo identificador) e a compra integrada não entra de novo.
  assert.deepEqual(planStockSupplyLedger(supply,new Map([['p1',fanta]]),'integrate',now).records.map(r=>r.id),plan.records.map(r=>r.id));
  // Cancelar/corrigir: estorno devolve exatamente o saldo anterior.
  assert.equal(planStockSupplyLedger(posted,new Map([['p1',after]]),'reverse',now).changed[0].current_quantity,start);
  assert.deepEqual(P.diagnoseStockEntries([{...posted,stock_reversed_at:now}],[]),[]);
}
// Compra ainda não recebida: não soma, não oferece lançamento e informa que está a caminho.
const low=product('p1','Fanta','un',5,10);
for(const status of ['solicitado','em_compra']){
  const entry=P.pendingStockEntries([purchase('s2',status,[line('p1',12,'un')])]).get('p1');
  assert.deepEqual([entry.received,entry.ordered],[0,12]);
  assert.match(P.pendingEntryText(entry,'un'),/ainda não recebidos/);
  assert.equal(P.lowProductsAwaitingPosting([low],[purchase('s2',status,[line('p1',12,'un')])]).length,0);
}
// Reposição insuficiente: o alerta segue com a quantidade real.
const partial=planStockSupplyLedger(purchase('s3','recebido',[line('p1',3,'un')]),new Map([['p1',low]]),'integrate',now).changed[0];
assert.equal(partial.current_quantity,8);assert.ok(stockBelowConfiguredMinimum(partial));
// Unidade incompatível e item sem vínculo nunca entram em silêncio.
assert.throws(()=>planStockSupplyLedger(purchase('s4','recebido',[line('p1',1,'kg')]),new Map([['p1',low]]),'integrate',now),/Unidade incompatível/);
assert.equal(P.diagnoseStockEntries([purchase('s5','recebido',[{id:'x',name:'Fanta',quantity:1,unit:'un'}])],[])[0].kind,'sem_vinculo');
// As telas levam ao lançamento; o saldo continua sendo uma só autoridade.
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
for(const [f,needle] of [['app/abastecimentos/detalhes/page.tsx',"params.get('lancar')==='1'"],['app/abastecimentos/novo/page.tsx',"'&lancar=1'"],['app/abastecimentos/editar/page.tsx','stockPostingHref(supply.id)'],['app/estoque/page.tsx','pendingEntryText(pending,product.unit)'],['components/operation/OperationalNotifications.tsx','lowProductsAwaitingPosting(products,supplies)']])
  assert.ok(read(f).includes(needle),f);
console.log('Estoque relacional: compra recebida fica visível até o lançamento; 5 + 12 = 17, uma única vez, com estorno exato.');
assert.ok(require('node:fs').readFileSync(require('node:path').join(__dirname,'../app/estoque/page.tsx'),'utf8').includes('<PendingStockPurchases'),'diagnóstico de compras fora do saldo visível no Estoque');

// Pendência de qualquer mês aparece; lançada ou estornada não volta.
const open=P.pendingStockPurchases([
  {id:'antiga',status:'conferido',occurred_at:'2026-11-28',items:[{id:'i',stock_product_id:'p',quantity:1}]},
  {id:'nova',status:'recebido',occurred_at:'2026-12-26',items:[{id:'i',quantity:1}]},
  {id:'lancada',status:'conferido',occurred_at:'2026-12-20',stock_integrated_at:'2026-12-20',items:[{id:'i',stock_product_id:'p',quantity:1}]},
  {id:'estornada',status:'recebido',occurred_at:'2026-12-21',stock_reversed_at:'2026-12-22',items:[{id:'i',stock_product_id:'p',quantity:1}]},
]);
assert.deepStrictEqual(open.map(item=>[item.supply.id,item.note]),[['nova','Falta vincular produtos'],['antiga','Registro antigo: estoque não atualizado']]);

// R28: mesma população aberta e mesmo saldo comprometido do planejamento.
const shopping=lib('lib/stock-shopping.ts');
for(const status of ['solicitado','em_compra','recebido']){
 const s=purchase('r28-'+status,status,[line('p1',30,'un')]);
 assert.equal(shopping.isOpenStockPurchase(s),true);
 assert.equal(shopping.committedStockQuantityMap([s]).get('p1'),30);
 const a=attention([low],[s]);
 assert.ok(a.some(v=>v.signal.message.includes('compra aberta')||v.signal.message.includes('compra fora do estoque')));
 assert.ok(!a.some(v=>v.signal.message.includes('Comece por Fanta')));
 assert.equal(shopping.isOpenStockPurchase({...s,stock_integrated_at:now}),false);
 assert.equal(shopping.committedStockQuantityMap([{...s,stock_reversed_at:now}]).size,0);
}
console.log('R28: estados e compromisso de compra preservados.');
