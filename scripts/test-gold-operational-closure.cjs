const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
const more=read('app/mais/page.tsx'),store=read('app/loja/page.tsx'),home=read('app/page.tsx'),alerts=read('components/operation/OperationalNotifications.tsx'),center=read('components/home/OperationalCommandCenter.tsx'),db=read('store/useAppStore.ts');
for(const route of ['/clientes','/motoboys','/equipe','/estoque','/abastecimentos','/despesas','/abastecimentos/coletas']){assert.ok(store.includes(route),route+' reachable in Loja');assert.ok(!more.includes('router.push("'+route+'")')&&!more.includes("router.push('"+route+"')"),route+' not duplicated in Mais');}
assert.ok(!store.includes("router.push('/estoque/compras')")&&read('app/estoque/page.tsx').includes("label=\"Comprar\" color=\"text-amber-400\" onClick={()=>rememberAndPush('/estoque/compras')}"),'purchase planning reachable via stock without redundant Loja shortcut');
assert.ok(home.includes("const canActCurrent=(todaySelected&&!otherShift)||shiftContext.state==='open'")&&home.includes('currentOpenShift')&&home.includes('{canActCurrent&&!globalMotoboy&&<OperationalCommandCenter')&&home.includes('summaryOnly={isOwner}'));
const readiness=read('components/home/OperationReadiness.tsx');
// O sino é o acesso global; o painel só abre a Central quando há decisões além das duas à vista.
assert.ok(center.includes("summaryOnly&&!alertsOnly")&&!center.includes("dfl:open-operational-alerts")&&!readiness.includes("'Central de alertas'")&&readiness.includes('highlights.length > 2 && <button')&&readiness.includes("dfl:open-operational-alerts")&&alerts.includes('Abrir central de alertas'),'Início sem atalho redundante');
assert.ok(alerts.includes('projection.visibleActionRows.length')&&alerts.includes('data-dfl-alert-count')&&alerts.includes('projection={projection}')&&alerts.includes('actionCount=visibleProjection.visibleActionRows.length+Number(lowStock>0&&!reminders.stock)'));
for(const key of ['return-to-store','site-completion-sync','route-finish','pix-review','motoboy-settlement'])assert.ok(center.includes(key));
assert.ok(db.includes('customerRef?transaction.get(customerRef):Promise.resolve(null)')&&db.includes('customerRef && updatedCustomerData && projectionCustomerActive')&&db.includes('return !customerRef||projectionCustomerActive')&&db.includes('!contactSnap.data()?.merged_into')&&db.includes('remoteDelivery?.customer_id === customer?.id'));
assert.ok(db.includes("assertRemoteDeliveryTransition(deliveryToUpdate, remoteDelivery, dataWithTimestamp, remoteRoute, needsRoute)")&&db.includes('if(linkedContactPatch)'));
for(const p of ['app/mais/page.tsx','app/loja/page.tsx','components/home/OperationalCommandCenter.tsx','components/operation/OperationalNotifications.tsx','components/layout/Header.tsx','app/page.tsx','store/useAppStore.ts','components/home/DeliveryCard.tsx']){const ast=ts.createSourceFile(p,read(p),ts.ScriptTarget.Latest,true,p.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);assert.equal(ast.parseDiagnostics.length,0,p);}
console.log('GOLD operational closure: unique destinations, alert badge projection, Home summary, preserved critical delivery guard and optional customer projection.');

assert.ok(db.includes('conflictSnapshot.delivery=remoteDelivery')&&db.includes('syncOwnerStillCurrent(state.user?.uid,get().user?.uid)'),'strict guard recovers only already-read conflicting record for current account');
assert.ok(center.includes("'ifood-code':missingCodeDeliveries")&&center.includes('routeIfoodCodeProgress(codeDeliveries,openRouteIds)'),'iFood progress and detail queue share population');

const pixDetails=read('app/entregas/details/page.tsx'),pixCard=read('components/home/DeliveryCard.tsx');
assert.equal(ts.createSourceFile('details.tsx',pixDetails,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX).parseDiagnostics.length,0);
// R19 E04: a conferência vive num componente único, usado na ficha e no card expandido.
const pixCheck=read('components/operation/PixReceiptCheck.tsx'),pixRule=read('lib/operation/pix-receipt.ts');
for(const part of ['Chave Pix copiada','Não comprova pagamento'])assert.ok(pixDetails.includes(part),part);
for(const part of ['Confirmar recebimento','const requestNotice = canRequestPixNotice','latest.updated_at !== delivery.updated_at','await updateDelivery(delivery.id,{is_paid:true,payment_state:','lock.current','latest.payment_splits?.length','Chave Pix copiada · conferir'])assert.ok(pixCheck.includes(part),part);
assert.ok(pixRule.includes('!delivery.payment_splits?.length')&&pixRule.includes('isTrackingOwner'));
assert.ok(pixDetails.includes('<PixReceiptCheck')&&pixCard.includes('<PixReceiptCheck'),'mesma autoridade nas duas superfícies');
assert.ok(pixCard.includes('Pix pendente · chave copiada'),'o card compacto informa a chave copiada');

const pixEdit=read('app/entregas/editar/page.tsx');
const {requestEditedPixNotice}=require('./helpers/load-residual-pure.cjs').loadPure('lib/delivery-finance.ts');
assert.ok(pixEdit.includes('requestEditedPixNotice({explicit:pixExplicit,siteOwned,manualConsent:manualNoticeSelected,cashConversion:cashToPix,conversionNotice:pixConversionNotify})'));
for(const explicit of [false,true])for(const siteOwned of [false,true])for(const manualConsent of [false,true])for(const cashConversion of [false,true])for(const conversionNotice of [false,true]){
 const actual=requestEditedPixNotice({explicit,siteOwned,manualConsent,cashConversion,conversionNotice});
 assert.equal(actual,explicit&&(siteOwned||(manualConsent&&(!cashConversion||conversionNotice))));
}
assert.ok(pixRule.includes('delivery.notify_whatsapp === true && delivery.manual_messaging_opt_in_v1 === true'));
for(const ui of [pixEdit,pixDetails,pixCheck]){assert.ok(!ui.includes('setPixNotify')&&!ui.includes('canNotifyPixConfirmation()'),'sem segundo opt-in nem bloqueio da baixa por consulta de mensageria');}

assert.ok(!home.includes('stockBelowMinimum')&&!home.includes('Conferir reposição antes de iniciar a operação'),'no duplicate stock banner in empty Home');
assert.ok(alerts.includes('Conferir estoque')&&alerts.includes('Adiar 1h')&&alerts.includes('Reativar alerta de estoque'),'stock actions remain in central');
