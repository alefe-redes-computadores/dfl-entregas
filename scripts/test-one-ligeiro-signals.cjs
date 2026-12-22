'use strict';
// Ligeiro: cada sinal exige evidência; sem ela, silêncio. Nada escreve nem lê remoto.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const root=path.join(__dirname,'..'),cache={};
function load(file){
  if(cache[file])return cache[file].exports;
  const m=cache[file]={exports:{}};
  const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',js)(id=>{
    if(!id.startsWith('@/')&&!id.startsWith('.'))return require(id);
    const base=id.startsWith('@/')?path.join(root,id.slice(2)):path.join(path.dirname(file),id);
    return load([base+'.ts',base+'.tsx',path.join(base,'index.ts')].find(fs.existsSync));
  },m,m.exports);
  return m.exports;
}
const L=load(path.join(root,'lib/operation/ligeiro-signals.ts'));
const route={id:'r1',name:'Rota A',status:'aberta'},day=()=>'2026-12-22';
const order=(id,extra)=>({id,address_string:'Rua das Flores, 10',fulfillment_mode:'delivery',completed:false,customer_name:id,...extra});
const run=(rows,routes=[route])=>L.sameAddressSignals({route,routes,deliveries:rows,dayKey:day});
assert.equal(run([order('a',{route_id:'r1'}),order('b',{route_id:'r1'})]).signals.length,0,'mesma rota já é uma parada');
assert.equal(run([order('a',{route_id:'r1'}),order('b',{})]).deliveryId,'b');
assert.equal(run([order('a',{route_id:'r1'}),order('b',{completed:true})]).signals.length,0);
assert.equal(run([order('a',{route_id:'r1'}),order('b',{route_id:'r2'})],[route,{id:'r2',status:'fechada'}]).signals.length,0);
const at=(d,i)=>({id:'o'+i,created_at:d+'T20:00:00-03:00'});
assert.equal(L.customerContextSignals({customerId:'c',averageTicket:58.4,orders:[at('2026-12-19',1),at('2026-12-20',2)]}).length,0,'amostra pequena');
assert.equal(L.customerContextSignals({customerId:'c',averageTicket:58.4,orders:['2026-12-05','2026-12-06','2026-12-12','2026-12-13','2026-12-19','2026-12-15'].map(at)}).length,1);
const many=(origin,n)=>Array.from({length:n},()=>({origin}));
const report=(current,previous,periodKey='7d')=>L.reportContextSignals({periodKey,current,previous,labels:{ifood:'iFood',keeta:'Keeta'}});
assert.match(report([...many('ifood',20),...many('keeta',5)],[...many('ifood',10),...many('keeta',5)])[0].title,/iFood puxou o crescimento/);
assert.equal(report(many('ifood',12),many('ifood',11)).length,0,'variação pequena');
assert.equal(report(many('ifood',30),many('ifood',10),'all').length,0);
const source=fs.readFileSync(path.join(root,'lib/operation/ligeiro-signals.ts'),'utf8');
assert.doesNotMatch(source,/firebase|fetch\(|updateDoc|setDoc|whatsapp/i);
for(const page of ['app/rotas/details/page.tsx','app/clientes/details/page.tsx','app/relatorios/page.tsx'])
  assert.match(fs.readFileSync(path.join(root,page),'utf8'),/ligeiro-signals/,page+' consome o Ligeiro');
assert.match(fs.readFileSync(path.join(root,'app/motoboys/acerto/page.tsx'),'utf8'),/Forma de cobertura ainda não registrada[\s\S]{0,200}Conferir diferença/,'acerto já explica a diferença no próprio bloco');
console.log('ONE Ligeiro signals PASS');
