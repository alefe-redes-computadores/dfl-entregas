/** G01/G02/G04: nada some na importação e "pago" nunca vira cobrança. Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {parseMarketplaceOrders:pm,parseUniversalOrders:pu}=require(path.join(root,'lib/operation/marketplace-text-parser.ts'));
const one=(origin,text)=>{const list=pm(origin,text);assert.equal(list.length,1,text);return list[0];};

// Modelo de uma linha com "·": número, ID, cliente e endereço sem separador colado.
// Adendo do dono (25/12): no iFood, pago sem forma dita é Pix pago; nas demais origens a forma continua perguntada.
for(const [tail,method,paid,charge] of [['Pago',null,true,''],['Pix',"pix",false,''],['Dinheiro R$ 42,00','dinheiro',false,'42,00']]){
  const o=one('ifood',`#1234 12345678 · Maria Souza · Rua das Flores, 100, Centro · ${tail}`);
  assert.deepEqual([o.orderId,o.ifoodId,o.customerName,o.address,o.paymentMethod,o.isPaid,o.customerCharge],['1234','12345678','Maria Souza','Rua das Flores, 100, Centro',method,paid,charge]);
}
// "30 reais pago": valor e situação lidos; fora do iFood a forma continua desconhecida.
for(const [origin,text] of [['keeta','Keeta\nPedido: K-12345\nCliente: Maria Souza\nRua das Flores, 100 - Centro\n30 reais pago'],['keeta','#5521 Maria Souza 30 reais pago'],['ifood','#1234 12345678\nMaria Souza\nRua das Flores, 100 - Centro\nR$ 30,00\npago']]){
  const o=one(origin,text);assert.deepEqual([o.isPaid,o.paymentMethod,o.customerCharge,o.customerName],[true,null,'30,00','Maria Souza'],text);
}
assert.equal(one('ifood','#1234 12345678\nMaria Souza\nRua A, 10 - Centro\nPagamento: pix pendente\nR$ 30,00').isPaid,false);
// Linha de item não é endereço e não some.
const item=one('ifood','Pedido #1234\nMaria Souza\nRua das Flores, 100 - Centro\n1x Combo Família - Casa 2\nTotal R$ 42,00');
assert.equal(item.address,'Rua das Flores, 100 - Centro');assert.ok(item.observations.includes('1x Combo Família - Casa 2'));

// Lote de linhas curtas e de plataformas diferentes: três entradas, duplicada mantida.
const lines='#1111 11111111 Ana Lima R$ 30 pago\nKeeta #2222 Beto Reis R$ 25\n#1111 11111111 Ana Lima R$ 30 pago';
const drafts=pu(lines);
assert.deepEqual(drafts.map(d=>[d.source,d.parsed.orderId,d.parsed.customerName,d.parsed.customerCharge]),[['ifood','1111','Ana Lima','30,00'],['keeta','2222','Beto Reis','25,00'],['ifood','1111','Ana Lima','30,00']]);
// A importação de uma plataforma não absorve pedido que carrega identidade de outra.
assert.equal(pm('keeta',lines).length,0);assert.equal(pm('ifood',lines).length,0);

const create=fs.readFileSync(path.join(root,'app/entregas/nova/page.tsx'),'utf8');
assert.ok(create.includes("setImportedMethodUnknown(!parsed.paymentMethod||Boolean(parsed.paymentReview))")&&create.includes('Escolha a forma de pagamento: o texto não informou.'),'sem forma, o cadastro pede confirmação');
assert.ok(create.includes("methodUnknown:!item.paymentMethod"),'cada pedido do lote pede a própria confirmação');
for(const file of ['app/entregas/nova/page.tsx','app/entregas/editar/page.tsx']){
  const src=fs.readFileSync(path.join(root,file),'utf8');
  assert.ok(src.includes('const splitActive = splitEnabled && !externalCourier && !platformManaged;')&&!src.includes('setSplitEnabled(false);},[externalCourier'),file+': modalidade não apaga a divisão');
  assert.equal((src.match(/returnToOrigin\(kept\);/g)||[]).length,4,file+': as quatro origens guardam e restauram');
}
assert.ok(fs.readFileSync(path.join(root,'app/entregas/details/page.tsx'),'utf8').includes('data-split-part'),'detalhe mostra as parcelas');
assert.ok(fs.readFileSync(path.join(root,'lib/reports/buildReportModel.ts'),'utf8').includes('reportDateKey: orderOperationalDate(delivery, routeMap)'),'Relatórios e Pedidos usam o mesmo dia operacional');
console.log('Terminal GOLD: importação sem perda, pagamento sem invenção e dados preservados.');

// §07: o Ligeiro responde às perguntas do mandato com os dados, sem inventar.
const {ligeiroAnswer}=require(path.join(root,'lib/operation/ligeiro-answers.ts'));
const route={id:'r1',name:'Rota 1',status:'aberta',motoboy_name:'João',created_at:'2026-12-25T12:00:00.000Z'};
const order=(id,day,extra={})=>({id,customer_name:'Cliente '+id,origin:'ifood',created_at:day+'T15:00:00.000Z',value:30,payment_method:'dinheiro',is_paid:false,payment_state:'collect_on_delivery',fulfillment_mode:'delivery',route_id:'',...extra});
const data={dateKey:'2026-12-25',routes:[route],deliveries:[order('a','2026-12-25'),order('b','2026-12-25',{is_paid:true,payment_state:'paid'}),order('c','2026-12-15'),order('d','2026-12-16')],
  suppliers:[{id:'s',name:'Atacado'}],supplies:[['2026-12-01',10],['2026-12-20',12]].map(([day,price],i)=>({id:'p'+i,status:'conferido',occurred_at:day,supplier_id:'s',items:[{id:'i',name:'Queijo',unit:'kg',unit_price:price,quantity:1}]})),attention:[]};
assert.match(ligeiroAnswer('Quais rotas estão abertas?',data).headline,/^1 rota aberta: 1 em montagem/);
assert.equal(ligeiroAnswer('Tem algum retorno pendente?',data).headline,'Nenhum retorno pendente.');
assert.match(ligeiroAnswer('O que falta receber?',data).headline,/30,00 em 1 pedido\./);
assert.match(ligeiroAnswer('Quais pedidos precisam de atenção?',data).headline,/Nada pedindo ação/);
assert.match(ligeiroAnswer('Por que o iFood caiu?',{...data,deliveries:data.deliveries.slice(2).concat(data.deliveries[0])}).headline,/^1 pedido, contra 2/);
assert.match(ligeiroAnswer('Qual fornecedor apresentou aumento de preço?',data).rows[0].detail,/\(\+20%\)/);
for(const search of ['Maria Souza','1234','rua das flores','retirada'])assert.equal(ligeiroAnswer(search,data),null,search);
console.log('Terminal GOLD: Ligeiro responde as perguntas operacionais.');

// §08: a mensagem de retorno é mostrada antes, sem prometer o que não foi registrado.
const {redeliveryMessage}=require(path.join(root,'lib/operation/redelivery-message.ts'));
const back={id:'x',customer_name:'Maria Souza',order_id:'1234',origin:'loja',route_id:'r',return_to_store:{attempt_id:'t1',route_id:'r',at:'2026-12-25T12:00:00.000Z'}};
assert.ok(redeliveryMessage(back).includes('Podemos combinar uma nova tentativa?')&&!redeliveryMessage(back).includes('taxa'));
assert.ok(redeliveryMessage({...back,redelivery_request:{attempt_id:'t1',version:1,status:'confirmed',fee_state:'proposed',fee_cents:500,requested_at:'2026-12-25T12:00:00.000Z'}}).includes('Você confirma?'));
const siteOrder=(extra,receipts)=>({...back,source_system:'dfl_site',order_number:'ABC12345',redelivery_fee_receipts:receipts,redelivery_request:{attempt_id:'t1',version:1,status:'confirmed',fee_state:'none',fee_cents:null,requested_at:'2026-12-25T12:00:00.000Z',...extra}});
assert.match(redeliveryMessage(siteOrder({status:'requested'})),/^Olá! Recebemos sua solicitação de nova entrega do pedido #\S+\. Vamos conferir/);
assert.match(redeliveryMessage(siteOrder({})),/aprovada sem custo adicional/);
assert.match(redeliveryMessage(siteOrder({fee_state:'proposed',fee_cents:500})),/taxa de R\$ 5,00\. Acesse Meus pedidos/);
assert.match(redeliveryMessage(siteOrder({fee_state:'accepted',fee_cents:500})),/^Recebemos seu aceite/);
assert.match(redeliveryMessage(siteOrder({fee_state:'accepted',fee_cents:500},[{attempt_id:'t1',amount_cents:500,received_at:'2026-12-25T13:00:00.000Z'}])),/^Pagamento da taxa de R\$ 5,00 confirmado/);
const declinedSite=redeliveryMessage(siteOrder({status:'declined'}));
assert.ok(/não conseguimos aprovar/.test(declinedSite)&&!/combinar uma nova|Confirma/i.test(declinedSite));
assert.ok(!redeliveryMessage(siteOrder({version:0,fee_state:'proposed',fee_cents:500})).includes('Meus pedidos'));
const refused=redeliveryMessage({...back,redelivery_request:{attempt_id:'t1',version:1,status:'declined',fee_state:'none',fee_cents:null,requested_at:'2026-12-25T12:00:00.000Z'}});
assert.ok(refused.includes('não vamos conseguir fazer uma nova tentativa')&&!/Podemos combinar uma nova tentativa|taxa/.test(refused),'recusa não volta a oferecer nova tentativa');
// R19 E06: a decisão de nova tentativa vive no hook, usado pela fila e pelo card expandido.
const returnsPage=['app/entregas/retornos/page.tsx','hooks/useRedeliveryDecision.ts'].map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n');
for(const action of ['registerCustomerReturn(delivery,input','closeRedelivery(delivery,input,','settlePendingRefund(delivery,refund','decideRedelivery(delivery,choice','acceptManualFee(delivery)']){
  const at=returnsPage.indexOf(action),guard=returnsPage.lastIndexOf('!online()',at);
  assert.ok(at>0&&guard>0&&at-guard<300,'sem conexão nada é mostrado como decidido: '+action);
}
assert.ok(returnsPage.includes('RedeliveryContact')&&fs.readFileSync(path.join(root,'app/mais/page.tsx'),'utf8').includes("'/entregas/retornos'"),'Retornos acessíveis em Mais, com prévia');
const store=fs.readFileSync(path.join(root,'store/useAppStore.ts'),'utf8');
assert.ok(store.includes('if (!awaitsServer) set((current) => ({')&&store.includes('if(awaitsServer)set(current=>'),'decisão de retorno só aparece depois do servidor');
assert.ok(returnsPage.includes('Aguardando a confirmação do servidor')&&returnsPage.includes('O servidor não confirmou. Confira o pedido antes de repetir.'));
assert.ok(/RedeliveryContact key=/.test(returnsPage),'rascunho editado não sobrevive a uma decisão nova');
console.log('Terminal GOLD: retorno com prévia e acesso.');
