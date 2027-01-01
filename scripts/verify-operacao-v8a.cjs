const fs=require('fs');

const files={
  types:fs.readFileSync('types/index.ts','utf8'),
  finance:fs.readFileSync('lib/delivery-finance.ts','utf8'),
  inbox:fs.readFileSync('lib/delivery-inbox.ts','utf8'),
  nova:fs.readFileSync('app/entregas/nova/page.tsx','utf8'),
  editar:fs.readFileSync('app/entregas/editar/page.tsx','utf8'),
  card:fs.readFileSync('components/home/DeliveryCard.tsx','utf8'),
};

const checks=[
  ['tipo financeiro explícito',files.types.includes("export type DeliveryPaymentState =")],
  ['Delivery persiste payment_state',files.types.includes('payment_state?: DeliveryPaymentState;')],
  ['legado possui fallback financeiro',files.finance.includes('deriveDeliveryPaymentState')],
  ['input novo normaliza estado',files.finance.includes('paymentStateForInput')],
  ['Pix pendente é explícito',files.finance.includes("'Pix a receber na entrega'") && files.finance.includes("return 'Pagamento pendente'")],
  ['nova multi-order persiste estado',files.nova.includes('paymentStateForInput(draft.paymentMethod,draft.isPaid,externalCourier)')&&files.nova.includes('platformManaged?{...platformPaymentRecord()')&&files.nova.includes('platformEncoding(fulfillmentMode,draft.platformPaid)')&&files.nova.includes("payment_state:splitEnabled?'collect_on_delivery'")],
  ['nova comum persiste estado',files.nova.includes('paymentStateForInput(paymentMethod,isPaid,externalCourier)')&&files.nova.includes('platformManaged?{...platformPaymentRecord()')&&files.nova.includes('platformEncoding(fulfillmentMode,platformPrepaid===true)')],
  ['edição persiste estado',files.editar.includes('paymentStateForInput(paymentMethod,isPaid,externalCourier)')&&files.editar.includes('platformPaymentRecord()')],
  ['card usa semântica central',files.card.includes('deliveryPaymentStateLabel(delivery)')],
  ['duplicidade fraca antiga removida',!files.inbox.includes('Mesmo cliente e endereço já aparecem nas entregas carregadas')],
  ['duplicidade conservadora por dia+valor',files.inbox.includes('Mesmo cliente, endereço e valor já foram lançados nessa data') && files.inbox.includes('draftDay || spDay(')],
];

let bad=0;
for(const [name,ok] of checks){
  console.log(`${ok?'OK':'ERRO'}: ${name}`);
  if(!ok) bad++;
}

for(const file of ['lib/delivery-inbox.ts','lib/delivery-finance.ts']){
  const source=fs.readFileSync(file,'utf8');
  if(/\b(getDocs|getDoc|onSnapshot|collection|query)\s*\(/.test(source)){
    console.error('ERRO: leitura Firestore introduzida em',file);
    bad++;
  }
}

if(bad){
  console.error(`\nOPERAÇÃO V8A: ${bad} contrato(s) falharam.`);
  process.exit(1);
}
console.log('\nOPERAÇÃO V8A: contratos OK');
