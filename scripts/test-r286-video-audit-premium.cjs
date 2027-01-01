#!/usr/bin/env node
/* R286: contratos de não mutação, relatório visual e regressão operacional. */
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');let checks=0;
const ok=(cond,label)=>{assert.ok(cond,'R286: '+label);checks++};
const eq=(a,b,label)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),'R286: '+label);checks++};
const mod={exports:{}};
const src=read('lib/motoboy-settlement-visual.ts');
const generated=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}});
vm.runInNewContext(generated.outputText,{module:mod,exports:mod.exports}, {filename:'lib/motoboy-settlement-visual.ts'});
const {settlementVisualLines,settlementAdjustmentText}=mod.exports;
for(const [category,reason,expected] of [['Fanta 1L','Fanta 1L','Fanta 1L'],['Busca de pães','Buscar pães','Busca de pães · Buscar pães'],['Pai ero','  pai   ero ','pai ero'],['Combustível','Posto do bairro','Combustível · Posto do bairro'],['','Motivo','Motivo'],['Ajuste','','Ajuste'],['','','Motivo não informado']])eq(settlementAdjustmentText(category,reason),expected,'texto de acerto preserva motivos sem duplicação');
const adjusted=settlementVisualLines([
 {kind:'meal',description:'Consumo / lanche',amount:28,direction:'deduction'},
 {kind:'advance',description:'Adiantamento de ontem',amount:50,direction:'deduction'},
 {kind:'fuel',description:'Combustível',amount:35,direction:'deduction'},
 {kind:'extra_service',description:'Serviço extra no bairro',amount:20,direction:'addition'},
 {kind:'custom',description:'',category_label:'Motivo digitado',amount:5,direction:'deduction'},
 {kind:'custom',description:'Não deve entrar',amount:NaN,direction:'addition'},
]);
eq(adjusted.deductions.map(x=>x.label),['Consumo / lanche','Adiantamento de ontem','Combustível','Motivo digitado'],'cada motivo preservado sem repetir categoria');
eq(adjusted.deductions.reduce((s,x)=>s+x.amount,0),118,'abatimentos visuais seguem os dados, sem alterar conta');
eq(adjusted.additions.map(x=>x.label),['Serviço extra no bairro'],'acréscimo discriminado');
eq(adjusted.additions[0].amount,20,'valor do acréscimo intacto');
const home=read('app/page.tsx'),loja=read('app/loja/page.tsx'),mais=read('app/mais/page.tsx');
ok(home.includes('<OperationalDemandCard actionableOnly')&&loja.includes('<OperationalDemandCard />')&&loja.includes('<OperationalAssistant dayDeliveries=')&&loja.includes('Ferramentas de consulta'),'inteligência acionável na Home e consulta sob demanda na Loja');
ok(home.includes('<OperationalCommandCenter')&&!home.includes('<ShiftBriefing />')&&!home.includes('Ver análises avançadas (Radar legado)'),'Home prioriza operação e rotas');
ok(loja.includes('<ShiftBriefing showOpenAction={false}/>')&&loja.includes('<ShiftRosterSheet mode={rosterMode}')&&loja.includes('<details')&&loja.includes('!historical&&!isStoreOpen&&scheduledOpenNow')&&loja.includes('Conferência de abertura'),'conferência preservada na Loja');
ok(read('app/mais/inteligencia/page.tsx').includes('<OperationalRadar />')&&read('app/mais/inteligencia/page.tsx').includes('legacyRadarOpen &&')&&!mais.includes('<OperationalRadar />'),'Radar legado preservado sem montar na Home');
ok(home.includes('{liveContext?totalPedidos:completedOrders}')&&home.includes('const totalPedidos = totalEntregas + pickupCount + counterCount + platformCount')&&home.includes('Pedidos por modalidade')&&home.includes('Valor dos concluídos')&&home.includes('summaryStatus'),'pedidos comerciais sem ambiguidade com paradas');
const demand=read('components/home/OperationalDemandCard.tsx');
ok(!demand.includes('<select')&&demand.includes('aria-pressed={override===value}')&&demand.includes('setOverride(value)'),'controle premium de demanda sem select nativo');
for(const s of ['fetch(','onSnapshot(','runTransaction(','setDoc('])ok(!demand.includes(s),'painel de demanda não escreve: '+s);
const settlement=read('app/motoboys/acerto/page.tsx');
// Comunicação GOLD (27/12): cada ajuste entra pelo mesmo previewEntries() no texto e na imagem.
ok(settlement.includes('label:settlementAdjustmentText(adjustmentKindLabel(item),item.description)')&&settlement.includes('entries:previewEntries()')&&settlement.includes('...previewEntries().map('),'abatimentos e acrescimos usam o mesmo formatador');
ok(settlement.includes("'Pedidos'")&&settlement.includes("'Paradas'")&&settlement.includes('data.physicalDeliveryCount')&&settlement.includes('data.groupedOrderCount'),'contagem dupla explícita sem reclassificar pedidos');
ok(settlement.includes('settlementVisualLines(payableAdjustments)')&&settlement.includes('const payableAdjustments=displayAdjustments.filter(item=>!includedCollectionIds.has(item.id))')&&settlement.includes('ROTA 0 · COLETAS')&&settlement.includes('collectionLabel(item)')&&settlement.includes("line:'Abatimentos',color:'#fda4af'")&&settlement.includes("line:'Acréscimos',color:'#6ee7b7'"),'imagem usa snapshot de ajustes com sessões independentes');
const pagePolicy={exports:{}};new Function('module','exports',ts.transpileModule(read('lib/settlement-receipt-presentation.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(pagePolicy,pagePolicy.exports);
const pageApi=pagePolicy.exports, longRows=Array.from({length:145},(_,i)=>({type:'detail',meta:String(i)})),pageGroups=pageApi.receiptImagePages(longRows);
assert.deepEqual(pageGroups.flat(),longRows);
ok(pageGroups.length>2&&pageGroups.every(page=>page.length<=72&&Math.ceil((1340+pageApi.receiptDetailHeight(page)+84)*pageApi.RECEIPT_DETAIL_SCALE)*864<=3000000),'limite legado por página e memória, todos os registros conservados');
ok(settlement.includes('const visibleImageRows=settlementImageRows;')&&settlement.includes('receiptDetailHeight(visibleImageRows)')&&!settlement.includes('linhas omitidas na imagem'),'renderizador não descarta linhas silenciosamente');
ok(settlement.includes('const caption=summary()')&&settlement.includes('text:caption,files:savedUris')&&!settlement.includes('summaryCompact')&&settlement.includes('writeClipboardText(summary())'),'compartilhamento curto sem perder cópia integral');
ok(settlement.includes('fee.amount')&&settlement.includes('cashHandedOverAmount')&&settlement.includes('settlementDirection'),'cálculos canônicos mantidos');
const analytics=read('lib/motoboy-analytics.ts');
ok(analytics.includes('calculateMotoboyFee(motoboy.payment_rule,remunerableCount)')&&analytics.includes('const remunerableCount=physicalDeliveryCount+includedCollectionIds.length')&&analytics.includes('fixedQuotaCollectionIds(motoboy,vales)')&&analytics.includes("item.direction==='addition'&&!includedCollectionSet.has(item.id)")&&analytics.includes('groupDeliveriesByStop'),'diária preserva paradas físicas e inclui coleta canônica uma vez sem acréscimo duplicado');
const duplicates=read('app/clientes/duplicados/page.tsx');
ok(duplicates.includes('candidates.slice(0, visibleCount).map')&&duplicates.includes('Toque para comparar')&&duplicates.includes('<details'),'duplicados recolhíveis sem perder pares');
const guideSource=read('components/customers/DuplicateGuide.tsx');
ok(duplicates.includes('openPair(')&&guideSource.includes('name="keeper"')&&guideSource.includes('automatic: false')&&guideSource.includes('Dá para desfazer pelo histórico'),'união permanece manual e reversível na escolha do alvo');
for(const path of ['app/page.tsx','app/loja/page.tsx','app/mais/page.tsx','components/home/OperationalDemandCard.tsx','app/motoboys/acerto/page.tsx','app/clientes/duplicados/page.tsx','lib/motoboy-settlement-visual.ts']){
 const ast=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,path.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 eq(ast.parseDiagnostics.length,0,'AST TypeScript/TSX '+path);
}
const pre=read('scripts/pre-apk.cjs');
ok(pre.includes("'scripts/test-r286-video-audit-premium.cjs'")&&pre.includes("'scripts/test-r285-closeout.cjs'")&&pre.includes("'scripts/test-r284-operations-premium.cjs'"),'todas suítes preservadas e R286 primeiro');
console.log(`R286 VIDEO AUDIT PREMIUM: ${checks} contratos aprovados — sem rede, sem Firestore, sem WhatsApp`);
