'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const ts=require('typescript');
const vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
let checks=0;
const ok=(condition,message)=>{assert.ok(condition,'R228-R2: '+message);console.log('OK:',message);checks++};
const policyPath='lib/operation/intelligent-route-choice.ts';
const code=read(policyPath);
const parsed=ts.createSourceFile(policyPath,code,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
ok(parsed.parseDiagnostics.length===0,'política TS sem erro de sintaxe');
const js=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const exportsObj={};
const moduleObj={exports:exportsObj};
vm.runInNewContext(js,{module:moduleObj,exports:exportsObj,require:(name)=>{
 if(name==='@/lib/operational-time')return{routeStartedAt:r=>r.started_at||r.departure_time||''};
 throw new Error('Dependência não autorizada: '+name);
}}, {filename:policyPath});
const {recommendRouteForNewDelivery:choose,prioritizeOpenRoutesForNewDelivery:sort}=moduleObj.exports;
const assembling=(id,name='Rota '+id)=>({id,name,status:'aberta',motoboy_name:'',started_at:''});
const departed=(id,name='Rota '+id)=>({...assembling(id,name),started_at:'2026-10-31T20:00:00-03:00'});
const a=assembling('montando');const b=departed('rua');const c=assembling('outro');
ok(choose([b,a],'rua').routeId==='montando','rota montando vence última rota na rua');
ok(choose([a,b],'rua').reason==='single_assembling','prioridade não depende da ordem de cadastro');
ok(choose([b],'rua').routeId==='','uma única rota na rua exige seleção manual');
ok(choose([b,c,a], 'rua').routeId==='','várias rotas montando sem preferência válida não escolhem sozinhas');
ok(choose([b,c,a],'outro').routeId==='outro','preferência válida de rota montando é respeitada');
ok(choose([a,c],'invalida').routeId==='','preferência inválida não escolhe arbitrariamente');
ok(choose([],null).reason==='no_open_routes','sem rota nenhuma não cria seleção fantasma');
ok(choose([b],null).reason==='all_departed','rota despachada identificada claramente');
const routes=[b,c,a]; const arranged=sort(routes);
ok(arranged[0].id!=='rua' && arranged.at(-1).id==='rua','rotas na rua aparecem depois das montando');
ok(routes[0]===b,'ordenar opções não modifica estado compartilhado');
const page=read('app/entregas/nova/page.tsx');
ok(page.includes('recommendRouteForNewDelivery(openRoutes, remembered)'),'formulário delega decisão à política');
ok(page.includes('routeSelectionTouched.current || !hasHydrated'),'seleção explícita preservada e hydration aguardada');
ok(page.includes('rankedOpenRoutes.map(r =>'),'opções ordenadas pela fase da rota');
const picker=require('node:fs').readFileSync('components/deliveries/RoutePickerSheet.tsx','utf8');
// E12 (27/12/2026): as opções viraram a lista relacional compartilhada; o estado continua em cada uma.
const list=require('node:fs').readFileSync('components/deliveries/RouteChoiceList.tsx','utf8');
ok(picker.includes('<RouteChoiceList')&&list.includes("route.started ? 'Na rua' : 'Em montagem'")&&page.includes('...routeChoice(r, deliveries)')&&require('node:fs').readFileSync('lib/operation/routeChoice.ts','utf8').includes('started: Boolean(routeStartedAt(route))'),'estado visível em cada opção');
ok(page.includes('Todas as rotas abertas já saíram'),'aviso ao selecionar rota despachada');
ok(page.includes('Somente rotas abertas')===false || page.includes('Somente rotas abertas da operação de hoje')===false,'não promete escolha automática de rotas despachadas');
const card=read('components/home/DeliveryCard.tsx');
ok(require('./lib/design-contracts.cjs').completionRowAdapts(card),'linha de ações responsiva e sem espaço morto');
ok(card.includes('self-stretch flex-col items-center')&&card.includes('<DeliveryOriginBadge channel={visualOrigin} square/>')&&!card.includes('min-h-[65px] w-7 flex-1'),'faixa da origem acompanha altura do card');
ok(card.includes('role="group" aria-label="Subir ou descer parada"'),'reordenação e acessibilidade preservadas');
const suite=read('scripts/test-r228-operation-polish.cjs');
ok(suite.includes("p.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS"),'parser correto por extensão sem retirar a validação');
const originalGeneric='const incrementalCollection = <T>(items: T[]) => items;';
const good=ts.createSourceFile('useAppStore.ts',originalGeneric,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
const bad=ts.createSourceFile('useAppStore.tsx',originalGeneric,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
ok(good.parseDiagnostics.length===0&&bad.parseDiagnostics.length>0,'regressão reproduz falsa reprovação da R228');
for (const file of ['app/entregas/nova/page.tsx','components/home/DeliveryCard.tsx']) {
 const ast=ts.createSourceFile(file,read(file),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 if(ast.parseDiagnostics.length) for(const diagnostic of ast.parseDiagnostics.slice(0,5))console.error(file,ts.flattenDiagnosticMessageText(diagnostic.messageText,' '));
 ok(ast.parseDiagnostics.length===0,'JSX/TS de '+file);
}
const pre=read('scripts/pre-apk.cjs');
ok(pre.includes("'scripts/test-r228-r2-intelligent-routes.cjs'")&&pre.includes("'scripts/test-r228-operation-polish.cjs'"),'PRE-APK inclui R228+R2 sem perder R228');
console.log('R228-R2:',checks,'contratos aprovados');

// R85: real geometry, stable identity, no write/provider side effects.
const routeSource=read('lib/route-intelligence.ts');
const routeJs=ts.transpileModule(routeSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const routeExports={};
vm.runInNewContext(routeJs,{exports:routeExports,require:name=>{
 if(name==='@/lib/maps')return{distanceMeters:(a,b)=>Math.hypot(a.lat-b.lat,a.lng-b.lng)*1000,extractLatLngFromMapsUrl:()=>null,navigationDestinationPoint:()=>null};
 if(name==='@/lib/route-stops')return{deliveryStopKey:d=>d.id};
 if(name==='@/lib/operation/neighborhood-intelligence')return (()=>{const m={exports:{}};new Function('require','module','exports',ts.transpileModule(require('node:fs').readFileSync('lib/operation/neighborhood-intelligence.ts','utf8'),{compilerOptions:{module:1,target:9}}).outputText)(id=>require('./helpers/region.cjs')[id],m,m.exports);return m.exports;})();
 throw Error('Unexpected dependency: '+name);
}});
const {buildReturnAwareRoutePreview:preview,geometricCircuitMeters:meters,buildSmartRouteOrder:smart,neighborMetadata}=routeExports;
const origin={lat:0,lng:0};
const stop=(id,lat,lng,flags={})=>({delivery:{id,...flags},point:{lat,lng}});
const initial=[stop('a',1,0),stop('b',8,8),stop('c',0,2),stop('d',8,7)];
const saved=JSON.stringify(initial);const result=preview(origin,initial);
ok(meters(origin,result)<meters(origin,initial),'circuito com retorno melhora sequência ruim');
ok(JSON.stringify(initial)===saved,'prévia não modifica pedidos');
ok(result.map(x=>x.delivery.id).sort().join()===initial.map(x=>x.delivery.id).sort().join(),'cada parada aparece exatamente uma vez');
const locked=[stop('a',1,0,{is_urgent:true}),stop('b',8,8,{order_locked:true}),stop('c',0,2),stop('d',8,7)];
const fixed=preview(origin,locked);
ok(fixed[0].delivery.id==='a'&&fixed[1].delivery.id==='b'&&meters(origin,fixed)<=meters(origin,locked),'urgência e pin conservados sem piorar circuito');
const incomplete=[...initial.slice(0,3),{delivery:{id:'missing'},point:null}];
ok(meters(origin,incomplete)===null&&preview(origin,incomplete).map(x=>x.delivery.id).join()===incomplete.map(x=>x.delivery.id).join(),'coordenada ausente não inventa distância nem muda ordem');


// R85 directed road distances: a shorter straight line is not evidence of a shorter road route.
const {parseRoadMatrix,roadCircuitMeters,buildRoadRoutePreview}=routeExports;
const roadIds=['a','b','c'];
const distances=[[0,10,20,2],[2,0,100,2],[2,2,0,100],[100,2,2,0]];
const payload={distance_units:'meters',sources_to_targets:distances.map((row,i)=>row.map((distance,j)=>({source_index:i,target_index:j,distance})))};
const matrix=parseRoadMatrix(roadIds,payload);
ok(matrix!==null,'matriz viária direcional válida');
const roadStops=initial.slice(0,3);
const roadBest=buildRoadRoutePreview(matrix,roadStops);
ok(roadCircuitMeters(matrix,roadBest.map(s=>s.delivery.id))<roadCircuitMeters(matrix,roadIds),'usa malha direcional e inclui volta à origem');
ok(roadCircuitMeters(matrix,['a','b','c'])===310,'soma ida, pernas e retorno');
ok(roadCircuitMeters(matrix,['a','a','c'])===null,'não aceita duplicação de parada');
ok(roadCircuitMeters(matrix,['a','b','unknown'])===null,'não aceita identidade desconhecida');
const pinned=[roadStops[0],{...roadStops[1],delivery:{...roadStops[1].delivery,order_locked:true}},roadStops[2]];
const pinnedBest=buildRoadRoutePreview(matrix,pinned);
ok(pinnedBest[1].delivery.id==='b','pin de grupo não muda de posição');
ok(roadCircuitMeters(matrix,pinnedBest.map(s=>s.delivery.id))<=roadCircuitMeters(matrix,roadIds),'sugestão com pin não piora o circuito');
const malformedMatrix=JSON.parse(JSON.stringify(payload));malformedMatrix.sources_to_targets[1][2].distance=null;
ok(parseRoadMatrix(roadIds,malformedMatrix)===null,'trecho indisponível impede falsa comparação viária');
malformedMatrix.sources_to_targets[1][2].distance=10;malformedMatrix.sources_to_targets[1][2].target_index=1;
ok(parseRoadMatrix(roadIds,malformedMatrix)===null,'índice de resposta incorreto é rejeitado');
ok(parseRoadMatrix(roadIds,{...payload,distance_units:'miles'})===null,'não mistura unidades');
ok(parseRoadMatrix(['a','a','c'],payload)===null,'não aceita parada duplicada');
const accordion=[read('components/home/RouteAccordion.tsx'),read('hooks/useRouteOrganizer.tsx'),read('components/routes/RouteToolsPanel.tsx')].join('\n');
ok(accordion.includes('fetchRoadMatrix(current.point,smartStops)')&&accordion.includes('optimizerRoadMatrix?roadCircuitMeters'),'UI compara a matriz realmente usada');
ok(accordion.includes('previewSignature(latestGroups)!==optimizerSignature')&&accordion.includes('!acceptWorseCircuit'),'não aplica prévia desatualizada nem piora sem aceite');
ok(accordion.includes('order_locked:g.locked,is_urgent:g.urgent'),'grupo físico respeita travas e urgência de todos os pedidos');
console.log('R85 road matrix: validated directional fixture and preview integration');

// IV-R3 — insertion into fixed routes and cash-to-Pix consent/compatibility.
function ivr3Load(path){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>require('./helpers/region.cjs')[id],m,m.exports);return m.exports;}
const insertion=ivr3Load('lib/operation/route-sparse-order.ts');
const fixedOrders=[0,1,2,3].map(order_index=>({id:'fixed'+order_index,order_index,order_locked:true,order_source:'smart'}));
ok(insertion.routeHasProtectedOrder(fixedOrders),'legacy smart pins prevent automatic rearrangement');
ok(insertion.nextRouteInsertionIndex(Math.max(...fixedOrders.map(insertion.routeSequenceValue)))===4,'regular fifth order follows all four pins');
ok(insertion.routeSequenceValue({order_index:'7'})===7,'string index participates in tail');
const legacy={created_at:'2026-12-11T20:00:00Z'};
ok(insertion.nextRouteInsertionIndex(insertion.routeSequenceValue(legacy))>insertion.routeSequenceValue(legacy),'legacy timestamp position respected');
ok(insertion.nextRouteInsertionIndex(0,true)===-1,'explicit urgent placement retained');
ok(!insertion.routeHasProtectedOrder([{order_locked:false,order_source:'smart'}]),'unprotected route remains eligible for optimization');
const pixPolicy=ivr3Load('lib/delivery-finance.ts');
const cashOrder={origin:'loja',fulfillment_mode:'delivery',payment_method:'dinheiro',payment_state:'collect_on_delivery',is_paid:false};
const pixPatch={payment_method:'pix',payment_state:'paid',is_paid:true,pix_confirmation_notify_requested:true};
ok(pixPolicy.isManualPixConfirmationTransition(cashOrder,pixPatch),'unpaid cash converted to real Pix may request existing notice');
for(const patch of [{is_paid:true},{payment_state:'paid'},{fulfillment_mode:'external_delivery'},{source_system:'dfl_site'},{payment_splits:[{}]},{manual_pix_confirmed_at:'2026-12-11'}])ok(!pixPolicy.isManualPixConfirmationTransition({...cashOrder,...patch},pixPatch),'invalid or previously confirmed payment blocked');
ok(!pixPolicy.isManualPixConfirmationTransition(cashOrder,{...pixPatch,pix_confirmation_notify_requested:false}),'no notice without explicit request');
ok(!pixPolicy.sitePixCommerciallyCompatible({source_system:'dfl_site',payment_method:'pix',site_order_commercial:{payment_method_raw:'Dinheiro'}}),'Site commercial mismatch cannot be falsely confirmed');
ok(pixPolicy.sitePixCommerciallyCompatible({source_system:'dfl_site',payment_method:'pix',site_order_commercial:{payment_method_raw:'Pix'}}),'existing Site Pix contract retained');
console.log('IV-R3: pinned insertion and Pix policy contracts PASS');
