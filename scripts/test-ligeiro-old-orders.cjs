// Operação excepcionalmente antiga: o Ligeiro aponta, não encerra; abertos recentes e encerrados ficam de fora.
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache={};
function load(file){if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',out)(id=>{if(id==='server-only')return {};
    const base=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(file),id):null;
    if(!base)return require(id);return load(fs.existsSync(base+'.ts')?base+'.ts':path.join(base,'index.ts'));},m,m.exports);return m.exports;}
const {ligeiroAttention}=load(path.join(root,'lib/operation/ligeiro-attention.ts'));
const now=Date.parse('2026-12-23T12:00:00Z'),day=n=>new Date(now-n*86_400_000).toISOString();
const base={completed:false,route_id:'r1'};
const deliveries=Object.freeze([{...base,id:'velho',created_at:day(31)},{...base,id:'recente',created_at:day(3)},
  {...base,id:'feito',created_at:day(90),completed:true},{...base,id:'cancelado',created_at:day(90),source_system:'dfl_site',site_order_status:'cancelled'}]);
const found=ligeiroAttention({deliveries,routes:[],products:[],dateKey:'2026-12-23',nowMs:now}).filter(r=>r.signal.id==='aberto-antigo');
assert.strictEqual(found.length,1);assert.strictEqual(found[0].signal.title,'1 pedido aberto há mais de 30 dias');
assert.strictEqual(found[0].href,'/entregas/details?id=velho');
assert.match(found[0].signal.message,/Nada é encerrado sozinho/);
console.log('Ligeiro pedidos antigos: OK');
