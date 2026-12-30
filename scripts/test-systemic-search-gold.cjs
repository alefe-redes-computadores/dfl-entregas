'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),cp=require('node:child_process'),perf=require('node:perf_hooks').performance;
const base='992950bc0c5a8ae50178e67ec2ff8746f34372dc';
function load(src,dependencies={}){const m={exports:{}};const out=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',out)(m,m.exports,id=>{if(require('./helpers/region.cjs')[id])return require('./helpers/region.cjs')[id];assert(Object.hasOwn(dependencies,id),id);return dependencies[id];});return m.exports;}
const path='lib/operation/assistant-search-premium.ts',normPath='lib/operation/searchR99.ts';
const compare=process.argv.includes('--compare');
const baseline=compare?load(cp.execFileSync('git',['show',base+':'+path],{encoding:'utf8'}),{'@/lib/operation/searchR99':load(cp.execFileSync('git',['show',base+':'+normPath],{encoding:'utf8'})),'@/lib/operation/neighborhood-intelligence':load(fs.readFileSync('lib/operation/neighborhood-intelligence.ts','utf8'))}):null;
const candidate=load(fs.readFileSync(path,'utf8'),{'@/lib/delivery-presentation':require('./helpers/load-ts.cjs')('lib/delivery-presentation.ts'),'@/lib/operation/neighborhood-intelligence':load(fs.readFileSync('lib/operation/neighborhood-intelligence.ts','utf8')),'@/lib/operation/searchR99':load(fs.readFileSync(normPath,'utf8'))});
const deliveries=Array.from({length:8000},(_,i)=>({id:'delivery-'+i,order_id:String(100000+i),customer_id:'c-'+(i%200),route_id:'r-'+(i%50),customer_name:'Cliente Sintético '+(i%200),address_string:'Rua Sintética '+(i%80),created_at:new Date(Date.UTC(2026,10,3+i%20,18,i%60)).toISOString(),completed:i%2===0}));
const customers=Array.from({length:200},(_,i)=>({id:'c-'+i,name:'Cliente Sintético '+i,phone:'34900000'+String(i).padStart(3,'0'),address:'Rua Sintética '+(i%80)}));
const routes=Array.from({length:50},(_,i)=>({id:'r-'+i,name:'Rota '+i,motoboy_id:'m-'+i%10,motoboy_name:'Entregador '+i%10}));
const products=Array.from({length:500},(_,i)=>({id:'p-'+i,name:'Produto Sintético '+i,category:'Categoria '+i%20,barcode:String(7890000000000+i),active:i%7!==0}));
const motoboys=Array.from({length:10},(_,i)=>({id:'m-'+i,name:'Entregador '+i,active:true}));
const data={deliveries,customers,routes,products,motoboys};
const queries=['100033','pedido 100033','Cliente Sintético 12','sintetico cliente 12','Rua Sintética 2','Cliente 33','34900000012','Pedidos às 15:00','Pedidos por volta das 15:30','Produto 42','7890000000042','Rota 7','Entregador 2','esto','não existe','delivery-7722'];
// Rótulo "Pedido X · Nome" (quando o cadastro também aparece) é só apresentação: desfeito antes de comparar.
const unlabel=rows=>rows.map(r=>{const found=r.kind==='delivery'&&/^(Pedido [^·]+?) · (.+)$/.exec(r.title);return found?{...r,title:found[2],detail:[found[1],r.detail].filter(Boolean).join(' · ')}:r;});
if(baseline)for(const q of queries)assert.deepEqual(unlabel(candidate.searchAssistantSnapshotPremium(q,data,40)),baseline.searchAssistantSnapshotPremium(q,data,40),'rank parity: '+q);
const direct=candidate.searchAssistantSnapshotPremium('100033',data,40);
const links=candidate.relatedAssistantRecords('100033',direct,data);
assert(links.some(x=>x.id==='customer:c-33'));assert(links.some(x=>x.id==='route:r-33'));assert(links.some(x=>x.id==='motoboy:m-3'));
const ambiguous={...data,deliveries:[...deliveries,{...deliveries[33],id:'another-platform'}]};
assert.deepEqual(candidate.relatedAssistantRecords('100033',candidate.searchAssistantSnapshotPremium('100033',ambiguous,40),ambiguous),[]);
assert.deepEqual(candidate.relatedAssistantRecords('100033',direct,{...data,customers:[],routes:[],motoboys:[]}),[]);
const original=deliveries[33].customer_name;deliveries[33].customer_name='Nome alterado sintético';assert(candidate.searchAssistantSnapshotPremium('Nome alterado',data,40).some(x=>x.id==='delivery:delivery-33'));if(baseline)assert.deepEqual(unlabel(candidate.searchAssistantSnapshotPremium('Nome alterado',data,40)),baseline.searchAssistantSnapshotPremium('Nome alterado',data,40));deliveries[33].customer_name=original;
const measure=(api)=>{const times=[];for(let round=0;round<3;round++)for(const query of queries){const t=perf.now();api.searchAssistantSnapshotPremium(query,data,40);times.push(perf.now()-t);}times.sort((a,b)=>a-b);return {samples:times.length,p50:+times[Math.floor(times.length*.5)].toFixed(3),p95:+times[Math.floor(times.length*.95)].toFixed(3)};};
// Warm both on the same immutable synthetic snapshot; no arbitrary speed threshold.
if(baseline){const old=measure(baseline),next=measure(candidate);
console.log(JSON.stringify({lab:'DFL_SYSTEMIC_SEARCH',base,records:deliveries.length,unit:'ms',baseline:old,candidate:next}));}
console.log('ONE SEARCH: authorized IDs, ambiguity, no invented relation PASS');

const display=candidate.visibleAssistantResults([{id:'exact',kind:'delivery',score:1800},{id:'customer',kind:'customer',score:530},{id:'route',kind:'route',score:290}],'all');
assert.deepEqual(display.map(x=>x.id),['exact','customer','route'],'UI respects relevance before category');
assert.deepEqual(candidate.visibleAssistantResults(display,'customer').map(x=>x.id),['customer']);

// R2: same relevance across entity namespaces must never auto-navigate.
const tieData={deliveries:[],customers:[],routes:[{id:'same-code',name:'Rota de teste',motoboy_name:'Operador'}],products:[{id:'same-code',name:'Produto de teste',category:'Teste',active:true}],motoboys:[]};
const ties=candidate.searchAssistantSnapshotPremium('same-code',tieData,40);
assert.equal(ties.length,2);
assert.equal(ties[0].score,ties[1].score);
assert.equal(candidate.resolveAssistantEnter('same-code',ties).state,'choose');
const routeOnly=candidate.searchAssistantSnapshotPremium('same-code',tieData,40,'route');
assert.deepEqual(routeOnly.map(row=>row.id),['route:same-code']);
assert.equal(candidate.resolveAssistantEnter('same-code',routeOnly).href,'/rotas/details?id=same-code');
// Scope must precede the result cap; otherwise a visible category can be falsely empty.
const crowded={...tieData,routes:[{id:'route-alpha',name:'Alfa rota',motoboy_name:'Operador'}],products:Array.from({length:45},(_,i)=>({id:'product-'+i,name:'Alfa',category:'Teste',active:true}))};
assert.equal(candidate.searchAssistantSnapshotPremium('Alfa',crowded,candidate.ASSISTANT_SEARCH_LIMIT).some(row=>row.kind==='route'),false);
const scoped=candidate.searchAssistantSnapshotPremium('Alfa',crowded,candidate.ASSISTANT_SEARCH_LIMIT,'route');
assert.deepEqual(scoped.map(row=>row.id),['route:route-alpha']);
assert.equal(candidate.resolveAssistantEnter('Alfa',scoped).href,'/rotas/details?id=route-alpha');
assert.deepEqual(candidate.searchAssistantSnapshotPremium('pedido 100033',data,40,'route'),[],'explicit UI scope cannot change semantic query scope');
const palette=fs.readFileSync('components/assistant/GlobalAssistantPalette.tsx','utf8');
assert(palette.includes('ASSISTANT_SEARCH_LIMIT, kindFilter === \'all\' ? undefined : kindFilter'));
assert(palette.includes('!scopedMatches.some(direct => direct.id === item.id)'));
console.log('ONE SEARCH R2: cross-kind ties, scope-before-cap and navigation consistency PASS');
