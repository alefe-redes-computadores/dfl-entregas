/** Correção de modalidade em pedido concluído: nunca mexe em dinheiro, valor ou baixa. Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const path=require('node:path'),Module=require('node:module'),resolve=Module._resolveFilename,root=path.resolve(__dirname,'..');
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {canCorrectClassification:can,classificationPatch,assertClassificationPatch:check}=require(path.join(root,'lib/operation/classification-correction.ts'));
const old={id:'x',origin:'ifood',fulfillment_mode:'pickup',logistics_provider:'customer',route_id:'',completed:true,is_paid:true,payment_method:'pix',payment_state:'paid',value:55,customer_charge:55};
const next={fulfillment_mode:'external_delivery',origin:'ifood',route_id:''};
assert.equal(can(old,next),true,'retirada paga para entregador da plataforma, loja recebeu');
for(const [label,prev,to] of [
 ['não concluído',{...old,completed:false},next],['pedido do Site',{...old,source_system:'dfl_site'},next],
 ['pagamento dividido',{...old,payment_splits:[{method:'pix',amount:55}]},next],['pedido da loja',{...old,origin:'loja'},{...next,origin:'loja'}],
 ['troca de origem',old,{...next,origin:'keeta'}],['entrega DFL sem rota',old,{fulfillment_mode:'delivery',origin:'ifood',route_id:''}],
 ['saindo da entrega DFL mas presa à rota',{...old,fulfillment_mode:'delivery',route_id:'r1'},{...next,route_id:'r1'}],
])assert.equal(can(prev,to),false,label);
assert.equal(can({...old,fulfillment_mode:'delivery',route_id:'r1'},next),true,'DFL para a plataforma');
assert.equal(can(old,{fulfillment_mode:'delivery',origin:'ifood',route_id:'r1'}),true,'plataforma/retirada para DFL');
const patch=classificationPatch(old,{...next,logistics_provider:'ifood',value:55,customer_charge:55,is_paid:false,payment_method:'dinheiro',payment_state:'collect_on_delivery',change_for:100,observation:'corrigido'},'dono','2026-12-25T00:00:00Z');
for(const field of ['is_paid','payment_method','payment_state','change_for','payment_splits'])assert.ok(!(field in patch),'não grava '+field);
assert.equal(patch.classification_correction.previous_fulfillment_mode,'pickup');
check(old,patch);
assert.deepEqual([{...old,...patch}].map(d=>[d.is_paid,d.payment_method,d.payment_state,d.value,d.completed])[0],[true,'pix','paid',55,true],'recebimento e baixa preservados');
assert.throws(()=>check(old,{...patch,value:60}),/não altera valor/);
assert.throws(()=>check(old,{...patch,is_paid:false}),/não altera valor/);
assert.throws(()=>check(old,{...patch,receipt_authority:'platform'}),/não altera valor/,'recebedor não muda junto com o entregador');
assert.throws(()=>check(old,{...patch,completed:false}),/não (é|altera)/);
assert.throws(()=>check(old,{...patch,classification_correction:undefined}),/não é permitida/);
assert.ok(fs.readFileSync('store/useAppStore.ts','utf8').includes('assertClassificationPatch(deliveryToUpdate,updatedData)'),'armazenamento confere a correção');
console.log('Correção de modalidade: dinheiro, valor e baixa preservados.');
