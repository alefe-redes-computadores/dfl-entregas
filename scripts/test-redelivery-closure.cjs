const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache={};
function load(file){if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',out)(id=>{if(id==='server-only')return {};
    const base=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(file),id):null;
    if(!base)return require(id);return load(fs.existsSync(base+'.ts')?base+'.ts':path.join(base,'index.ts'));},m,m.exports);return m.exports;}
const {closeRedelivery,needsRedeliveryDecision}=load(path.join(root,'lib/operation/redelivery-closure.ts'));
const at='2026-12-23T15:00:00.000Z';
const base={id:'p1',route_id:'r1',completed:false,is_paid:false,value:40,return_to_store:{attempt_id:'a1',route_id:'r1',at,reason:'customer_absent'}};
const free=closeRedelivery(base,{reason:'cliente desistiu'},at);
assert.strictEqual(free.redelivery_closure.refund,null);
assert.deepStrictEqual(Object.keys(free).sort(),['operational_dismissal_reason','operational_dismissal_source','operational_dismissed_at','redelivery_closure'],'não toca valor nem pagamento');
assert.strictEqual(needsRedeliveryDecision({...base,...free}),false);
const paid={...base,is_paid:true};
assert.throws(()=>closeRedelivery(paid,{reason:'cliente desistiu'},at),/registre o reembolso/);
assert.throws(()=>closeRedelivery({...base,manual_pix_confirmed_at:at},{reason:'desistiu'},at),/registre o reembolso/);
assert.throws(()=>closeRedelivery(paid,{reason:'desistiu',refund:{amountCents:4001,method:'pix'}},at),/não passar/);
assert.strictEqual(closeRedelivery(paid,{reason:'desistiu',refund:{amountCents:4000,method:'pix'}},at).redelivery_closure.refund.amount_cents,4000);
assert.throws(()=>closeRedelivery(base,{reason:'x'},at),/motivo/);
assert.throws(()=>closeRedelivery(base,{reason:'desistiu',refund:{amountCents:1,method:'pix'}},at),/não consta como pago/);
const site=closeRedelivery({...base,source_system:'dfl_site'},{reason:'desistiu'},at);
assert.strictEqual(site.redelivery_closure.commercial,'open_on_site','encerrar a operação não cancela a venda');
assert.strictEqual(site.site_order_status,undefined);
assert.strictEqual(free.redelivery_closure.commercial,undefined);
assert.strictEqual(needsRedeliveryDecision({...base,source_system:'dfl_site',site_order_status:'cancelado'}),false);
assert.throws(()=>closeRedelivery({...base,...free},{reason:'de novo'},at),/não está aguardando/);
const {settlePendingRefund,hasPendingRefund}=load(path.join(root,'lib/operation/redelivery-closure.ts'));
assert.strictEqual(free.redelivery_closure.settlement,'unpaid');
const later=closeRedelivery(paid,{reason:'desistiu',pendingCents:4000},at);
assert.strictEqual(later.redelivery_closure.settlement,'refund_pending');
assert.strictEqual(later.redelivery_closure.refund,null,'pendente não conta como devolvido');
assert.strictEqual(hasPendingRefund({...paid,...later}),true);
assert.throws(()=>settlePendingRefund({...paid,...later},{amountCents:100,method:'pix'},at),/ficou pendente/);
const settled=settlePendingRefund({...paid,...later},{amountCents:4000,method:'pix'},at);
assert.strictEqual(settled.redelivery_closure.reason,'desistiu');
assert.strictEqual(settled.redelivery_closure.refund.amount_cents,4000);
assert.strictEqual(hasPendingRefund({...paid,...settled}),false);
const kept=closeRedelivery(paid,{reason:'desistiu',agreement:'fica como crédito combinado'},at);
assert.strictEqual(kept.redelivery_closure.settlement,'kept_by_agreement');
assert.throws(()=>closeRedelivery(paid,{reason:'desistiu',agreement:'fica como crédito',pendingCents:10},at),/Pedido pago/);
assert.strictEqual(paid.is_paid,true);
// Pedido do cliente em aberto é respondido como recusa no encerramento, e o Site é informado.
const {decisionToReport,acceptRedeliveryFee,applyRedeliveryRequest}=load(path.join(root,'lib/operation/redelivery-request.ts'));
const ask={attempt_id:'a1',version:2,requested_at:at,status:'requested',fee_cents:null,fee_state:'none'},later_at='2026-12-23T16:00:00.000Z';
for(const request of [ask,{...ask,status:'confirmed',fee_cents:700,fee_state:'proposed',decided_at:at},{...ask,status:'confirmed',fee_cents:700,fee_state:'accepted',decided_at:at}]){
  const delivery={...base,source_system:'dfl_site',redelivery_request:request},closed={...delivery,...closeRedelivery(delivery,{reason:'desistiu'},later_at)};
  const sent=decisionToReport(closed);
  assert.deepStrictEqual([sent.status,sent.version,sent.fee_cents,sent.fee_state,sent.decided_at],['declined',2,null,'none',later_at]);
  assert.throws(()=>acceptRedeliveryFee(closed,{attemptId:'a1',version:2,feeCents:700}),/REDELIVERY_FEE_CONFLICT/);
  assert.throws(()=>applyRedeliveryRequest(closed,{attemptId:'a1',version:3},later_at),/REDELIVERY_ATTEMPT_CONFLICT/);
}
assert.ok(!('redelivery_request' in closeRedelivery(base,{reason:'desistiu'},at)),'sem pedido, nada a responder');
assert.ok(!('redelivery_request' in closeRedelivery({...base,redelivery_request:{...ask,attempt_id:'velho'}},{reason:'desistiu'},at)),'tentativa antiga fica como está');
assert.ok(!('redelivery_request' in closeRedelivery({...base,redelivery_request:{...ask,status:'confirmed',fee_cents:700,fee_state:'accepted',decided_at:at},
  redelivery_fee_receipts:[{attempt_id:'a1',amount_cents:700,received_at:at}]},{reason:'desistiu'},later_at)),'taxa recebida não é alterada');
console.log('D04 encerramento de retorno: OK');
