/** R13 §02: forma apenas sugerida ("pago" no iFood → Pix) nunca conta como Pix comprovado. Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {parseUniversalOrders}=require(path.join(root,'lib/operation/marketplace-text-parser.ts'));
const {isPaymentMethodSuggested,provenPaymentMethod}=require(path.join(root,'lib/payment-evidence.ts'));
const {cashCertainty}=require(path.join(root,'lib/operation/cash-certainty.ts'));

// A origem da informação nasce no leitor: sugestão só quando o texto não diz o meio.
const ifood=text=>parseUniversalOrders(text,'ifood')[0].parsed;
assert.equal(ifood('#1234 12345678\nMaria Souza\n42,00 pago').paymentMethodAssumed,true);
assert.ok(!ifood('#1234 12345678\nMaria Souza\n42,00 pago no Pix').paymentMethodAssumed);
assert.ok(!parseUniversalOrders('Keeta\n1316\nJoão Teste\n30 reais pago','auto')[0].parsed.paymentMethod,'fora do iFood nada é sugerido');

const base={is_paid:true,payment_state:'paid',payment_method:'pix',value:42,customer_charge:42,completed:false,created_at:'2026-12-26T15:00:00Z',createdAt:'2026-12-26T15:00:00Z',customer_name:'Maria'};
const suggested={...base,id:'s',payment_method_assumed:true},proven={...base,id:'p'};
assert.equal(isPaymentMethodSuggested(suggested),true);assert.equal(provenPaymentMethod(suggested),null);
assert.equal(provenPaymentMethod(proven),'pix');
assert.equal(isPaymentMethodSuggested({...suggested,manual_pix_confirmed_at:'2026-12-26T16:00:00Z'}),false,'conferência posterior comprova');

// Caixa por certeza: só o Pix comprovado aparece como "Pix com baixa registrada".
const {deliveryOperationalDateKey}=require(path.join(root,'lib/operational-time.ts'));
const layers=cashCertainty([suggested,proven],[],deliveryOperationalDateKey(proven));
assert.deepEqual(layers.map(l=>[l.id,l.cents,l.orders.map(o=>o.id)]),[['pix_confirmed',4200,['p']]]);
console.log('test-one-payment-evidence PASS');
