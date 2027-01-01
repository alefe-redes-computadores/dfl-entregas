// DS49: o lote só reúne pedidos para os quais "adicionar à rota" vale, e só oferece rota que ainda não saiu.
const assert=require('assert'),fs=require('fs'),ts=require('typescript'),vm=require('vm');
const js=ts.transpileModule(fs.readFileSync('lib/operation/batch-route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const stubs={'@/lib/delivery-mode':{isDeliveryFulfillment:d=>(d.fulfillment_mode||'delivery')!=='pickup',getFulfillmentMode:d=>d.fulfillment_mode||'delivery'},
 '@/lib/integration/site-order':{isCancelledSiteDelivery:d=>d.cancelled===true},
 '@/lib/operational-time':{isSyntheticOperationalRoute:r=>r.id==='fake',routeOperationalDateKey:r=>r.day,routeStartedAt:r=>r.started_at||''},
 '@/lib/operation/contextual-orders':{orderOperationalDate:d=>d.day}};
const box={exports:{},require:id=>stubs[id]};vm.runInNewContext(js,box);
const {batchRoutable,batchTargets}=box.exports,day='2026-12-25',base={id:'p',day,completed:false};
assert.equal(batchRoutable(base,day,new Map()),true);
for(const change of [{completed:true},{cancelled:true},{route_id:'r'},{fulfillment_mode:'pickup'},{fulfillment_mode:'external_delivery'},{return_to_store:{}},{redelivery_closure:{}},{operational_dismissed_at:'x'},{day:'2026-12-24'}])
 assert.equal(batchRoutable({...base,...change},day,new Map()),false,JSON.stringify(change));
const open={id:'a',status:'aberta',day};
assert.deepEqual(Array.from(batchTargets([open,{...open,id:'b',status:'fechada'},{...open,id:'c',started_at:'x'},{...open,id:'d',day:'2026-12-24'},{...open,id:'fake'}],day),r=>r.id),['a']);
const bar=fs.readFileSync('components/deliveries/BatchRouteBar.tsx','utf8');
assert.match(bar,/updateDelivery\(delivery\.id, \{ route_id: target\.id \}, undefined, delivery\.updated_at \?\? null\)/,'troca com revisão');
assert.match(bar,/setPicked\(failed\)/,'o que falhou continua marcado');
console.log('ONE batch route PASS');
