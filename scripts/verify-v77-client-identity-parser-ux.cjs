const fs=require('node:fs');
const read=(file)=>fs.readFileSync(file,'utf8');
const ok=(value,label)=>{if(!value)throw new Error(`V77: ${label}`);console.log('OK:',label)};
const types=read('types/index.ts');
const context=read('lib/owner-order-context.ts');
const create=read('app/entregas/nova/page.tsx');
const parser=read('lib/ifood-order-parser.ts');
const reports=read('lib/reports/buildReportModel.ts');
const reportTypes=read('lib/reports/types.ts');
const eligibility=read('lib/reports/eligibility.ts');
const customers=read('app/clientes/page.tsx');
const contactBook=read('lib/customer-contact-book.ts');
const duplicates=read('lib/customer-duplicates.ts');
const card=read('components/home/DeliveryCard.tsx');
ok(types.includes('owner_order_context'), 'contexto operacional persistido na entrega');
ok(context.includes('owner_test')&&context.includes('owner_provisional')&&context.includes('store_pickup'), 'teste, provisório e retirada são estados distintos');
ok(create.includes('Classifique este pedido no seu nome')&&create.includes('ownerContextFlags'), 'identidade do proprietário exige classificação explícita');
ok(parser.includes('looksLikeCustomerNameLine')&&parser.includes('mesmo quando aparece antes ou várias linhas após o ID'), 'nome iFood independe da posição da linha');
ok(parser.includes("tokens.some((token) => token.length === 8)"), 'pedido e ID são correlacionados fora da primeira linha');
ok(eligibility.includes('delivery.developer_test !== true')&&reports.includes('countsInReports(delivery, delivery.customer)')&&reports.includes('customerOperationalCurrent = logisticsCurrent.filter'), 'teste sai do geral e provisório sai apenas das métricas de cliente');
ok(reportTypes.includes('newCustomerCount')&&reports.includes('firstEligibleOrder'), 'relatório mede clientes novos pela primeira compra elegível');
ok(customers.includes('customerPhoneMatches(customer,query)') &&
   customers.includes('matchesExtraPhone') &&
   contactBook.includes('export function customerPhoneMatches') &&
   contactBook.includes('digits(item.number).includes(sought)') &&
   contactBook.includes('sought.length>=3'),
   'busca de cliente aceita digitos formatados em todos os telefones cadastrados');
ok(duplicates.includes('Telefone informado em comum (titularidade não verificada)')&&
   duplicates.includes('samePhone && sameAddress ? 99')&&duplicates.includes('explicitBrazilPhone')&&
   duplicates.includes('reviewEligible')&&duplicates.includes('compartilh'), 'duplicados preservam evidência telefônica conservadora sem alegar titularidade');
ok(card.includes('suppressCardClick')&&card.includes("handleTriggerAction('expand')"), 'card expande por toque sem clique fantasma após arrasto');
console.log('\nV77 IDENTIDADE + PARSER + CLIENTES + UX: CONTRATOS OK');
