/** PG01–PG10 (26/12): "Pago pela plataforma" sem inferir forma; quem entrega, quem recebe e a situação
 * são autoridades independentes; correção de modalidade nos dois sentidos. Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const load=p=>require(path.join(root,p));
const F=load('lib/delivery-finance.ts'),C=load('lib/operation/classification-correction.ts'),epoch=load('lib/operation/financial-epoch.ts');

// Leitura: só plataforma, só "pago" sem contradição. Loja e WhatsApp nunca viram pagamento de plataforma.
for(const origin of ['ifood','food99','keeta'])assert.equal(F.platformPrepaidEvidence(origin,{isPaid:true}),true,origin);
for(const [origin,read] of [['loja',{isPaid:true}],['ifood',{isPaid:false}],['ifood',{isPaid:true,paymentReview:true}],['ifood',{isPaid:true,changeFor:'50,00'}]])
  assert.equal(F.platformPrepaidEvidence(origin,read),false,JSON.stringify([origin,read]));

const base={id:'x',origin:'ifood',value:55,customer_charge:55,completed:false,route_id:'r1'};
const record=mode=>({...base,fulfillment_mode:mode,...F.platformEncoding(mode,true)});
for(const mode of ['delivery','pickup','external_delivery']){
  const d=record(mode);
  assert.equal(d.payment_method,null,mode+' sem forma inventada');
  assert.equal(F.isPlatformManagedPayment(d),true,mode+' recebimento da plataforma, não caixa da loja');
  assert.equal(F.platformPaymentLabel(d),'Pago pela plataforma',mode);
  assert.equal(F.deriveDeliveryPaymentState(d),'platform_managed',mode);
  assert.equal(F.hasDirectPaymentPending(d),false,mode+' sem cobrança na entrega');
}
// Fora da entrega da plataforma não há contrato financeiro novo (não depende de regra nova no banco).
assert.equal(epoch.newFinancialEncoding(record('delivery')),false);
assert.equal(epoch.newFinancialEncoding(record('external_delivery')),true);
// Registro antigo com Pix continua sendo Pix recebido pela loja.
const pix={...base,fulfillment_mode:'delivery',is_paid:true,payment_method:'pix',payment_state:'paid'};
assert.equal(F.isPlatformManagedPayment(pix),false);
assert.equal(F.deriveDeliveryPaymentState(pix),'paid');
// Plataforma sem comprovação (hábito antigo) não passa a dizer "pago" ao trocar quem entrega.
const unknown={...base,fulfillment_mode:'external_delivery',...F.platformPaymentRecord()};
assert.equal(F.platformPaymentLabel(unknown),'Recebimento pela plataforma');
assert.equal(F.platformPaymentLabel({...base,fulfillment_mode:'delivery',...F.platformEncoding('delivery',false)}),'Recebimento pela plataforma');

// Correção nos dois sentidos, concluído: recebedor, situação, valor e baixa preservados.
for(const [from,to] of [['external_delivery','delivery'],['delivery','external_delivery'],['delivery','pickup'],['pickup','delivery']])
  for(const prev of [{...record(from),completed:true,route_id:from==='delivery'?'r1':''},{...unknown,fulfillment_mode:from,...F.platformEncoding(from,false),completed:true,route_id:from==='delivery'?'r1':''},{...pix,fulfillment_mode:from,completed:true,route_id:from==='delivery'?'r1':'',...(from==='external_delivery'?{receipt_authority:'store'}:{})}]){
    const patch=C.classificationPatch(prev,{fulfillment_mode:to,origin:'ifood',route_id:to==='delivery'?'r2':''},'dono','2026-12-26T00:00:00Z');
    C.assertClassificationPatch(prev,patch);
    const next={...prev,...patch};
    assert.equal(F.isPlatformManagedPayment(next),F.isPlatformManagedPayment(prev),from+'>'+to+' recebedor');
    assert.equal(F.platformPaid(next),F.platformPaid(prev),from+'>'+to+' situação');
    assert.equal(next.value,55);assert.equal(next.completed,true);
    assert.equal(patch.classification_correction.previous_route_id,prev.route_id||null);
  }
assert.equal(C.classificationPatch({...record('delivery'),completed:true},{fulfillment_mode:'pickup'},'dono','t',true).classification_correction.settlement_recorded,true);
assert.equal(F.isCanonicalPlatformEncoding(record('delivery'),{...record('delivery'),payment_method:'pix'}),false,'não injeta forma');
assert.equal(F.isCanonicalPlatformEncoding(record('delivery'),{...record('external_delivery')}),true);
assert.equal(F.isCanonicalPlatformEncoding(record('delivery'),{...base,fulfillment_mode:'delivery',...F.platformEncoding('delivery',false)}),false,'não rebaixa pago');

// A escolha do pedido nunca altera a configuração habitual da plataforma.
for(const file of ['app/entregas/nova/page.tsx','app/entregas/editar/page.tsx'])
  assert.doesNotMatch(fs.readFileSync(path.join(root,file),'utf8'),/(updateStoreSettings|setStoreSettings)\s*\(/,file);
console.log('Pago pela plataforma e flexibilidade por pedido PASS');
