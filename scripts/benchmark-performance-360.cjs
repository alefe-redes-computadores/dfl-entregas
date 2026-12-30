'use strict';
// Synthetic paired baseline. No production credentials, network or runtime changes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),cp=require('node:child_process'),os=require('node:os'),{performance}=require('node:perf_hooks');
const BASE='7545c2444f418518a47f0ca871af815341296058',OUT='performance-360-evidence';
const identity=()=>cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
function write(name,data){fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,name),JSON.stringify(data,null,2)+'\n');}
if(process.argv.includes('--assets')){
 assert(fs.existsSync('out'),'static export absent');
 const files=[];function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else if(e.isFile())files.push({path:p,size:fs.statSync(p).size});}}
 walk('out');const groups={};for(const f of files){const ext=path.extname(f.path)||'(none)';const g=groups[ext]??={files:0,bytes:0};g.files++;g.bytes+=f.size;}
 write('static-assets.json',{commit:identity(),scope:'synthetic static export; uncompressed bytes, not APK or network transfer',files:files.length,totalBytes:files.reduce((s,f)=>s+f.size,0),groups,largest:files.sort((a,b)=>b.size-a.size).slice(0,20)});process.exit(0);
}
const allowed=new Set(['lib/operation/collection-lookup-index.ts','lib/operation/searchR99.ts','lib/operation/assistant-search-premium.ts','lib/operation/operational-write-journal.ts','lib/operation/neighborhood-intelligence.ts','lib/operation-region.ts','lib/delivery-presentation.ts','lib/operational-address.ts']);
function loader(ref){const cache=new Map();function load(file){
 assert(allowed.has(file),'Unexpected import '+file);if(cache.has(file))return cache.get(file).exports;
 const src=ref?cp.execFileSync('git',['show',ref+':'+file],{encoding:'utf8'}):fs.readFileSync(file,'utf8');
 const out=ts.transpileModule(src,{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 assert(!out.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error),'Invalid TS '+file);
 const mod={exports:{}};cache.set(file,mod);
 new Function('require','module','exports',out.outputText)(id=>{assert(id.startsWith('@/'),'Unexpected import '+id);return load(id.slice(2)+'.ts');},mod,mod.exports);return mod.exports;
 }return load;}
const old=loader(BASE),next=loader(null),lookup='lib/operation/collection-lookup-index.ts',search='lib/operation/assistant-search-premium.ts';
const a=old(lookup),b=next(lookup),s1=old(search),s2=next(search);
function fixtures(n){
 const customers=Array.from({length:Math.max(20,Math.ceil(n/10))},(_,i)=>({id:'c-'+i,name:'Cliente Sintético '+i,address:'Rua Sintética '+i%80,origin:'loja'}));
 const routes=Array.from({length:50},(_,i)=>({id:'r-'+i,name:'Rota '+i,motoboy_id:'m-'+i%10,motoboy_name:'Entregador '+i%10}));
 const deliveries=Array.from({length:n},(_,i)=>({id:'delivery-'+i,order_id:String(100000+i),customer_id:'c-'+i%customers.length,route_id:'r-'+i%50,customer_name:'Cliente Sintético '+i%customers.length,address_string:'Rua Sintética '+i%80,created_at:new Date(Date.UTC(2026,10,3+i%20,18,i%60)).toISOString(),completed:i%2===0,origin:'loja',value:35}));
 const products=Array.from({length:500},(_,i)=>({id:'p-'+i,name:'Produto Sintético '+i,category:'Categoria '+i%20,barcode:String(7890000000000+i),active:true}));
 const motoboys=Array.from({length:10},(_,i)=>({id:'m-'+i,name:'Entregador '+i,active:true}));return {deliveries,customers,routes,products,motoboys};}
function stats(values){const v=[...values].sort((a,b)=>a-b),q=p=>+v[Math.ceil(v.length*p)-1].toFixed(4);return {samples:v.length,p50Ms:q(.5),p95Ms:v.length>=20?q(.95):null,p99Ms:v.length>=100?q(.99):null,minMs:v[0],maxMs:q(1)};}
function paired(first,second){for(let i=0;i<12;i++){first(i);second(i);}const times=[[],[]];for(let i=0;i<120;i++){for(const [fn,j] of i%2?[[second,1],[first,0]]:[[first,0],[second,1]]){const t=performance.now();fn(i);times[j].push(performance.now()-t);}}return {baseline:stats(times[0]),candidate:stats(times[1])};}
// Rótulo "Pedido X · Nome" é só apresentação: desfeito antes de comparar itens, ordem, pontuação e texto.
const unlabel=rows=>rows.map(r=>{const found=r.kind==='delivery'&&/^(Pedido [^·]+?) · (.+)$/.exec(r.title);return found?{...r,title:found[2],detail:[found[1],r.detail].filter(Boolean).join(' · ')}:r;});
const measures=[];
for(const n of [100,1000,8000]){
 const d=fixtures(n),queries=['100033','Cliente Sintético 12','Rua Sintética 2','Produto 42','Rota 7','não existe','Sintético','Rua','Pedidos às 15:00','Pedidos por volta das 15:30','pedido 100033','1000'];
 for(const q of queries)for(const cap of [1,12,40])for(const scope of [undefined,'delivery','customer','route','stock','motoboy'])assert.deepEqual(unlabel(s2.searchAssistantSnapshotPremium(q,d,cap,scope)),s1.searchAssistantSnapshotPremium(q,d,cap,scope),'search parity '+q+' '+cap+' '+scope);
 for(const k of ['r-0','r-49','unknown'])assert.deepEqual(b.deliveriesForRouteIndexed(d.deliveries,k),a.deliveriesForRouteIndexed(d.deliveries,k),'route parity');
 const warm=(api,i)=>{for(let j=0;j<100;j++)assert(api.findByIdIndexed(d.customers,'c-'+((i+j)%d.customers.length)));};
 const cold=(api,i)=>{const rows=d.deliveries.slice();api.findByIdIndexed(rows,'delivery-'+(i%n));api.deliveriesForRouteIndexed(rows,'r-'+i%50);};
 const searchTask=(api,i)=>api.searchAssistantSnapshotPremium(queries[i%queries.length],d,40);
 measures.push({deliveries:n,customers:d.customers.length,fixtureBytes:Buffer.byteLength(JSON.stringify(d)),warmLookup100:paired(i=>warm(a,i),i=>warm(b,i)),coldIndexAndRoute:paired(i=>cold(a,i),i=>cold(b,i)),search:paired(i=>searchTask(s1,i),i=>searchTask(s2,i)),serializationModel:paired(()=>JSON.stringify(d),()=>JSON.stringify(d))});
}
const now=Date.now(),receipt=(i,age)=>({token:'wfixture-'+String(i).padStart(5,'0'),kind:'delivery',status:'pending',at:new Date(now-age).toISOString()});
const journal=load=>{const j=load('lib/operation/operational-write-journal.ts');return {pendingInput:55,pendingRetained:j.sanitizeWriteJournal(Array.from({length:55},(_,i)=>receipt(i,1000)),now).length,expiredUnresolvedInput:1,expiredUnresolvedRetained:j.sanitizeWriteJournal([receipt(0,8*86400000)],now).length,unverifiedAfterRestart:j.sanitizeWriteJournal([receipt(0,1000)],now)[0]?.status};};
const evidence={schema:1,baseline:BASE,candidate:identity(),runtime:{node:process.version,platform:process.platform,arch:process.arch,cpu:os.cpus()[0]?.model??null},method:'120 paired samples; alternate order; 12 warmups; ms per named workload; synthetic local JS only. Serialization model is NOT measured Zustand writes.',measures,journal:{baseline:journal(old),candidate:journal(next)},limitations:['No physical Android startup, force-stop or reboot measured','No remote Firestore latency, production read charges or FCM delivery measured','R85 browser fixture excludes auth and real sync','Timings runner-dependent; compare same run, not arbitrary thresholds']};
write('paired-microbench.json',evidence);console.log(JSON.stringify(evidence));
