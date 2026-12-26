/** Campo apagado na edição precisa sair do banco: `undefined` não pode virar "manter o antigo". Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const store=fs.readFileSync('store/useAppStore.ts','utf8');
const from=store.indexOf('const sanitizeForFirebase = '),to=store.indexOf('\n});\n',store.indexOf('const patchForFirebase = '))+5;
assert.ok(from>0&&to>from,'sanitizador e gravação parcial no armazenamento');
const ctx={exports:{},deleteField:()=>'APAGAR'};
vm.runInNewContext(ts.transpileModule(store.slice(from,to)+'\nexports.patch=patchForFirebase;',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,ctx);
assert.deepEqual(JSON.parse(JSON.stringify(ctx.exports.patch({name:'A',phone:undefined,observation:'',amount:0,payment_rule:undefined}))),
  {name:'A',observation:'',amount:0,phone:'APAGAR',payment_rule:'APAGAR'});
for(const [start,end] of [['updateStockSupplier: async','seedStockCatalog: async'],['updateTeamMember: async','addStockProduct: async'],['updateFueling: async','deleteFueling: async'],
  ['updateMotoboy: async','deleteMotoboy: async'],['updateStockProduct: async','cleanupDuplicateStockProducts: async'],['updateOperationalExpense: async','correctLinkedUberExpense: async']]){
  const body=store.slice(store.indexOf(start),store.indexOf(end,store.indexOf(start)));
  assert.ok(body.includes('patchForFirebase('),start+' apaga o campo que a pessoa apagou');
}
const edit=fs.readFileSync('app/entregas/editar/page.tsx','utf8');
for(const field of ['order_id','ifood_id','confirmation_code','customer_name','manual_order_items'])
  assert.match(edit,new RegExp(field+':[^\\n]*cleared\\('),'Editar pedido grava vazio ao apagar '+field);
console.log('Campos apagados na edição são apagados no banco.');
