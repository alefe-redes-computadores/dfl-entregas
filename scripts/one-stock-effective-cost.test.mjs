import {test} from 'node:test'
import assert from 'node:assert/strict'
import {effectiveCost,compareToReference, effectiveSupplyUnitCosts, compareDisplayedReference} from '../lib/stock-effective-cost.ts'
test('owner examples and fractional measurement keep exact unit precision',()=>{
 const a=effectiveCost({quantity:100,unitPrice:0.8})
 assert.deepEqual(a,{total:80,unit:0.8})
 assert.ok(Math.abs(compareToReference(1.05,a.unit,100).potentialSaving-25)<1e-9)
 assert.ok(Math.abs(compareToReference(2,0.8,100).potentialSaving-120)<1e-9)
 assert.deepEqual(effectiveCost({quantity:2.5,unitPrice:10,freight:5,discount:2}),{total:28,unit:11.2})
})
test('invalid input cannot produce fabricated cost or opportunity',()=>{
 for(const input of [{quantity:Infinity,unitPrice:1},{quantity:0,unitPrice:2},{quantity:1,unitPrice:Infinity},{quantity:1,unitPrice:1,freight:NaN},{quantity:1,unitPrice:1,otherCosts:-1},{quantity:1,unitPrice:1,discount:2},{quantity:1,unitPrice:1,discount:-2},{quantity:1e308,unitPrice:1e308}]) assert.equal(effectiveCost(input),null)
 for(const args of [[-1,1,10],[1,Infinity,10],[1,1,Infinity],[Infinity,1,1],[1,0,1],[1e308,1,1e308]])assert.equal(compareToReference(...args),null)
})
test('valid zero cost and no historical saving remain distinct',()=>{
 assert.deepEqual(effectiveCost({quantity:1,unitPrice:0}),{total:0,unit:0})
 const compare=compareToReference(0.8,1.05,100)
 assert.equal(compare.potentialSaving,0);assert.ok(compare.absolute<0)
 assert.equal(compareToReference(1,0,100),null)
})

test('landed cost apportions coherent freight and costs by line value',()=>{
 const values=effectiveSupplyUnitCosts({items:[{quantity:100,total_price:80},{quantity:10,total_price:20}],products_amount:100,transport_amount:10,other_costs:5,total_amount:115})
 assert.ok(Math.abs(values[0]-.92)<1e-9);assert.ok(Math.abs(values[1]-2.3)<1e-9)
 assert.equal(effectiveSupplyUnitCosts({items:[{quantity:100,total_price:80}],products_amount:80,total_amount:90}),null)
 assert.equal(effectiveSupplyUnitCosts({items:[{quantity:100}],products_amount:80,total_amount:80}),null)
})
test('simulation respects displayed unit and does not fabricate zero or fractional pieces',()=>{
 assert.equal(compareDisplayedReference(1.05,.8,100,'un').potentialSaving,25)
 assert.equal(compareDisplayedReference(2,.8,100,'un').potentialSaving,120)
 assert.equal(compareDisplayedReference(10,8,1.5,'kg').potentialSaving,3)
 assert.equal(compareDisplayedReference(10,8,1.5,'un'),null)
 assert.equal(compareDisplayedReference(10,8,NaN,'kg'),null)
})
