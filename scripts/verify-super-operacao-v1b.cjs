const fs=require('fs'),r=p=>fs.readFileSync(p,'utf8');
const f={
 route:r('components/home/RouteAccordion.tsx'), wa:r('lib/whatsapp.ts'),
 phone:r('lib/phone.ts'), change:r('lib/route-change-plan.ts'),
 store:r('store/useAppStore.ts'), nova:r('app/entregas/nova/page.tsx'),
 edit:r('app/entregas/editar/page.tsx'), customer:r('components/customers/CustomerForm.tsx')
};
const c=[
 ['3 tipos no copiador',f.route.includes('msgType: 1 | 2 | 3')],
 ['card Dinheiro no sheet',f.route.includes('Dinheiro da rota')],
 ['clipboard msg3',f.route.includes('messages[msgType - 1]') && f.route.includes('navigator.clipboard.writeText(message)')],
 ['msg2 sem troco da bag no rótulo',f.route.includes('Somente texto') && f.route.includes('handleCopyMessage(2)')],
  ['msg3 gerada',f.wa.includes('DINHEIRO DA ROTA · ${routeLabel}')&&f.wa.includes("formatOperationalDriverMessage(messageDetailMode === 'guided' ? msg3 : compactMoney)")&&f.wa.includes('TOTAL BRUTO A TRAZER PARA A LANCHONETE')&&f.wa.includes('changePlan.flow.tenderedCash')],
 ['motor financeiro único',f.change.includes("routeCashFlow")],
 ['telefone central',f.phone.includes('normalizeBrazilPhone')&&f.nova.includes('formatBrazilPhone')&&f.edit.includes('formatBrazilPhone')],
 ['customer central',f.customer.includes('formatBrazilPhone')],
['smart não trava tudo', !fs.readFileSync('components/home/RouteAccordion.tsx','utf8').includes('order_locked: optimizerEdited')],
['reorder usa autoridade única por parada', f.store.includes('moveStopToIndex(pending, deliveryId') && !f.store.includes("throw new Error('Destrave a parada antes de reordenar.')")],
 ['helpers sem firestore',!f.phone.includes('firebase')&&!f.change.includes('firebase')&&!f.change.includes('getDocs(')],
];
let bad=0;for(const [n,ok] of c){console.log(`${ok?'OK':'ERRO'}: ${n}`);if(!ok)bad++}
if(bad)process.exit(1);console.log('\nSUPER OPERAÇÃO V1B: contratos OK');
