// CP09–CP11 (R15): leitura dos preços da compra com 1, 5, 20 e 50 produtos; sem economia fictícia.
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
const m={exports:{}};
new Function('module','exports','require',ts.transpileModule(fs.readFileSync('lib/purchase-price-insight.ts','utf8'),{compilerOptions:{module:1,target:9}}).outputText)(m,m.exports,require);
const {summarizePurchasePrices:sum}=m.exports;
const entry=(id,currentUnit,reference,comparison=null,quantity=2)=>({id:String(id),name:'Produto '+id,currentUnit,quantity,reference,comparison});

// Ausência de histórico não é ausência de economia.
const none=sum([entry(1,10,null)]);
assert.equal(none.comparable.length,0);
assert.match(none.summary,/não dá para dizer se há economia/);
assert.equal(none.saved,0);

assert.equal(sum([entry(1,8,10)]).saved,4);
assert.equal(sum([entry(1,12,10)]).above.length,1);
assert.match(sum([entry(1,10,10)]).summary,/iguais/);
assert.equal(sum([entry(1,0,10)]).priced.length,0,'item sem preço não entra');

for(const n of [1,5,20,50]){
  const list=Array.from({length:n},(_,i)=>entry(i+1,i%2?10:8,i%5===4?null:10));
  const r=sum(list);
  assert.equal(r.priced.length,n);
  const expected=list.filter(e=>e.reference!==null&&e.currentUnit<e.reference).length*4;
  assert.equal(r.saved,expected,'economia somada só dos comparáveis, n='+n);
  assert.equal(r.comparable.length,list.filter(e=>e.reference!==null).length);
}
console.log('R15 preços da compra OK');
