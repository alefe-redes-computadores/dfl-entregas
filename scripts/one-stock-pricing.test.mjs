import {registerHooks} from 'node:module'
import {test} from 'node:test'
import assert from 'node:assert/strict'
registerHooks({resolve(specifier,context,next){if(specifier.startsWith('@/'))return next(new URL('../'+specifier.slice(2)+'.ts',import.meta.url).href,context);return next(specifier,context)}})
const {buildStockPriceInsights}=await import('../lib/stock-pricing.ts')
const product={id:'p',name:'Produto fictício',unit:'un'}
const suppliers=[{id:'a',name:'Fornecedor'},{id:'b',name:'Fornecedor'}]
const purchase=(id,supplierId,price,extra=0,unit='un')=>({id,status:'recebido',supplier_id:supplierId,supplier:'Fornecedor',occurred_at:'2026-12-20T14:00:00Z',items:[{id:'line',stock_product_id:'p',unit,quantity:100,total_price:price*100}],products_amount:price*100,transport_amount:extra,other_costs:0,total_amount:price*100+extra})
test('confirmed comparable history retains unique supplier identities and landed costs',()=>{
 const [r]=buildStockPriceInsights([product],[purchase('1','a',.8,10),purchase('2','b',1.05),purchase('3','a',.001,0,'g')],suppliers)
 assert.equal(r.samples,2);assert.equal(r.suppliers.length,2);assert.equal(r.effectiveSuppliers.length,2)
 assert.ok(Math.abs(r.effectiveSuppliers[0].median-.9)<1e-9)
 assert.equal(r.effectiveSuppliers[0].key,'id:a');assert.equal(r.effectiveSuppliers[1].key,'id:b')
})
test('unreconciled totals and unknown supplier do not produce an effective comparison',()=>{
 const incomplete={...purchase('2','b',1.05),total_amount:200}
 const unknown={...purchase('3','',.5),supplier:''}
 const [r]=buildStockPriceInsights([product],[purchase('1','a',.8),incomplete,unknown],suppliers)
 assert.equal(r.samples,3);assert.equal(r.effectiveSuppliers.length,1);assert.equal(r.suppliers.length,2)
})

const {stepStockQuantity}=await import('../lib/stock-quantity.ts')
test('movement stepper follows selected kg/L, grams/ml or package, retaining four-decimal balance',()=>{
 assert.equal(stepStockQuantity('0,25','kg',1),'0,35')
 assert.equal(stepStockQuantity('0,05','l',-1),'0')
 assert.equal(stepStockQuantity('1.234,5','g',1),'1235,5')
 assert.equal(stepStockQuantity('1,1234','kg',1),'1,2234')
 assert.equal(stepStockQuantity('2','cx',1),'3')
})
