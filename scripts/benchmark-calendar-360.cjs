'use strict';
// Guardian IV — actual baseline/candidate modules, fixed synthetic dates and stock history.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),cp=require('node:child_process'),{performance}=require('node:perf_hooks');
const BASE='7545c2444f418518a47f0ca871af815341296058';
const allowed=new Set(['lib/operational-time.ts','lib/reports/time.ts','lib/stock-movement-authority.ts','lib/stock-intelligence.ts','lib/stock.ts','lib/stock-semantic-confidence-v24-8.ts','lib/fueling-analytics.ts','lib/operation/delivery-import-identity.ts']);
function loader(ref){
 const cache=new Map();
 function load(file){
  assert(allowed.has(file),'Unexpected dependency '+file);
  if(cache.has(file))return cache.get(file).exports;
  const src=ref?cp.execFileSync('git',['show',ref+':'+file],{encoding:'utf8'}):fs.readFileSync(file,'utf8');
  const out=ts.transpileModule(src,{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  assert(!out.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error),'Invalid TS '+file);
  const mod={exports:{}};cache.set(file,mod);
  new Function('require','module','exports',out.outputText)(id=>{
   const resolved=id.startsWith('@/')?id.slice(2):id.startsWith('.')?path.posix.normalize(path.posix.join(path.posix.dirname(file),id)):null;
   assert(resolved,'External import '+id);return load(resolved+'.ts');
  },mod,mod.exports);return mod.exports;
 }return load;
}
const old=loader(BASE),next=loader(null);
const modules=load=>({op:load('lib/operational-time.ts'),stock:load('lib/stock-movement-authority.ts'),brain:load('lib/stock-intelligence.ts'),fuel:load('lib/fueling-analytics.ts'),imports:load('lib/operation/delivery-import-identity.ts')});
const a=modules(old),b=modules(next);
const dates=Array.from({length:1000},(_,i)=>new Date(Date.UTC(2017+i%10,i%12,i%27+1,i%24,i%60)).toISOString());
const special=['2018-11-04T02:59:59Z','2018-11-04T03:00:00Z','2019-02-17T01:59:59Z','2026-12-11T02:59:59Z','2026-12-11T03:00:00Z','2027-01-01T02:59:59Z'];
const schedule=Object.fromEntries(Array.from({length:7},(_,i)=>[i,{active:true,shifts:[{start:'18:00',end:'02:00'}]}]));
for(const d of [...dates,...special]){
 assert.equal(b.op.dateKey(d),a.op.dateKey(d));
 assert.equal(b.stock.stockDayKey(new Date(d)),a.stock.stockDayKey(new Date(d)));
 assert.equal(b.fuel.operationalMonthKey(d),a.fuel.operationalMonthKey(d));
 const item={origin:'food99',order_id:'123456',created_at:d};
 assert.equal(b.imports.deliveryImportDocumentId(item),a.imports.deliveryImportDocumentId(item));
 assert.equal(b.op.isWithinSchedule(new Date(d),schedule,[],{}),a.op.isWithinSchedule(new Date(d),schedule,[],{}));
}
for(const api of [a,b])assert.throws(()=>api.op.dateKey('invalid'),RangeError);
assert.equal(b.fuel.operationalMonthKey('invalid'),a.fuel.operationalMonthKey('invalid'));
const now=new Date('2026-12-11T18:00:00Z');
const products=Array.from({length:80},(_,i)=>({id:'p-'+i,name:'Produto sintético '+i,active:true,unit:i%5===0?'pct':'un',minimum_quantity:i%9,ideal_quantity:20,current_quantity:i%12,presentations:i%10===0?[{active:true,purchase_unit:'cx',conversion_quantity:10}]:[]}));
const movements=Array.from({length:1000},(_,i)=>({id:'m-'+i,product_id:'p-'+i%80,type:i%11===0?'entrada':'saida',quantity:i%13===0?0:1+i%4,reason:i%17===0?'Ajuste':'Consumo',supply_id:i%19===0?'fixture':undefined,occurred_at:i%23===0?'invalid':new Date(now.getTime()-(i%36)*86400000-(i%60)*60000).toISOString()}));
assert.deepEqual(b.brain.buildStockRecommendations(products,movements,now),a.brain.buildStockRecommendations(products,movements,now),'stock parity');
function stats(v){v=[...v].sort((a,b)=>a-b);const q=p=>+v[Math.ceil(v.length*p)-1].toFixed(3);return {samples:v.length,p50Ms:q(.5),p95Ms:q(.95),p99Ms:null};}
function paired(fn){
 for(let i=0;i<2;i++){fn(a);fn(b);}
 const times=[[],[]];for(let i=0;i<20;i++){for(const [api,j] of i%2?[[b,1],[a,0]]:[[a,0],[b,1]]){const t=performance.now();fn(api);times[j].push(performance.now()-t);}if(i%5===4&&global.gc)global.gc();}
 return {baseline:stats(times[0]),candidate:stats(times[1])};
}
const evidence={baseline:BASE,candidate:cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),method:'20 paired samples per full workload; alternating order; two warmups; Node local synthetic only; p99 not meaningful at 20',dateKey1000:paired(api=>{for(const d of dates)api.op.dateKey(d);}),stockRecommendations80x1000:paired(api=>api.brain.buildStockRecommendations(products,movements,now)),parity:{dateStockFuelImportSchedule:dates.length+special.length,stockProducts:products.length},limitations:['No physical startup, rendering, battery, network or server latency measured','Fixed timezone Intl output preserved including legacy DST dates and invalid input behavior']};
fs.mkdirSync('performance-360-evidence',{recursive:true});fs.writeFileSync('performance-360-evidence/calendar.json',JSON.stringify(evidence,null,2)+'\n');console.log('GUARDIAN_IV_CALENDAR '+JSON.stringify(evidence));
