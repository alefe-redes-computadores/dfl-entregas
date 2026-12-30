const fs=require('fs');
const read=f=>fs.readFileSync(f,'utf8');
const ok=(v,m)=>{if(!v)throw new Error(`V25.2: ${m}`);console.log('OK:',m)};

const details=read('app/entregas/details/page.tsx');
const route=read('components/home/RouteAccordion.tsx');
const store=read('store/useAppStore.ts');

console.log('=== BALCÃO / RETIRADA ===');
ok(details.includes("mode === 'counter'"),'ficha reconhece Balcão explicitamente');
ok(details.includes("router.replace(operationalBackTarget('/entregas/details',searchParams.toString())||'/');"),
  'conclusão retorna ao contexto válido ou Home após persistência');
const executeStart=details.indexOf('const executeCompletion');
const executeEnd=details.indexOf('const handleCompletionAction',executeStart);
const execute=details.slice(executeStart,executeEnd);
ok(execute.includes('await updateDelivery(delivery.id, payload)'),
  'retorno só ocorre depois da persistência da baixa');
ok(execute.includes("router.replace(operationalBackTarget('/entregas/details',searchParams.toString())||'/');") && execute.indexOf('await updateDelivery(delivery.id, payload)') < execute.indexOf("router.replace(operationalBackTarget('/entregas/details',searchParams.toString())||'/');"),
  'navegação contextual não antecede a gravação');
ok(details.includes("if (logistics) {") && details.includes("if (!route && !siteDeparture) {"),
  'validação de rota continua restrita às entregas logísticas');

console.log('\n=== PÓS-ROTA IFOOD ===');
ok(store.includes('Encerrar a rota não significa que os pedidos já foram confirmados'),
  'fechamento mantém separação entrega concluída x confirmação externa');
ok(store.includes("id: `ifood-route-${delivery.id}`"),
  'pendência pós-rota possui identidade idempotente por entrega');
ok(store.includes(".filter((delivery) => delivery.origin === 'ifood' && delivery.completed === true && !isCancelledSiteDelivery(delivery) && !motoboyConfirmsIfood)") &&
   store.includes("item.id === routeBeforeClose.motoboy_id && item.ifood_confirmation_mode === 'motoboy'") &&
   store.includes('if (closure.firstClosure && routePendingCount > 0 && !motoboyConfirmsIfood)') &&
   store.includes('addIfoodPendingConfirmations(confirmationItems)'),
  'fila externa idempotente somente para iFood ativo, nao cancelado, sob responsabilidade da loja');
ok(store.includes("status: 'pending'") && store.includes('addIfoodPendingConfirmations(confirmationItems)'),
  'fechamento prepara fila externa');
ok(store.includes("existing.status === 'resolved'") &&
   store.includes("? 'resolved'"),
  'pendência resolvida não ressuscita ao reconciliar a fila');
ok(store.includes('orderConfirmationCode(delivery.confirmation_code)') &&
   !store.slice(store.indexOf('      closeRoute: async'), store.indexOf('      reopenRoute: async')).includes('customer?.last_confirmation_code'),
  'fila pós-rota usa código do pedido, nunca histórico de outro pedido');
ok(store.includes('notifyIfoodRoutePending('),
  'rota fechada pode notificar confirmações externas pendentes');

console.log('\n=== CTA PÓS-ROTA ===');
ok(route.includes('.ifoodPendingConfirmations') &&
   route.includes("(item.status || 'pending') === 'pending'"),
  'CTA considera somente pendências externas ainda abertas');
ok(route.includes("label: 'Confirmar iFood'"),
  'fechamento oferece ação explícita Confirmar iFood');
ok(route.includes('router.push(href)'),
  'ação pós-rota navega para a fila correspondente');

console.log('\n============================================================');
console.log(' DFL V25.2 — CONTRATOS OK');
console.log('============================================================');
