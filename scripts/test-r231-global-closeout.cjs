#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const read = file => fs.readFileSync(file, 'utf8');
let passed = 0;
const check = (value, label) => { assert.ok(value, 'R231: ' + label); passed++; console.log('R231 OK:', label); };
const targets = [
  'lib/operation/pwa-reload-guard.ts',
  'components/pwa/PwaRuntime.tsx',
  'components/stock-supplies/StockSupplyForm.tsx',
  'components/operation/ConnectivityRecovery.tsx',
  'components/store/SiteInboxPanel.tsx',
  'components/home/DeliveryCard.tsx',
];
for (const path of targets) {
  const tree = ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,path.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  check(tree.parseDiagnostics.length === 0, 'AST sem erro: ' + path + ' ' + tree.parseDiagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join(' | '));
}
const src=read('lib/operation/pwa-reload-guard.ts');
const built=ts.transpileModule(src,{fileName:'pwa-reload-guard.ts',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
check((built.diagnostics||[]).every(d=>d.category!==ts.DiagnosticCategory.Error),'helper compila sem diagnóstico');
const m={exports:{}};
vm.runInNewContext(built.outputText,{module:m,exports:m.exports,Number}, {filename:'pwa-reload-guard.ts',timeout:1200});
const safe=m.exports.mayApplyPwaUpdate;
check(typeof safe==='function','política de PWA é testável separadamente');
for (const [context,expected,label] of [
 [{pendingWrites:0,unverifiedWrites:0,editingForm:false},true,'sem pendências e sem edição pode atualizar'],
 [{pendingWrites:1,unverifiedWrites:0,editingForm:false},false,'uma gravação bloqueia reload'],
 [{pendingWrites:99,unverifiedWrites:0,editingForm:false},false,'fila longa bloqueia reload'],
 [{pendingWrites:0,unverifiedWrites:1,editingForm:false},false,'operação incerta bloqueia reload'],
 [{pendingWrites:0,unverifiedWrites:4,editingForm:false},false,'pendências antigas não liberam atualização'],
 [{pendingWrites:0,unverifiedWrites:0,editingForm:true},false,'rascunho em edição bloqueia reload'],
 [{pendingWrites:1,unverifiedWrites:1,editingForm:true},false,'todos os bloqueios coexistem'],
 [{pendingWrites:NaN,unverifiedWrites:0,editingForm:false},false,'contador inválido é conservador'],
 [{pendingWrites:Infinity,unverifiedWrites:0,editingForm:false},false,'contador infinito é conservador'],
 [{pendingWrites:-1,unverifiedWrites:0,editingForm:false},false,'contador negativo nunca libera'],
 ]) check(safe(context)===expected,label);
const pwa=read('components/pwa/PwaRuntime.tsx');
check(pwa.includes("readWriteJournal(owner)")&&pwa.includes("writeJournalSummary("),'PWA consulta status do diário R230');
check(pwa.includes("document.querySelector('[data-dfl-unsaved-form=\"true\"]')"),'PWA consulta edição ainda ativa');
check(pwa.includes('mayApplyPwaUpdate({')&&pwa.includes('pendingWrites: journal.pending')&&pwa.includes('unverifiedWrites: journal.unverified'),'PWA usa política central para reload');
check(pwa.indexOf('mayApplyPwaUpdate({')<pwa.indexOf('window.location.reload();'),'reload sucede a proteção');
check(pwa.includes("window.addEventListener(WRITE_JOURNAL_EVENT, applyUpdateWhenSafe)"),'pendências confirmadas reavaliam atualização');
check(pwa.includes("'dfl:operation-form-state'"),'estado do formulário reavalia atualização');
check(pwa.includes("'controllerchange'")&&pwa.includes("'SKIP_WAITING'")&&pwa.includes("await registration.update()"),'autoridade SW e atualização preservadas');
check(pwa.includes('Capacitor.isNativePlatform()'),'APK não registra worker');
check(pwa.includes('disposed = true;')&&pwa.includes('removeEventListener(WRITE_JOURNAL_EVENT')&&pwa.includes("removeEventListener('focus'"),'listeners PWA limpos no unmount');
check(!/getDocs\(|onSnapshot\(|runTransaction\(|setDoc\(/.test(pwa),'PWA não adiciona consultas nem escritas Firestore');
const supply=read('components/stock-supplies/StockSupplyForm.tsx');
check(supply.includes("data-dfl-unsaved-form={dirty || submitting ? 'true' : undefined}"),'compra marca rascunho/commit em curso');
check(supply.includes("new Event('dfl:operation-form-state')"),'mudança de edição notifica runtime');
check(supply.includes('await onSubmit({')&&supply.includes('submitInFlight.current = true;'),'compra mantém persistência e trava de duplo toque');
check(/finally\s*\{\s*submitInFlight\.current = false;/.test(supply),'compra libera lock no finally (V100.2)');
check(supply.includes('writeStockSupplyDraft(draftKey, formDraft)'),'rascunho preservado quando confirmação falha');
const recovery=read('components/operation/ConnectivityRecovery.tsx');
// A leitura já realizada por refresh retorna o resumo do mesmo diário.
check(recovery.includes('const summary = writeJournalSummary(journal);')&&recovery.slice(recovery.indexOf('const refresh = () => {'),recovery.indexOf('return summary;')).split('readWriteJournal(').length===2&&recovery.includes('return summary;')&&recovery.includes('const hasUnverified = refresh().unverified > 0'),'recuperação distingue operação de reinício sem segunda leitura do diário');
const journalModule={exports:{}};
vm.runInNewContext(ts.transpileModule(read('lib/operation/operational-write-journal.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{module:journalModule,exports:journalModule.exports});
const summarize=journalModule.exports.writeJournalSummary;
check(summarize([{status:'pending'}]).unverified===0,'operação viva não equivale a reinício incerto');
check(summarize([{status:'unverified'}]).unverified===1,'operação de reinício exige reconciliação');
check(summarize([{status:'failed'},{status:'confirmed'},{status:'reviewed'}]).unverified===0,'recibos resolvidos não simulam pendência incerta');
check(recovery.includes('const wasOffline = offlineSeen.current || hasUnverified'),'retomada permite reconsultar histórico incerto');
check(recovery.includes("document.addEventListener('visibilitychange', onForeground)")&&recovery.includes("window.addEventListener('dfl:app-foreground', onForeground)"),'retomada PWA e APK tratada');
check(recovery.includes('lastAttempt.current = Date.now();')&&recovery.indexOf('lastAttempt.current = Date.now();') > recovery.indexOf('timer.current = setTimeout('),'cooldown só inicia quando consulta realmente ocorre');
check(recovery.includes('mayReconcileAfterReconnect({')&&recovery.includes('RECONNECT_DELAY_MS'),'cooldown e política R230 preservados');
check(!/setInterval\(|onSnapshot\(|getDocs\(/.test(recovery),'nenhum polling ou listener Firestore novo');
check(recovery.includes('authenticated:Boolean(owner&&current.user?.uid===owner&&current.authLoaded)')&&recovery.includes('syncing:current.isSyncing')&&recovery.indexOf('mayReconcileAfterReconnect({wasOffline:')>recovery.indexOf('timer.current = setTimeout('),'reconciliação não cruza login ou sync concorrente: validação no despacho');
const reconnectSource=read('lib/operation/reconnect-policy.ts');
const reconnectModule={exports:{}};vm.runInNewContext(ts.transpileModule(reconnectSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{module:reconnectModule,exports:reconnectModule.exports});
const dispatchContext={wasOffline:true,online:true,authenticated:true,hydrated:true,syncing:false,elapsedSinceLastAttemptMs:180000,hasSyncError:true,hasUnverifiedWrite:false};
check(reconnectModule.exports.mayReconcileAfterReconnect(dispatchContext),'despacho válido');
check(!reconnectModule.exports.mayReconcileAfterReconnect({...dispatchContext,authenticated:false}),'troca de conta bloqueia despacho');
check(!reconnectModule.exports.mayReconcileAfterReconnect({...dispatchContext,syncing:true}),'sync concorrente bloqueia despacho');
const inbox=read('components/store/SiteInboxPanel.tsx');
check(inbox.includes('useDeferredValue(search)')&&inbox.includes('useDeferredValue(historySearch)'),'buscas da Caixa de Entrada são deferidas');
check(inbox.includes('projection.rows.filter')&&inbox.includes('searchSiteInboxRows('),'projeção canônica preservada');
check(inbox.includes('),[projection,filter,deferredSearch,focusedId])'),'busca deferida depende do termo estável');
check(inbox.includes('},[history,deferredHistorySearch,historyStatus])'),'histórico não filtra a cada tecla urgente');
check(inbox.includes('siteAllocationPreflight')&&inbox.includes('acknowledgeSiteOrders'),'alocação e recibo Site preservados');
check(!/\b(?:onSnapshot|getDocs)\s*\(/.test(inbox),'busca não acrescenta consulta Firebase');
const card=read('components/home/DeliveryCard.tsx');
const pinStore=read('store/useAppStore.ts');
check(card.includes("confirmRouteStopFeedback(route.id, delivery.id, next ? 'pin' : 'unpin')")&&card.includes("confirmRouteStopFeedback(route.id, delivery.id, 'move')"),'fixação e movimento mantêm semântica distinta com agrupamento por rota');
check(card.includes('await setStopPinned(route.id, delivery.id, next)')&&pinStore.includes('const members = candidates.filter((item) => deliveryStopKey(item) === key);'),'parada multipedido fixada como grupo');
check(pinStore.includes('queueDeliveryDocuments(queueEntityWrite, members.map((item) => item.id)')&&pinStore.includes('refs.forEach((ref) => transaction.update(ref, {')&&pinStore.includes('const snapshots = await Promise.all([transaction.get(routeRef)'),'escrita multipedido usa transacao atomica e lock');
check(card.indexOf('await setStopPinned(route.id, delivery.id, next)')<card.indexOf('confirmRouteStopFeedback(route.id, delivery.id, next')&&card.includes('aria-busy={reorderBusy}')&&read('lib/operational-toast.ts').includes('duration: 1800'),'feedback local termina após confirmação e tem duração finita');
check(card.includes('toast.error(error instanceof Error')&&pinStore.includes("recordActionLatency('stop_pin_commit'")&&pinStore.includes('throw error;'),'falha de fixacao nao simula sucesso nem parcialidade');
check(card.includes("if (dx < 0 && swipeCanCompleteOrUndo) void handleTriggerAction('complete')"),'gesto baixa/desfazer R229 preservado');
const pre=read('scripts/pre-apk.cjs');
for (const file of ['scripts/test-r231-global-closeout.cjs','scripts/test-r230-offline-recovery.cjs','scripts/test-r229-r3-swipe-undo.cjs','scripts/test-r228-r4-regression-compat.cjs'])
  check(pre.includes(`'${file}'`),'regressão preservada no PRE-APK: '+file);

// Fechamento transversal: proteger os pontos reportados antes da abertura.
const store = read('store/useAppStore.ts');
check(store.includes('changedRouteOrderDocuments(routeDeliveries, normalized, metadata)'), 'R229 não regrava todos os registros a cada seta');
check(store.includes('withRouteOrderWriteLock(routeId') && store.includes('queueDeliveryDocuments(queueEntityWrite,'), 'ordem mantém fila/lock transacional');
check(store.includes("beginOperationalWrite('route_order'") && store.includes("beginOperationalWrite('stock_integration'"), 'diário R230 continua observando rota e estoque');
check(store.includes('assertFreshRemoteImportIds('), 'importação com ID de plataforma permanece idempotente');
check(store.includes('runTransaction(db, async (transaction)'), 'estoque e operações críticas mantêm Firestore transacional');
check(store.includes('isCancelledSiteDelivery('), 'pedidos Site cancelados continuam protegidos');
const sparseOrder = read('lib/operation/route-sparse-order.ts');
check(sparseOrder.includes('changedRouteOrderDocuments') && !sparseOrder.includes('firebase/firestore'), 'diff de rota permanece helper puro');
const picker = read('components/stock-supplies/StockProductPicker.tsx');
check(picker.includes('window.visualViewport') && picker.includes('Resultados da busca'), 'modal de produto preserva suporte ao teclado Android');
const stockGuard = read('lib/stock-recommendation-guard.ts');
check(stockGuard.includes('configuredDeficit') && stockGuard.includes('observed>=21'), 'reposição não ignora mínimo/ideal configurados');
const siteInbox = read('components/store/SiteInboxPanel.tsx');
check(siteInbox.includes('siteAllocationPreflight') && siteInbox.includes('allocateSiteDelivery'), 'entrada do Site mantém alocação explícita de rota');
for (const regression of [
  'scripts/test-r228-operation-polish.cjs',
  'scripts/test-r228-r2-intelligent-routes.cjs',
  'scripts/test-r228-r3-parser-speed-status.cjs',
  'scripts/test-r227-operational-fastlane.cjs',
  'scripts/verify-v66-route-cancellation.cjs',
]) check(pre.includes(`'${regression}'`), 'regressão essencial preservada: ' + regression);

console.log(`R231 FECHAMENTO PREMIUM: ${passed} verificações aprovadas.`);
