'use strict';
// Ligeiro: cada sinal exige evidência; sem ela, silêncio. Nada escreve nem lê remoto.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const root=path.join(__dirname,'..'),cache={};
function load(file){
  if(cache[file])return cache[file].exports;
  const m=cache[file]={exports:{}};
  const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',js)(id=>{
    if(!id.startsWith('@/')&&!id.startsWith('.'))return require(id);
    const base=id.startsWith('@/')?path.join(root,id.slice(2)):path.join(path.dirname(file),id);
    return load([base+'.ts',base+'.tsx',path.join(base,'index.ts')].find(fs.existsSync));
  },m,m.exports);
  return m.exports;
}
const L=load(path.join(root,'lib/operation/ligeiro-signals.ts'));
const route={id:'r1',name:'Rota A',status:'aberta'},day=()=>'2026-12-22';
const order=(id,extra)=>({id,address_string:'Rua das Flores, 10',fulfillment_mode:'delivery',completed:false,customer_name:id,...extra});
const run=(rows,routes=[route])=>L.sameAddressSignals({route,routes,deliveries:rows,dayKey:day});
assert.equal(run([order('a',{route_id:'r1'}),order('b',{route_id:'r1'})]).signals.length,0,'mesma rota já é uma parada');
assert.equal(run([order('a',{route_id:'r1'}),order('b',{})]).deliveryId,'b');
assert.equal(run([order('a',{route_id:'r1'}),order('b',{completed:true})]).signals.length,0);
assert.equal(run([order('a',{route_id:'r1'}),order('b',{route_id:'r2'})],[route,{id:'r2',status:'fechada'}]).signals.length,0);
const at=(d,i)=>({id:'o'+i,created_at:d+'T20:00:00-03:00'});
assert.equal(L.customerContextSignals({customerId:'c',averageTicket:58.4,orders:[at('2026-12-19',1),at('2026-12-20',2)]}).length,0,'amostra pequena');
assert.equal(L.customerContextSignals({customerId:'c',averageTicket:58.4,orders:['2026-12-05','2026-12-06','2026-12-12','2026-12-13','2026-12-19','2026-12-15'].map(at)}).length,1);
const many=(origin,n)=>Array.from({length:n},()=>({origin}));
const report=(current,previous,periodKey='7d')=>L.reportContextSignals({periodKey,current,previous,labels:{ifood:'iFood',keeta:'Keeta'}});
assert.match(report([...many('ifood',20),...many('keeta',5)],[...many('ifood',10),...many('keeta',5)])[0].title,/iFood puxou o crescimento/);
assert.equal(report(many('ifood',12),many('ifood',11)).length,0,'variação pequena');
assert.equal(report(many('ifood',30),many('ifood',10),'all').length,0);
const source=fs.readFileSync(path.join(root,'lib/operation/ligeiro-signals.ts'),'utf8');
assert.doesNotMatch(source,/firebase|fetch\(|updateDoc|setDoc|whatsapp/i);
for(const page of ['app/rotas/details/page.tsx','app/clientes/details/page.tsx','app/relatorios/page.tsx'])
  assert.match(fs.readFileSync(path.join(root,page),'utf8'),/ligeiro-signals/,page+' consome o Ligeiro');
assert.match(fs.readFileSync(path.join(root,'app/motoboys/acerto/page.tsx'),'utf8'),/Forma de cobertura ainda não registrada[\s\S]{0,400}Conferir diferença/,'acerto explica a diferença no próprio bloco');
const file=p=>fs.readFileSync(path.join(root,p),'utf8');
// Uma cor por área; atenção continua âmbar no título, qualquer que seja a área.
const D=load(path.join(root,'components/assistant/domain-identity.ts'));
assert.deepEqual(['rota','rotas','clientes','estoque','compras','collections-list','relatorios'].map(D.ligeiroDomain),['rotas','rotas','clientes','estoque','estoque','estoque','financeiro']);
assert.equal(new Set(Object.values(D.LIGEIRO_DOMAIN).map(d=>d.mark)).size,4);
for(const [p,tone] of [['app/rotas/page.tsx','sky'],['app/clientes/page.tsx','violet'],['app/estoque/page.tsx','amber']])assert.match(file(p),new RegExp(`<PageHeader[^\\n]*tone="${tone}"`),p);
// A ficha do cliente abre mesmo com pedido sem rota (retirada, ainda não roteirizado).
const T=load(path.join(root,'lib/customer-order-timeline-360.ts'));
assert.doesNotThrow(()=>T.customerOrderTimeline360({id:'x',created_at:'2026-12-22T12:00:00Z'},undefined));
// Compartilhar leva o mesmo fato: mensagem e imagem do acerto dizem que a cobertura está pendente.
const acerto=file('app/motoboys/acerto/page.tsx');
assert.match(acerto,/cashNotes=\[[^\]]*CHANGE_COVERAGE_PENDING/,'mensagem do acerto');
assert.match(acerto,/fundNote=bagFund>0\?\(changeAboveFund>0\?changeExcessNote\([\s\S]*receiptWrapTwo\(fundNote,/,'imagem do acerto');
// A inteligência mora no componente que já mostra o fato, não em um cartão ao lado.
// Relatórios: faixa inteira entre os indicadores, sem esticar um cartão.
assert.match(file('app/relatorios/page.tsx'),/data-ligeiro-band className="col-span-2[^\n]*<LigeiroNote /);
for(const p of ['app/motoboys/acerto/page.tsx','app/relatorios/page.tsx','app/clientes/details/page.tsx'])assert.match(file(p),/<LigeiroNote /,p);
assert.doesNotMatch(file('app/relatorios/page.tsx')+file('app/clientes/details/page.tsx'),/<ContextualAssistantCard/);
assert.match(file('components/assistant/GlobalAssistantPalette.tsx'),/ligeiroAttention\(\{ deliveries/,'busca usa o mesmo motor');
const A=load(path.join(root,'lib/operation/ligeiro-attention.ts'));
assert.deepEqual(A.ligeiroAttention({deliveries:[],routes:[],products:[],dateKey:'2026-12-22'}),[],'sem pendência, silêncio');
const low=A.ligeiroAttention({deliveries:[],routes:[],products:[{id:'p',active:true,current_quantity:0,minimum_quantity:2}],dateKey:'2026-12-22'});
assert.equal(low.length,1);assert.equal(low[0].href,'/estoque');
// Caixa na busca: a mesma projeção do acerto, sem conta paralela.
const M=load(path.join(root,'lib/motoboy-analytics.ts'));
assert.deepEqual(M.changeFundExcess({routes:[{change_money:100}],cashChange:107}),{bagFund:100,excess:7});
assert.deepEqual(M.changeFundExcess({routes:[],cashChange:50}),{bagFund:0,excess:0},'sem fundo informado não há excedente');
assert.match(file('app/motoboys/acerto/page.tsx'),/changeFundExcess\(data\)/);
const mb={id:'m1',name:'Carlos',active:true,type:'avulso'},cashDay='2026-12-22';
const cash=A.ligeiroAttention({products:[],motoboys:[mb],dateKey:cashDay,
  routes:[{id:'r1',motoboy_id:'m1',operational_date:cashDay,change_money:10,status:'fechada'}],
  deliveries:[{id:'d1',route_id:'r1',completed:true,payment_method:'dinheiro',value:40,change_for:100,is_paid:false,operational_date:cashDay,created_at:'2026-12-22T15:00:00Z'}]});
assert.equal(cash[0]?.href,'/motoboys/acerto?id=m1&date=2026-12-22');
// Busca: quem espera rota vem antes do resto, com o mesmo critério L01.
const waiting=A.ligeiroAttention({products:[],routes:[],dateKey:'2026-12-22',nowMs:Date.parse('2026-12-22T20:00:00Z'),deliveries:[{id:'w1',created_at:'2026-12-22T19:20:00Z'},{id:'w2',created_at:'2026-12-22T19:30:00Z'},{id:'w3',created_at:'2026-12-22T19:55:00Z'}]});
assert.equal(waiting[0].href,'/entregas?status=pendentes');assert.equal(waiting[0].signal.title,'2 pedidos esperando rota');assert.match(waiting[0].signal.message,/há 40 min/);
// Relatórios: quantidade + valor médio somam exatamente a variação; amostra pequena ou variação mínima silenciam.
const why=(c,p,key='7d')=>L.revenueExplanation({periodKey:key,current:c,previous:p,money:v=>`R$ ${v.toFixed(2)}`});
assert.equal(why({count:12,revenue:720},{count:10,revenue:500}),'As vendas subiram R$ 220.00. Pela quantidade de pedidos: +R$ 100.00; pelo valor de cada pedido: +R$ 120.00.');
assert.equal(why({count:9,revenue:900},{count:20,revenue:500}),null);
assert.equal(why({count:12,revenue:510},{count:12,revenue:500}),null);
assert.equal(why({count:12,revenue:900},{count:12,revenue:500},'all'),null);
// Estoque: antecipa só com consumo registrado suficiente e antes de chegar ao mínimo.
const stockNow=Date.parse('2026-12-22T20:00:00Z');
const bread={id:'b',name:'Pão',active:true,unit:'un',current_quantity:30,minimum_quantity:20,lead_time_days:5};
const uses=Array.from({length:14},(_,n)=>n+1).map(i=>({id:'m'+i,product_id:'b',type:'saida',quantity:4,occurred_at:new Date(stockNow-i*86400000).toISOString()}));
const restock=A.ligeiroAttention({deliveries:[],routes:[],products:[bread],movements:uses,dateKey:'2026-12-22',nowMs:stockNow});
assert.equal(restock[0]?.signal.title,'Repor Pão em breve');assert.equal(restock[0].href,'/estoque/compras');
assert.deepEqual(A.ligeiroAttention({deliveries:[],routes:[],products:[bread],movements:uses.slice(0,1),dateKey:'2026-12-22',nowMs:stockNow}),[],'uma saída não sustenta antecipação');
// Compras: última compra RECEBIDA do produto; pendente e outro produto ficam de fora.
{const ts=require('typescript'),m={exports:{}};new Function('require','module','exports',ts.transpileModule(require('fs').readFileSync('lib/stock-supplier-insights.ts','utf8'),{compilerOptions:{module:1,target:9}}).outputText)(()=>({normalizeStockSearch:v=>v}),m,m.exports);
const buy=(status,day,price,supplier)=>({status,occurred_at:day,supplier,items:[{stock_product_id:'b',unit:'un',purchase_unit:'pct',purchase_quantity:2,total_price:price*2}]});
assert.deepEqual(m.exports.lastPurchaseEvidence([buy('recebido','2026-12-01',10,'Atacado A'),buy('conferido','2026-12-10',12,'Atacado B'),buy('pendente','2026-12-20',99,'C')],'b'),{supplier:'Atacado B',price:12,unit:'pct',date:'2026-12-10'});
assert.equal(m.exports.lastPurchaseEvidence([buy('recebido','2026-12-01',10,'A')],'x'),null);}
// Formulário: avisa pedido em aberto no mesmo endereço, sem bloquear; concluído ou outro dia não conta.
const open1={id:'o1',customer_name:'Ana',address_string:'Rua das Flores, 100',completed:false};
const ask=(over,address='Rua das Flores, 100')=>L.openOrdersAtAddress({address,dayKey:'d',routes:[],deliveries:[{...open1,...over}],dayOf:()=>'d'});
assert.match(ask({}),/Ana, sem rota/);
assert.equal(ask({completed:true}),null);
assert.equal(ask({},'Rua'),null,'endereço incompleto não gera aviso');
assert.match(file('app/entregas/nova/page.tsx'),/openOrdersAtAddress\([\s\S]*<LigeiroNote domain="rotas"/);
// L01/L13: idade sem rota só quando é fato útil; fila de Pix pelo que trava a operação.
const now=Date.parse('2026-12-22T20:00:00Z'),old={id:'x',created_at:'2026-12-22T19:30:00Z'};
assert.equal(L.unroutedMinutes(old,now),30);
for(const quiet of [{route_id:'r'},{completed:true},{scheduled_for:'2026-12-22T23:00:00Z'},{operational_dismissed_at:'x'},{return_to_store:{}},{created_at:'2026-12-22T19:50:00Z'}])assert.equal(L.unroutedMinutes({...old,...quiet},now),null,JSON.stringify(quiet));
// A idade não apaga a pendência; Site conta do aceite e agendado, do horário vencido.
assert.equal(L.unroutedMinutes({...old,created_at:'2026-12-20T19:30:00Z'},now),2910);
assert.equal(L.waitingLabel(2910),'há 2 dias');assert.equal(L.waitingLabel(1500),'há 1 dia');
assert.equal(L.unroutedMinutes({...old,source_system:'dfl_site',created_at:'2026-12-22T10:00:00Z',site_order_accepted_at:'2026-12-22T19:20:00Z'},now),40);
assert.equal(L.unroutedMinutes({...old,created_at:'2026-12-22T10:00:00Z',scheduled_for:'2026-12-22T19:00:00Z'},now),60);
const queue=L.orderPixQueue([{id:'done',completed:true,route_id:'a'},{id:'none'},{id:'street',route_id:'a'}],[{id:'a',status:'aberta',started_at:'2026-12-22T19:00:00Z'}]);
assert.deepEqual(queue.list.map(d=>d.id),['street','none','done']);assert.equal(queue.reason,'Rota na rua');
// L04: um fato relevante basta; telefone só soma; resolução, antiguidade e unidade são respeitadas. L24/L02.
const stop={id:'s',customer_name:'Lia',address_string:'Rua sem número',phone:''},numbered={...stop,address_string:'Rua A, 10',phone:'34999990000'};
const risks=(order,history=[])=>L.departureStopRisks({orders:[order],history,nowMs:now});
const tried=(over={},at='2026-12-10T20:00:00Z',reason='wrong_address')=>({address_string:'Rua A, 10',delivery_attempts:[{at,reason}],...over});
assert.deepEqual(risks(stop)[0].reasons,['sem número nem ponto no mapa','sem telefone']);
assert.deepEqual(risks({...stop,phone:'34999990000'})[0].reasons,['sem número nem ponto no mapa']);
assert.equal(risks({...numbered,phone:''}).length,0,'telefone ausente sozinho não é aviso');
assert.deepEqual(risks(numbered,[tried()])[0].reasons,['endereço não localizado neste destino em 10/12']);
assert.equal(risks(numbered,[tried(),{address_string:'Rua A, 10',completed:true,completed_at:'2026-12-15T20:00:00Z'}]).length,0,'resolvido depois');
assert.equal(risks(numbered,[tried({},'2026-08-01T20:00:00Z')]).length,0,'antigo demais');
assert.equal(risks({...numbered,observation:'Ap 302'},[tried({observation:'ap. 101'})]).length,0,'outra unidade');
assert.equal(risks({...numbered,observation:'Ap 101'},[tried({observation:'apto 101'})]).length,1);
assert.equal(risks({...numbered,observation:'fundos'},[tried({})]).length,0,'fundos é outro destino que a frente');
assert.equal(risks(numbered,[tried({delivery_attempts:[{at:new Date(now-89*86400000).toISOString(),reason:'no_response'}]})]).length,1);
assert.equal(risks(numbered,[tried({delivery_attempts:[{at:new Date(now-91*86400000).toISOString(),reason:'no_response'}]})]).length,0,'fora da janela');
// L06/L07: só fatos registrados, sem tempo estimado.
const cooking=(id,minutesAgo,over={})=>({id,customer_name:id,address_string:'Rua A, 10 - Alvorada',preparation_started_at:new Date(now-minutesAgo*60000).toISOString(),created_at:new Date(now-40*60000).toISOString(),...over});
const openRoute={id:'r1',status:'aberta'};
assert.deepEqual(L.preparationQueue({deliveries:[cooking('solto',30),cooking('emrota',5,{route_id:'r1'}),cooking('pronto',50,{preparation_ready_at:'x'}),cooking('velho',900)],routes:[openRoute],nowMs:now}).map(x=>x.delivery.id),['emrota','velho','solto'],'idade não apaga preparo pendente');
assert.deepEqual(L.preparationQueue({deliveries:[cooking('saiu',9,{route_id:'r2'})],routes:[{id:'r2',status:'fechada'}],nowMs:now}),[]);
const inRoute=cooking('Ana',18,{route_id:'r1'}),near={id:'n',address_string:'Rua B, 20 - Alvorada',created_at:new Date(now-5*60000).toISOString()};
const ask6=(orders,deliveries)=>L.departureWaitFacts({routeId:'r1',orders,deliveries,nowMs:now});
assert.deepEqual(ask6([inRoute],[inRoute,near]),{title:'1 pedido ainda em preparo',detail:'Ana sem o pronto registrado. O mais antigo da rota espera há 40 min. Há 1 pedido sem rota em Alvorada.'});
assert.equal(ask6([{...inRoute,preparation_ready_at:'x'}],[{...near,address_string:'Rua B, 20 - Centro'}]),null);
assert.match(ask6([{...inRoute,preparation_ready_at:'x'}],[{...near,created_at:new Date(now-3*86400000).toISOString()}]).title,/sem rota/,'pendência antiga continua pendência');
assert.equal(ask6([{...inRoute,preparation_ready_at:'x'}],[{...near,operational_dismissed_at:'x'}]),null,'arquivado é histórico');
assert.match(L.siteDivergence({source_system:'dfl_site',site_commercial_revision_fence:{}}),/revisando/);
assert.equal(L.siteDivergence({source_system:'dfl_site'}),null);
const I=load(path.join(root,'lib/operation/inbox-command-search.ts'));
assert.deepEqual(I.orderInboxByRisk([{id:1,status:'ready',missingFields:[]},{id:2,status:'review',missingFields:['valor']},{id:3,status:'review',missingFields:['endereço']},{id:4,status:'review',missingFields:[],duplicateDeliveryId:'d'}]).map(d=>d.id),[4,3,2,1]);
// L20: só com três adiantamentos anteriores do próprio motoboy.
const adv=amount=>({motoboy_id:'m',kind:'advance',amount});
assert.equal(L.advanceAboveHabit([adv(20),adv(20)],'m',500),null);
assert.equal(L.advanceAboveHabit([adv(20),adv(30),adv(40)],'m',59),null);
assert.match(L.advanceAboveHabit([adv(20),adv(30),adv(40)],'m',60),/Acima do habitual/);
assert.equal(L.advanceAboveHabit([adv(20),adv(30),adv(40)],'outro',600),null);
console.log('ONE Ligeiro signals PASS');

// L08: só rotas na loja com diferença de 3 paradas ou mais; dinheiro físico, sem Pix.
const balance=(rows,routes)=>L.routeBalanceFact(routes,rows);
const two=[{id:'r1',name:'Norte',status:'aberta'},{id:'r2',name:'Sul',status:'aberta'}];
const unpaidStop=(id,route_id,extra)=>order(id,{route_id,address_string:'Rua '+id+', 1',value:20,payment_method:'dinheiro',is_paid:false,...extra});
const load4=['a','b','c','d'].map(id=>unpaidStop(id,'r1'));
assert.match(balance([...load4,unpaidStop('e','r2',{payment_method:'pix'})],two),/Norte: 4 paradas, R\$\s80,00 em dinheiro; Sul: 1 parada, R\$\s0,00/);
assert.equal(balance([...load4.slice(0,3),unpaidStop('e','r2')],two),null,'diferença pequena');
assert.equal(balance(load4,two),null,'uma só rota com paradas');
assert.equal(balance([...load4,unpaidStop('e','r2')],[two[0],{...two[1],started_at:'2026-12-22T19:00:00Z'}]),null,'rota na rua fica fora');
