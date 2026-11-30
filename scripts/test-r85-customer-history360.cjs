/* R85 — tempo e identidade de quem realizou a entrega, sem Firestore. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const code=fs.readFileSync('lib/customer-order-timeline-360.ts','utf8');
const out=ts.transpileModule(code,{fileName:'lib/customer-order-timeline-360.ts',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};new Function('module','exports',out)(mod,mod.exports);
const {customerOrderTimeline360:history}=mod.exports;
const row={id:'d1',created_at:'2026-11-28T22:00:00Z',completed:true,
 preparation_started_at:'2026-11-28T22:05:00Z',
 preparation_ready_at:'2026-11-28T22:14:00Z',
 completed_at:'2026-11-28T22:48:00Z',
 route_id:'r1',source_system:'dfl_site',
 site_order_timeline:[
  {event_id:'e1',status:'Aceito',occurred_at:'2026-11-28T22:01:00Z'},
  {event_id:'e2',status:'Em Produção',occurred_at:'2026-11-28T22:05:00Z'},
  {event_id:'e3',status:'Pronto',occurred_at:'2026-11-28T22:14:00Z'}
 ]};
const route={id:'r1',motoboy_id:'m1',started_at:'2026-11-28T22:25:00Z'};
const before=JSON.stringify({row,route});
const found=history(row,route);
assert.ok(found.length>=6,'somente etapas existentes');
assert.deepEqual(found.map(x=>x.at),[...found.map(x=>x.at)].sort(),'horarios cronologicos');
assert.ok(found.some(x=>x.label==='Preparo iniciado'),'Site registra preparo');
assert.ok(found.some(x=>x.label==='Pedido pronto'),'Site registra pronto');
assert.ok(found.some(x=>x.label.startsWith('Rota iniciada')),'hora da rota identificada');
assert.ok(found.some(x=>x.label==='Entrega concluída'),'baixa com hora registrada');
assert.equal(history({...row,completed_at:undefined},route).some(x=>x.label==='Entrega concluída'),false,'nao inventa hora de conclusao');
assert.equal(history({...row,completed:false},route).some(x=>x.label==='Entrega concluída'),false,'reaberto nao afirma concluido');
assert.equal(history(row,{...route,started_at:'2026-11-28T21:00:00Z'}).some(x=>x.label.startsWith('Rota iniciada')),false,'rota iniciada antes do pedido nao prova saida');
assert.equal(history({...row,site_order_timeline:[],preparation_started_at:undefined,preparation_ready_at:undefined},undefined).some(x=>/preparo|pronto/i.test(x.label)),false,'nao simula preparo nem pronto');
assert.equal(history({...row,site_order_timeline:[{event_id:'e',status:'Aceito',occurred_at:'28/11/2026'}]},undefined).some(x=>x.label==='Pedido aceito'),false,'data ambigua nao inventa horario');
assert.equal(JSON.stringify({row,route}),before,'sem alteracao no objeto original');
const ui=fs.readFileSync('components/customers/CustomerHistory360Panel.tsx','utf8');
assert.ok(ui.includes('route.motoboy_id')&&ui.includes('/motoboys/details?id='),'perfil por ID de motoboy');
assert.ok(ui.includes('/rotas/details?id='),'rota por ID');
assert.ok(!/onSnapshot\(|getDocs\(|runTransaction\(|fetch\(/.test(ui),'componente nao faz request ou write');
const details=fs.readFileSync('app/clientes/details/page.tsx','utf8');
assert.ok(details.includes('<CustomerHistory360Panel deliveries={stats.deliveries} routes={routes} motoboys={motoboys}/>'),'painel ligado a ficha');
console.log('R85 HISTORICO: 15 garantias sem rede ou gravacao OK');
