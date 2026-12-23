// Projeções zeradas: causas reproduzidas na jornada de compra, estoque e acerto.
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache={};
function load(file){if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',out)(id=>{if(id==='server-only')return {};
    const base=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(file),id):null;
    if(!base)return require(id);return load(fs.existsSync(base+'.ts')?base+'.ts':path.join(base,'index.ts'));},m,m.exports);return m.exports;}
const {committedStockQuantityMap}=load(path.join(root,'lib/stock-shopping.ts'));
const {stockValueLabel}=load(path.join(root,'lib/stock.ts'));
const item={stock_product_id:'p',quantity:5},of=extra=>committedStockQuantityMap([{id:'s',items:[item],...extra}]).get('p')||0;
assert.strictEqual(of({status:'solicitado'}),5);
assert.strictEqual(of({status:'recebido'}),5,'recebido sem lançamento ainda é reposição em andamento');
assert.strictEqual(of({status:'recebido',stock_integrated_at:'x'}),0,'lançado já está no saldo');
assert.strictEqual(of({status:'recebido',stock_reversed_at:'x'}),0);
assert.strictEqual(of({status:'conferido'}),0,'legado conferido sem lançamento não é presumido');
const money=v=>'R$ '+v.toFixed(2),p=(current_quantity,average_cost)=>({active:true,current_quantity,average_cost});
assert.strictEqual(stockValueLabel([p(10)],money),'Sem custo informado','custo desconhecido não é zero');
assert.strictEqual(stockValueLabel([p(10,2),p(3)],money),'R$ 20.00 · 1 sem custo');
assert.strictEqual(stockValueLabel([p(0)],money),'R$ 0.00','zero legítimo continua zero');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
assert(/key !== 'conferido' \|\| initial\?\.status === 'conferido'/.test(read('components/stock-supplies/StockSupplyForm.tsx')),'Conferido só pela conferência');
assert(/disabled=\{busy\|\|!name\.trim\(\)\|\|ruleWithoutValue\}/.test(read('components/motoboys/MotoboyForm.tsx')),'regra sem valor não é salva');
const signals=load(path.join(root,'lib/operation/contextual-signals.ts'));
assert.deepStrictEqual(signals.receivingContextSignals({awaiting:0}),[],'sem fato, sem aviso');
assert.strictEqual(signals.receivingContextSignals({awaiting:1})[0].title,'1 compra recebida fora do estoque');
assert.deepStrictEqual(signals.repeatedCustomerContextSignals({customers:[{name:'A',phone:'(34) 99999-0000'},{name:'B',phone:'5534999990000'},{name:'C',phone:''}]}).map(s=>s.target),['34999990000']);
assert.deepStrictEqual(signals.repeatedCustomerContextSignals({customers:[{name:'A',phone:''},{name:'B',phone:''}]}),[]);
console.log('projeções zeradas: causas protegidas');
