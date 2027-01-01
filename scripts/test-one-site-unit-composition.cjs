// Composição por lanche do Site (contrato `items[].composition` v1): leitura, coerência e preparo.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const cache={};
function load(file){
  if(cache[file])return cache[file];
  const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};cache[file]=mod.exports;
  new Function('require','module','exports',js)(id=>load({'./site-addon-groups':'lib/operation/site-addon-groups.ts','./operation/order-composition':'lib/operation/order-composition.ts','./operation/beverage-normalization':'lib/operation/beverage-normalization.ts'}[id]),mod,mod.exports);
  return cache[file]=mod.exports;
}
const {compositionLine,distributionLabels,readUnitComposition}=load('lib/operation/order-composition.ts');
const {preparationItems}=load('lib/preparation-checklist.ts');
const egg={id:'ovo',name:'Ovo'},burger=(unit,added,removed=[])=>({unit,productId:'x',name:'X-Teste',added,removed});
const item=(composition,addons=4,quantity=1)=>({id:'combo',name:'Combo Sintético',quantity,unit_price:40,line_total:40*quantity,selected_addons:Array.from({length:addons},()=>({...egg,price:2})),...(composition?{composition}:{})});
const equal={version:1,sandwichesPerCombo:4,units:[1,2,3,4].map(n=>burger(n,[{...egg,quantity:1,unitPriceCents:200}])),unassigned:[]};
const uneven={version:1,sandwichesPerCombo:4,units:[burger(1,[{...egg,quantity:3}],[{id:'c',label:'Sem cebola'}]),burger(2,[{...egg,quantity:1}])],unassigned:[]};

assert.deepEqual(distributionLabels(compositionLine(item(equal)).distribution),['Em cada lanche: + Ovo'],'iguais viram uma frase');
assert.deepEqual(distributionLabels(compositionLine(item(uneven)).distribution),['Lanche 1 · X-Teste: + 3x Ovo · Sem cebola','Lanche 2 · X-Teste: + Ovo']);
assert.deepEqual(distributionLabels(compositionLine(item({version:1,sandwichesPerCombo:4,units:[],unassigned:[{...egg,quantity:4}]})).distribution),['Lanche não informado: + 4x Ovo'],'sem lanche definido não se divide');
assert.equal(compositionLine(item(equal,3)).distribution,undefined,'distribuição que não soma o cobrado é ignorada');
assert.equal(compositionLine(item(undefined)).distribution,undefined,'pedido antigo não é reinterpretado');
for(const bad of [{...equal,version:2},{...equal,units:[burger(1,[{...egg,quantity:0}])]},{...equal,units:[burger(1,[]),burger(1,[])]},null,'x'])assert.equal(readUnitComposition(bad),undefined);
assert.equal(compositionLine(item(equal)).extras[0].quantity,4,'o total cobrado não é somado de novo');

const delivery=composition=>({site_order_commercial:{items:[item(composition)]}});
const [kitchen]=preparationItems(delivery(uneven));
assert(kitchen.details.includes('Lanche 1 · X-Teste: + 3x Ovo · Sem cebola'),'o preparo diz em qual lanche');
const swapped={...uneven,units:[burger(1,[{...egg,quantity:1}]),burger(2,[{...egg,quantity:3}],[{id:'c',label:'Sem cebola'}])]};
assert.notEqual(preparationItems(delivery(swapped))[0].key,kitchen.key,'trocar o lanche reabre a conferência');
assert.equal(preparationItems(delivery(undefined))[0].key,preparationItems({site_order_commercial:{items:[item(undefined)]}})[0].key);
// Formato confirmado pelo Site (27/12/2026): só aparecem lanches com escolha; o que ficou sem lanche não é repartido.
{
  const add=q=>({id:'ovo',name:'Ovo',quantity:q,unitPriceCents:200});
  const unit=(n,q)=>({unit:n,productId:'lanche-a',name:'Uai',added:[add(q)],removed:[]});
  const same={version:1,sandwichesPerCombo:4,units:[1,2,3,4].map(n=>unit(n,1)),unassigned:[]};
  const mixed={version:1,sandwichesPerCombo:4,units:[unit(2,3)],unassigned:[add(1)]};
  assert.deepEqual(distributionLabels(compositionLine(item(same)).distribution),['Em cada lanche: + Ovo']);
  assert.deepEqual(distributionLabels(compositionLine(item(mixed)).distribution),['Lanche 2 · Uai: + 3x Ovo','Lanche não informado: + Ovo']);
}
console.log('OK composição por lanche do Site');
const rawRemoved={version:1,sandwichesPerCombo:2,units:[burger(1,[],['Presunto']),burger(2,[],['Sem mussarela'])],unassigned:[]};
assert.deepEqual(distributionLabels(rawRemoved),['Lanche 1 · X-Teste: Sem Presunto','Lanche 2 · X-Teste: Sem mussarela']);
const allRemoved={...rawRemoved,units:[burger(1,[],['Presunto']),burger(2,[],['Presunto'])]};
assert.deepEqual(distributionLabels(allRemoved),['Em cada lanche: Sem Presunto']);
