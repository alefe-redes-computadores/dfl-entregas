#!/usr/bin/env node
/** R285: auditoria local hermetica. Nao escreve Firebase, WhatsApp, rota ou pedido. */
'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const ts=require('typescript');
const read=(f)=>fs.readFileSync(f,'utf8');
let checked=0;
function ok(condition,name){assert.ok(condition,`R285: ${name}`);checked++; console.log('OK:',name)}
function eq(actual,expected,name){assert.equal(actual,expected,`R285: ${name}`);checked++; console.log('OK:',name)}
function syntax(path){const p=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,path.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);ok(p.parseDiagnostics.length===0,`sintaxe ${path}`)}
function loadPure(path){const module={exports:{}};vm.runInNewContext(ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports:module.exports,module},{filename:path,timeout:2500});return module.exports;}
const modes=loadPure('lib/operation/marketplace-modes.ts');
for(const [origin,expected] of [['ifood','delivery'],['food99','external_delivery'],['keeta','external_delivery']]){
  eq(modes.defaultMarketplaceFulfillment(undefined,origin),expected,`fallback comercial ${origin}`);
  eq(modes.defaultMarketplaceFulfillment({[origin]:'platform'},origin),'external_delivery',`plataforma ${origin}`);
  eq(modes.defaultMarketplaceFulfillment({[origin]:'dfl'},origin),'delivery',`rota DFL ${origin}`);
  eq(modes.marketplaceLogisticsProvider(origin,'external_delivery'),origin,`logistica externa ${origin}`);
  eq(modes.marketplaceLogisticsProvider(origin,'delivery'),'dfl',`logistica DFL ${origin}`);
}
const oldPrefs={ifood:'platform',food99:'dfl',keeta:'platform'};
const changed=modes.mergeMarketplacePreference(oldPrefs,'keeta','dfl');
eq(changed.ifood,'platform','mudar Keeta preserva iFood');eq(changed.food99,'dfl','mudar Keeta preserva 99Food');
const create=read('app/entregas/nova/page.tsx');
ok(create.includes("() => requestedRouteId?'delivery':defaultMarketplaceFulfillment(marketplaceModes, 'ifood')"),'iFood nasce com padrao salvo, sem toque no seletor');
ok(create.includes('if (!hasHydrated || sameStopDeliveryId || marketplaceModeTouched.current')&&create.includes('[hasHydrated, preferredMarketplaceMode, sameStopDeliveryId, origin]'),'hydration local e configuração tardia seguem modo padrão enquanto não há escolha explícita');
ok(create.includes('sameStopDeliveryId || marketplaceModeTouched.current')&&create.includes('marketplaceModeTouched.current=true;routeSelectionTouched.current=true;inboxSeeded.current=true;sameStopSeeded.current=true;'),'rascunho recuperado, mesma parada e escolha manual nao sao sobrescritos');
ok(create.includes("if (preferredMarketplaceMode === 'external_delivery') setRouteId('');"),'entrada externa remove rota anterior');
ok(create.includes('marketplaceModeTouched.current=true;')&&create.includes('setFulfillmentMode(mode)')&&read('components/deliveries/DeliveryOriginBadge.tsx').includes("id:'external_delivery'")&&read('components/deliveries/DeliveryOriginBadge.tsx').includes("id:'delivery'"),'dois botoes manuais protegidos');
ok(create.includes("marketplaceModeTouched.current = Boolean(requestedRouteId&&fulfillmentMode==='delivery'); setOrigin('ifood')")&&create.includes("marketplaceModeTouched.current = Boolean(requestedRouteId&&fulfillmentMode==='delivery'); setOrigin('food99')")&&create.includes("marketplaceModeTouched.current = Boolean(requestedRouteId&&fulfillmentMode==='delivery'); setOrigin('keeta')")&&/marketplaceModeTouched\.current\s*=\s*true;\s*setOrigin\('loja'\)/.test(create),'troca explícita de marketplace reaplica sua preferência; DFL não herda modalidade externa');
const selector=read('components/deliveries/DeliveryOriginBadge.tsx');
for(const path of ['app/entregas/nova/page.tsx','app/entregas/editar/page.tsx']){
 const form=read(path);
 eq(JSON.stringify([...form.matchAll(/<DeliveryOriginChoice channel="([^"]+)"/g)].map(x=>x[1]).sort()),JSON.stringify(['dfl','food99','ifood','keeta']),'quatro escolhas principais '+path);
 ok(form.includes("onDirectChannel=")&&form.includes("manual_commercial_channel:'whatsapp'"),'canal contextual continua persistido '+path);
}
ok(selector.includes("(origin==='loja'||siteOwned)&&<div role=\"group\" aria-label=\"Canal de venda direta\"")&&selector.includes("(['store','whatsapp','site'] as const)")&&selector.includes("(['store','whatsapp'] as const)")&&selector.includes('disabled={siteOwned}')&&selector.includes('data-direct-channel={id}'),'dois canais manuais e Site comprovado protegido');
ok(create.includes("directChannelDefault==='whatsapp'?'whatsapp':null")&&create.includes("if(!directChannelTouched.current)")&&create.includes("draft.source==='whatsapp'&&draft.sourceEvidence"),'preferência não reclassifica Caixa nem escolhas anteriores');
ok(read('app/mais/preferencias/page.tsx').includes("save({directCommercialChannelDefault:'whatsapp'})")&&read('store/useAppStore.ts').includes("directCommercialChannelDefault?: 'store' | 'whatsapp'"),'preferência usa configuração existente');
ok(create.includes("defaultMarketplaceFulfillment(marketplaceModes, draftOrigin)"),'Caixa usa modo por origem');
ok(create.includes("setFulfillmentMode(sameStopSource.fulfillment_mode || 'delivery')"),'mesma parada preserva modalidade historica');
ok(create.includes("firstRequiredDeliveryIssue({ fulfillmentMode, routeId")&&create.includes("if(fulfillmentMode==='delivery'&&!openRoutes.some"),'entrega propria exige rota aberta e endereco');
ok(create.includes("origin==='keeta'&&!keetaMethodKnown&&!splitEnabled&&!platformManaged"),'Keeta exige revisão de cobrança apenas se aplicável');
ok(create.includes("logistics_provider:fulfillmentMode==='delivery'?'dfl':origin==='keeta'?'keeta':origin==='food99'?'food99':'customer'"),'persiste logistica por modalidade');
const edit=read('app/entregas/editar/page.tsx');
ok(edit.includes('setFulfillmentMode(getFulfillmentMode(delivery))'),'editar preserva modalidade do pedido existente');
ok(edit.includes('currentDelivery?.completed && operationalAssignmentChanged'),'concluido nao muda origem, rota ou responsavel');
ok(edit.includes("setOrigin('keeta')")&&edit.includes("setOrigin('food99')"),'edicao abrange plataformas sem controles orfaos');
ok(edit.includes("logistics_provider: fulfillmentMode === 'delivery' ? 'dfl'"),'edicao usa modalidade para responsavel');
const report=read('lib/reports/buildReportModel.ts');
ok(report.includes("if (raw === 'keeta') return 'Keeta'")&&report.includes('totalDeliveries: dflLogisticsCurrent.length'),'Keeta comercial sem inflar motoboys');
const reports=read('app/relatorios/page.tsx');
ok(reports.includes('<OriginChart data=')&&reports.includes('Responsável pela entrega')&&reports.includes('channelColors'),'graficos por origem e responsavel');
const bars=read('components/reports/ReportChartCard.tsx');
for(const color of ['#ef4444','#ffbf24','#ffd100','#10b981'])ok(bars.includes(color),`cor comercial ${color}`);
const conf=read('app/confirmacoes/page.tsx');
ok(conf.includes('r282-external-confirmations')&&conf.includes('r282-operational-confirmations'),'portal externo e operacao separados');
const inbox=read('app/loja/caixa-de-entrada/page.tsx');
ok(inbox.includes("importSource==='keeta'")&&inbox.includes('setChannel'),'Caixa Keeta e Site preservados');
const future=read('components/store/FutureRoutePlanPanel.tsx');
ok(!future.includes('<select')&&future.includes('aria-pressed={choices[delivery.id]===r.id}'),'selecao de rota futura sem select nativo');
for(const path of ['app/entregas/nova/page.tsx','app/entregas/editar/page.tsx','app/confirmacoes/page.tsx','app/loja/caixa-de-entrada/page.tsx']){
  syntax(path);
  ok(!/<select\b/.test(read(path)),`sem select nativo na central/formulario ${path}`);
}
syntax('lib/operation/marketplace-modes.ts');syntax('lib/reports/buildReportModel.ts');syntax('app/relatorios/page.tsx');
const pre=read('scripts/pre-apk.cjs');
ok(pre.includes("'scripts/test-r285-closeout.cjs'")&&pre.includes("'scripts/test-r284-operations-premium.cjs'")&&pre.includes("'scripts/test-r283-keeta.cjs'"),'R285 nao desativa gates historicos');
ok(!create.includes('onSnapshot(')&&!report.includes('onSnapshot('),'sem novas assinaturas de rede na cirugia');
console.log(`R285_AUDITORIA_LOCAL_APROVADA: ${checked} verificacoes hermeticas. Nenhuma gravacao real.`);

const finance=loadPure('lib/delivery-finance.ts');
for(const origin of ['ifood','food99','keeta']){
  for(const method of ['pix','dinheiro','cartao',null]){
    for(const paid of [true,false]){
      const old={origin,fulfillment_mode:'external_delivery',payment_method:method,is_paid:paid,value:50,payment_state:paid?'paid':'collect_on_delivery'};
      eq(finance.deriveDeliveryPaymentState(old),'platform_managed','external legacy never fabricates DFL receipt '+origin);
      eq(finance.hasDirectPaymentPending(old),false,'external legacy never demands collection');
      eq(finance.deliveryEconomicValue(old),50,'commercial value retained');
    }
  }
}
const external=finance.platformPaymentRecord();
eq(external.payment_method,null,'no fabricated payment method');eq(external.is_paid,false,'no false receipt');eq(external.payment_state,'platform_managed','explicit external responsibility');
eq(finance.deriveDeliveryPaymentState({fulfillment_mode:'delivery',payment_method:'dinheiro',is_paid:false}),'collect_on_delivery','own-route cash preserved');
eq(finance.deriveDeliveryPaymentState({fulfillment_mode:'pickup',payment_method:'pix',is_paid:false}),'pending','pickup Pix preserved');
eq(finance.deriveDeliveryPaymentState({fulfillment_mode:'counter',payment_method:'pix',is_paid:true}),'paid','counter receipt preserved');
assert.throws(()=>finance.paymentStateForInput(null,false),/forma de pagamento/);
for(const file of ['app/entregas/nova/page.tsx','app/entregas/editar/page.tsx']){const s=read(file);ok(s.includes('<PlatformReceiptNotice')&&read('components/deliveries/form/DeliveryPayment.tsx').includes('Recebimento pela plataforma')&&s.includes('platformManaged?')&&s.includes('platformPaymentRecord()'),'external form and canonical write '+file);}
ok(read('hooks/useStoreDashboard.ts').includes('faturamentoTotal - receivedTotal - platformTotal'),'three independent financial projections');
