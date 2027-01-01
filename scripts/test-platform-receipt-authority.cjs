// Quem entrega não decide quem recebe: contratos da autoridade do recebimento.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const load=file=>{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(path.join(process.cwd(),file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(m,m.exports,require);return m.exports;};
const f=load('lib/delivery-finance.ts');
const epoch=load('lib/operation/financial-epoch.ts');
const external={fulfillment_mode:'external_delivery',origin:'ifood',value:55};
// Histórico: entregador de fora sem marca continua sendo recebimento pela plataforma, inclusive importação antiga com forma gravada.
assert.equal(f.isPlatformManagedPayment(external),true);
assert.equal(f.deriveDeliveryPaymentState({...external,payment_method:'pix',is_paid:true}),'platform_managed');
// Loja recebeu: pagamento real, sem o contrato financeiro novo.
const store={...external,receipt_authority:'store',payment_method:'pix',is_paid:true,payment_state:'paid'};
assert.equal(f.isPlatformManagedPayment(store),false);
assert.equal(f.deriveDeliveryPaymentState(store),'paid');
assert.equal(epoch.newFinancialEncoding(store),false,'recebimento pela loja não depende da liberação da plataforma');
assert.equal(f.paymentStateForInput('dinheiro',false,true),'pending','entregador de fora não cobra na porta pela loja');
assert.equal(f.paymentStateForInput('dinheiro',false),'collect_on_delivery');
// A marca não vale fora da entrega pela plataforma.
assert.equal(f.isPlatformManagedPayment({fulfillment_mode:'delivery',receipt_authority:'store'}),false);
// Plataforma recebeu: proteção do contrato novo preservada.
assert.equal(epoch.newFinancialEncoding({...external,...f.platformPaymentRecord()}),true);
// Correção de recebimento registrado por engano.
const paid={fulfillment_mode:'pickup',payment_method:'pix',payment_state:'paid',is_paid:true};
const correction={at:'2026-12-25T00:00:00Z',actor_uid:'dono',previous_payment_method:'pix',previous_payment_state:'paid',previous_is_paid:true};
assert.equal(f.canMoveReceiptToPlatform(paid),false,'dinheiro registrado nunca some sem correção expressa');
assert.equal(f.canMoveReceiptToPlatform(paid,correction),true);
assert.equal(f.canMoveReceiptToPlatform(paid,{...correction,previous_payment_method:'dinheiro'}),false);
assert.equal(f.canMoveReceiptToPlatform(paid,{...correction,actor_uid:''}),false);
for(const block of [{manual_pix_confirmed_at:'x'},{site_payment_confirmed_at:'x'},{source_system:'dfl_site'},{payment_splits:[{}]},{change_for:100}])
  assert.equal(f.canMoveReceiptToPlatform({...paid,...block},correction),false,Object.keys(block)[0]);
const nova=fs.readFileSync('app/entregas/nova/page.tsx','utf8'),editar=fs.readFileSync('app/entregas/editar/page.tsx','utf8');
for(const form of [nova,editar])assert(form.includes('<ReceiptAuthorityChoice')&&form.includes("receipt_authority:'store'")&&form.includes("(origin==='ifood'?'':'platform')"),'iFood nunca presume quem recebe');
console.log('Recebimento: quem entrega não decide quem recebe; histórico e proteção da plataforma preservados');
