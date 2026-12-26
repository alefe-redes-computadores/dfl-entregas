const fs = require('node:fs');

const read = (file) => fs.readFileSync(file, 'utf8');
const ok = (condition, label) => {
  if (!condition) throw new Error(`R69 99Food: ${label}`);
  console.log('OK:', label);
};

const types = read('types/index.ts');
const mode = read('lib/delivery-mode.ts');
const parser = read('lib/operation/order-field-reader.ts');
const inbox = read('lib/delivery-inbox.ts');
const inboxPage = read('app/loja/caixa-de-entrada/page.tsx');
const create = read('app/entregas/nova/page.tsx');
const edit = read('app/entregas/editar/page.tsx');
const report = read('lib/reports/buildReportModel.ts');

ok(types.includes("'food99'") && types.includes("'external_delivery'"), 'origem e modalidade externa são contratos distintos');
ok(types.includes("logistics_provider?: LogisticsProvider"), 'responsável logístico fica explícito e extensível');
ok(mode.includes("external_delivery") && !mode.includes("getFulfillmentMode(delivery) !== 'pickup'"), 'entrega da plataforma não é rota DFL');
{const {loadPure:pure}=require('./helpers/load-residual-pure.cjs');const [got]=pure('lib/operation/order-field-reader.ts').readOrderFields('food99','Pedido: 123456\nID iFood: 75400962\nCliente: Ana Lima');
ok(parser.includes("ifoodId: ''") && got.orderId==='123456' && got.ifoodId==='' && got.confirmationCode==='' && got.customerCharge==='', 'pedido de seis dígitos não herda ID ou código iFood nem vira valor');}
const {loadPure}=require('./helpers/load-residual-pure.cjs');
const market=loadPure('lib/operation/marketplace-text-parser.ts');
const quality=loadPure('lib/ifood-parser-quality.ts');
const raw='99Food\nPedido: 123456\nCliente: Ana\nTotal: R$ 42,00\nPagamento: Pix';
const candidate=market.parseUniversalOrders(raw)[0];
ok(candidate.source==='food99'&&candidate.parsed.orderId==='123456'&&!candidate.parsed.ifoodId,'Caixa reconhece 99Food sem herdar ID iFood');
ok(!quality.orderReviewFields(candidate.parsed,'food99').includes('endereço')&&quality.orderReviewFields(candidate.parsed,'food99','delivery').includes('endereço'),'endereço obrigatório somente para rota DFL');
ok(
  read('lib/operation/marketplace-text-parser.ts').includes("origin==='food99'") &&
  inboxPage.includes("importSource==='auto'") &&
  read('lib/operation/marketplace-text-parser.ts').includes('readOrderFields(origin,input)') &&
  inboxPage.includes("['food99','99Food']") &&
  inboxPage.includes('createInboxDraft(') &&
  inboxPage.indexOf('parseUniversalOrders(raw,importSource')>=0 && inboxPage.indexOf('parseUniversalOrders(raw,importSource') < inboxPage.indexOf('createInboxDraft('),
  'Caixa reconhece 99Food, normaliza antes do rascunho e preserva seleção da origem');
ok(create.includes("marketplaceModes?.food99 === 'dfl'") && create.includes("'external_delivery'") && create.includes("logistics_provider:fulfillmentMode==='delivery'?'dfl'"), 'cadastro não cria rota ou motoboy para entrega 99');
ok([create,edit].every(source=>source.includes('!/^(?:\\d{4}|\\d{6})$/.test(orderId)')), 'criação e edição validam quatro ou seis dígitos');
ok(report.includes('totalDeliveries: dflLogisticsCurrent.length') && report.includes("if (raw === 'food99') return '99Food'"), 'receita/origem preservadas sem inflar entregas DFL');

const ids=loadPure('lib/operation/delivery-import-identity.ts');

for(const channel of ['keeta','food99']){
 const real='0535\n\n50.00\n\nBeatriz Aparecida da Silva';
 const readOne=text=>market.parseMarketplaceText(channel,text);
 const item=readOne(real);
 ok(readOne('0535 50.00 Beatriz Aparecida da Silva')?.customerName===item?.customerName,'VII: campos na mesma linha');
 ok(item?.orderId==='0535'&&item.customerCharge==='50,00'&&item.customerName==='Beatriz Aparecida da Silva','VII: exemplo produtivo '+channel);
 ok(!item.isPaid&&!item.paymentMethod&&!quality.orderReviewFields(item,channel,'external_delivery').length,'VII: plataforma não é liquidação');
 ok(quality.orderReviewFields(item,channel,'delivery').includes('forma de pagamento'),'VII: cobrança própria exige revisão');
 ok(quality.orderReviewFields({...item,paymentReview:true},channel,'external_delivery').includes('forma de pagamento'),'VII: conflito explícito preservado');
 for(const money of ['50,00','R$ 50,00','R$50.00','50.00']){
   const fields=['0535',money,'María D’Ávila dos Santos'];
   for(let i=0;i<3;i++)for(const row of [fields,[...fields].reverse()]){
     const parsed=readOne([...row.slice(i),...row.slice(0,i)].join(' | '));
     ok(parsed?.orderId==='0535'&&parsed.customerCharge==='50,00'&&parsed.customerName===fields[2],'VII: ordem, acentos e moeda');
   }
 }
 const mixed=readOne(real+'\n(34) 99999-0000\nRua das Flores, 50\n2x Batata');
 ok(mixed?.orderId==='0535'&&mixed.phone==='34999990000'&&mixed.address==='Rua das Flores, 50'&&mixed.customerCharge==='50,00','VII: telefone, endereço, quantidade');
 const partial=readOne('0535\nAna Maria');
 ok(partial?.orderId==='0535'&&!partial.customerCharge&&partial.customerName==='Ana Maria','VII: leitura parcial');
 const amounts=readOne(real+'\n70,00');
 ok(amounts?.financialReview&&!amounts.customerCharge&&amounts.orderId==='0535','VII: valores conflitantes');
 ok(!readOne(real+'\n0536'),'VII: múltiplos números não se misturam');
 ok(!readOne('34999990000\n50,00\nAna Maria')?.orderId,'VII: telefone nunca vira número');
 ok(!readOne(real+'\nMaria Helena')?.customerName,'VII: nomes concorrentes');
 const draft=market.parseUniversalOrders(real,channel);
 ok(draft.length===1&&draft[0].parsed.orderId==='0535','VII: mesma leitura na Caixa');
 const doc=ids.deliveryImportDocumentId({origin:channel,order_id:'0535',created_at:'2026-12-17T20:00:00Z'});
 ok(doc&&doc.includes('-0535-')&&doc.includes(channel),'VII: chave comercial preserva zeros e origem');
}

console.log('\nV112 R69 99FOOD: CONTRATOS OK');
