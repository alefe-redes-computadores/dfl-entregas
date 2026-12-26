/** Adendo do dono (25/12): pedido iFood pago antecipado vira Pix pago; ambíguo nunca é presumido. Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {parseMarketplaceOrders:pm,parseUniversalOrders:pu}=require(path.join(root,'lib/operation/marketplace-text-parser.ts'));
const base='Pedido #1234\nLocalizador 12345678\nMaria Souza\nRua das Flores, 100 - Centro\nEntrega própria da loja\n';
const read=tail=>{const list=pm('ifood',base+tail);assert.equal(list.length,1,tail);return list[0];};
const state=o=>[o.isPaid,o.paymentMethod,o.customerCharge,o.changeFor,Boolean(o.paymentReview)];
const paid=(tail,method='pix')=>{const o=read(tail);assert.deepEqual(state(o),[true,method,'45,90','',false],tail);assert.equal(o.address,'Rua das Flores, 100 - Centro',tail);assert.equal(o.customerName,'Maria Souza',tail);};

for(const tail of ['Total R$ 45,90\nPago online','Total R$ 45,90\nPagamento online','Total R$ 45,90\nPago pelo app','Pago via iFood\nTotal: R$ 45,90',
  'Total R$ 45,90\nPagamento antecipado','Total R$ 45,90\nPedido pago. Não cobrar na entrega','Total R$ 45,90\nNão precisa cobrar na entrega',
  'Total do pedido R$ 45,90\nPagamento realizado pelo app\nCobrar do cliente: R$ 0,00','Total R$ 45,90\nValor a cobrar: R$ 0,00','Total R$ 45,90\nNão cobrar do cliente',
  'Total R$ 45,90\nForma de pagamento: online','R$ 45,90 (pago)']) paid(tail);
// Forma dita é preservada; vale e carteiras continuam pedindo a forma.
paid('Valor: R$ 45,90\nPago online - Crédito','cartao');paid('Total R$ 45,90\nPago online - Pix');paid('Total R$ 45,90\nVale refeição (pago online)',null);
// Nunca presumir: pendente, recusado, a receber, contraditório ou só "antecipado".
for(const tail of ['Total R$ 45,90\nPedido antecipado','Total R$ 45,90\nPagar online na entrega','Total R$ 45,90\nAguardando pagamento online',
  'Total R$ 45,90\nPagamento online não aprovado','Total R$ 45,90\nPagamento antecipado recomendado','Total R$ 45,90\nCobrar na entrega','Total R$ 45,90\nNão cobrar taxa de entrega',
  'Total R$ 45,90\nPago online\nCobrar taxa na entrega: R$ 5,00','Total R$ 45,90\nPago online\nValor a cobrar: R$ 45,90','Total R$ 45,90\nPago online\nTroco para R$ 50,00',
  'Cliente paga R$ 45,90 em dinheiro','Cliente paga: R$ 45,90']) assert.equal(read(tail).isPaid,false,tail);
assert.equal(read('Total R$ 45,90\nPago online\nTroco para R$ 50,00').paymentReview,true);
// Lote e leitura automática de origem seguem a mesma regra; outras plataformas não mudam.
assert.equal(pu(base+'Total R$ 45,90\nPago online','ifood')[0].parsed.paymentMethod,'pix');
assert.equal(pm('keeta','#5521 Maria Souza 30 reais pago')[0].paymentMethod,null);
// Formulários: Pago manual completa a forma sem apagar escolha explícita.
const create=fs.readFileSync(path.join(root,'app/entregas/nova/page.tsx'),'utf8'),edit=fs.readFileSync(path.join(root,'app/entregas/editar/page.tsx'),'utf8');
assert.ok(create.includes("activeMethodUnknown || activePaymentMethod === 'dinheiro')) { setActivePaymentMethod('pix'); setActiveChangeFor('')"));
assert.ok(create.includes("if (origin === 'ifood') setActiveMethodSuggested(true)"),'Pix preenchido pelo app fica marcado como sugestão');
assert.ok(edit.includes("!isPaid && paymentMethod === 'dinheiro') { setPaymentMethod('pix'); if (origin === 'ifood') setMethodSuggested(true); setChangeFor('')"));
assert.ok(edit.includes('if(!(parsed.paymentMethodAssumed&&isPaid)){setPaymentMethod'),'releitura não troca a forma já registrada');
console.log('ONE iFood prepaid PASS');
