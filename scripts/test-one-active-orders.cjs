/** R13 §03: uma só definição de "em aberto" e "em ação" para Início, Entregas, Loja, assistente e alertas. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {isOpenOrder,isDeliveryInAction}=require(path.join(root,'lib/operation/active-orders.ts'));
const {classifyHomeExceptions}=require(path.join(root,'lib/operation/home-exceptions.ts'));
const base={id:'a',route_id:'r1',address_string:'Rua A, 1',completed:false,fulfillment_mode:'delivery'};
const later=new Date(Date.now()+86400000).toISOString();
const cases={normal:base,feita:{...base,completed:true},retirada:{...base,operational_dismissed_at:'2026-12-26T10:00:00Z'},
  cancelada:{...base,source_system:'dfl_site',site_order_status:'cancelado'},agendada:{...base,scheduled_for:later},
  balcao:{...base,fulfillment_mode:'counter'},siteSemRota:{...base,source_system:'dfl_site',route_id:''}};
const list=f=>Object.entries(cases).filter(([,d])=>f(d)).map(([k])=>k);
assert.deepEqual(list(isOpenOrder),['normal','agendada','balcao','siteSemRota']);
assert.deepEqual(list(isDeliveryInAction),['normal']);
// Agendamento futuro não vira alerta de "sem rota", venha de onde vier.
assert.equal(classifyHomeExceptions([{...base,route_id:'',scheduled_for:later}],[],new Set()).unassigned.length,0);
for(const file of ['components/home/OperationReadiness.tsx','components/home/OperationalAssistant.tsx'])
  assert.ok(fs.readFileSync(path.join(root,file),'utf8').includes('isDeliveryInAction('),file);
for(const file of ['app/entregas/page.tsx','app/page.tsx']) assert.ok(fs.readFileSync(path.join(root,file),'utf8').includes('isOpenOrder'),file);
assert.ok(!fs.readFileSync(path.join(root,'app/relatorios/page.tsx'),'utf8').includes('Entregas em rota'),'total do período não se chama "em rota"');
console.log('ONE active orders PASS');
