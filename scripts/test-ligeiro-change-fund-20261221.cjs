const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
const load=(file,deps={})=>{const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>{if(id in deps)return deps[id];throw Error('dependência não prevista '+id);},m,m.exports);return m.exports;};
const {changeFundLines}=load('lib/document-language.ts');
const money=v=>v.toFixed(2).replace('.',',');
assert.deepEqual(changeFundLines(0,0,0,money),[],'sem dinheiro na rota não há linha');
assert.match(changeFundLines(50,0,0,money)[0].text,/nenhum troco previsto/);
const enough=changeFundLines(50,41.5,0,money);assert.equal(enough.length,1);assert.equal(enough[0].attention,false);
const short=changeFundLines(50,65.5,15.5,money);assert.equal(short.length,2);assert.match(short[1].text,/Faltam R\$ 15,50/);assert.equal(short[1].attention,true);
const signals=load('lib/operation/contextual-signals.ts');
const base={dateKey:'2026-12-21',montando:1,rua:0,prontas:0};
const rota=(name,shortfall,extra={})=>({name,shortfall,fund:50,required:50+shortfall,reuseShortfall:shortfall,...extra});
const one=signals.routeContextSignals({...base,troco:[rota('Rota 1',15.5)]});
assert.equal(one[0].target,'troco');assert.match(one[0].title,/Faltam R\$\s15,50 de troco/);assert.equal(one[0].context,'Rota 1');
assert.match(one[0].detail,/Fundo R\$\s50,00 · troco previsto R\$\s65,50/);assert.match(one[0].message,/combine Pix/);
// Dinheiro de paradas anteriores: informado, nunca presumido.
assert.match(signals.routeContextSignals({...base,troco:[rota('Rota 1',15.5,{reuseShortfall:0})]})[0].message,/só cobre se as cédulas servirem/);
assert.match(signals.routeContextSignals({...base,troco:[rota('Rota 1',15.5,{reuseShortfall:5})]})[0].message,/faltariam R\$\s5,00/);
const two=signals.routeContextSignals({...base,troco:[rota('Rota 1',0.1),rota('Rota 2',0.2)]});
assert.equal(two[0].context,'2 rotas');assert.match(two[0].title,/R\$\s0,30/);
assert.equal(signals.routeContextSignals({...base,troco:[rota('Rota 1',0)]}).some(s=>s.target==='troco'),false);
// Sequência: o dinheiro de uma parada anterior cobre o troco da seguinte; o alerta conservador não.
const flow=load('lib/route-cash-flow.ts',{'@/lib/delivery-finance':load('lib/delivery-finance.ts'),'@/lib/integration/site-order':{isCancelledSiteDelivery:()=>false}}).routeCashFlow;
const order=(id,value,change_for)=>({id,value,customer_charge:value,payment_method:'dinheiro',change_for});
const route=[order('a',50,50),order('b',20,50)];
assert.equal(flow(route,0,'initial_fund_only').plannedPixChange,30);
assert.equal(flow(route,0,'reuse_previous_receipts').plannedPixChange,0);
assert.equal(flow([route[1],route[0]],0,'reuse_previous_receipts').plannedPixChange,30,'a ordem das paradas importa');
const {chooseContextualSignal}=load('lib/operation/assistant-signal-priority.ts');
assert.equal(chooseContextualSignal(signals.routeContextSignals({...base,retornos:2,troco:[rota('Rota 1',5)]}),new Set()).target,'troco','bloqueio de saída vem antes dos retornos');
const card=fs.readFileSync('lib/route-share-card.ts','utf8');
assert.match(card,/routeCashFlow\(deliveries, route\.change_money, 'initial_fund_only'\)/,'imagem usa o mesmo motor da conferência');
// Conferência do fundo no acerto: nunca presume como o troco foi pago.
const {changeFundConference}=load('lib/document-language.ts');
assert.match(changeFundConference(70,107,money),/passa do fundo em R\$ 37,00.*Pix, a devolução confere.*voltam R\$ 37,00 a menos/);
assert.match(changeFundConference(100,41.5,money),/Se o troco sair do fundo, sobram R\$ 58,50 para devolver além do acerto/);
assert.match(changeFundConference(50,50,money),/não há sobra/);
assert.match(changeFundConference(70,0,money),/Sem troco previsto/);
// Uma única apuração para Rotas, prontidão e fila de pendências: só rota aberta que ainda não saiu.
const {departureChangeShortfalls}=load('lib/operation/departure-change.ts',{'@/lib/route-cash-flow':load('lib/route-cash-flow.ts',{'@/lib/delivery-finance':load('lib/delivery-finance.ts'),'@/lib/integration/site-order':{isCancelledSiteDelivery:()=>false}}),'@/lib/operational-time':{routeStartedAt:r=>r.start_time},'@/lib/integration/site-order':{isCancelledSiteDelivery:d=>d.cancelled===true}});
const open={id:'r1',name:'Rota 1',status:'aberta',change_money:50};
const linked=[{...order('a',1234.5,1300),route_id:'r1'}];
assert.deepEqual(departureChangeShortfalls([open],linked),[{id:'r1',name:'Rota 1',shortfall:15.5,fund:50,required:65.5,reuseShortfall:15.5}]);
for(const route of [{...open,start_time:'2026-12-22T00:00:00Z'},{...open,status:'fechada'},{...open,change_money:100}])assert.deepEqual(departureChangeShortfalls([route],linked),[]);
assert.deepEqual(departureChangeShortfalls([open],[{...linked[0],cancelled:true}]),[]);
assert.match(fs.readFileSync('components/home/OperationReadiness.tsx','utf8'),/departureChangeShortfalls\(routes, deliveries\)/,'prontidão não declara "sem alerta" com rota sem troco');
assert.match(fs.readFileSync('components/home/OperationalCommandCenter.tsx','utf8'),/key:'route-change'/);
console.log('test-ligeiro-change-fund: ok');
