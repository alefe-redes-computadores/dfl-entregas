const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
function load(file,mocks={}) {
 const s=fs.readFileSync(file,'utf8');
 const compiled=ts.transpileModule(s,{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 assert.equal(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);
 const m={exports:{}};new Function('require','module','exports',compiled.outputText)(id=>{if(!Object.hasOwn(mocks,id))throw Error(id);return mocks[id]},m,m.exports);return m.exports;
}
const events=[];const haptics=[];const sonner={dismiss:()=>{}};
for(const kind of ['success','error','warning','info','message','loading'])sonner[kind]=(message,opts)=>events.push({kind,message,opts});
const feedback=load('lib/operational-toast.ts',{'@capacitor/core':{Capacitor:{isNativePlatform:()=>true}},'@capacitor/haptics':{Haptics:{notification:async x=>haptics.push(x)},NotificationType:{Success:'success',Error:'error',Warning:'warning'}},sonner:{toast:sonner}});
feedback.toast.loading('saving',{id:'a',duration:Infinity});feedback.toast.success('saved',{id:'a'});assert.equal(events.at(-1).opts.duration,2200);
feedback.toast.error('failure',{duration:Infinity});assert.equal(events.at(-1).opts.duration,5000);
feedback.confirmRouteStopFeedback('r','p1','pin');feedback.confirmRouteStopFeedback('r','p2','pin');assert.equal(events.at(-1).message,'2 paradas fixadas.');assert.equal(events.at(-1).opts.id,'dfl-stop-feedback:r');assert.equal(events.at(-1).opts.duration,1800);
feedback.confirmRouteStopFeedback('r','p2','pin');assert.equal(events.at(-1).message,'2 paradas fixadas.');
feedback.confirmRouteStopFeedback('r','p1','unpin');assert.equal(events.at(-1).message,'Parada desfixada.');
const sorter=load('lib/motoboy-route-order.ts');
const stop=(id,index,time)=>({deliveries:[{id,route_id:'r1',order_index:index,completed_at:time}]});
const late=stop('p1',0,'2026-12-04T23:20:00Z'),early=stop('p2',2,'2026-12-04T23:10:00Z');
const routes=[{routeId:'r1',label:'Rota 1'}];
assert.deepEqual(sorter.settlementOperationalStopsByRoute(routes,[early,late])[0].stops,[late,early]);
assert.deepEqual(sorter.settlementStopsByRoute(routes,[early,late])[0].stops,[early,late]);
const collect={stock_supply_id:'c1',direction:'addition',amount:12};assert.deepEqual(sorter.settlementCollectionRows([collect,{direction:'addition',amount:15}]),[collect]);
const path=load('lib/share-card-brand.ts');const moves=[];path.roundedCanvasPath({moveTo:()=>moves.push('move'),arcTo:()=>moves.push('arc'),closePath:()=>moves.push('close')},0,0,100,100,8);assert.deepEqual(moves,['move','arc','arc','arc','arc','close']);
for(const file of ['app/rotas/nova/page.tsx','app/rotas/editar/page.tsx','app/motoboys/acerto/page.tsx','components/home/DeliveryCard.tsx','app/layout.tsx','lib/whatsapp.ts']){
 const tree=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 assert.equal(tree.parseDiagnostics.length,0,file);
}
console.log('Experience GOLD checkpoint: toast terminal durations, route aggregation, operational stop order, collection authority, canvas fallback and TSX syntax OK');
